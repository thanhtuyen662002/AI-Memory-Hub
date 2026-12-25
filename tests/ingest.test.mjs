import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  appendFileSync,
  readFileSync,
  existsSync,
  renameSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { Inbox, extract, captureRows, getSession } from "../agent/ingest.mjs";
import { Log } from "../agent/log.mjs";
import { facts, suggest, collect, uuid, commit } from "../agent/memory.mjs";
import { knowledge, branchPath } from "../agent/tree.mjs";
import { Hub } from "../agent/hub.mjs";
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "hub-private-tests-"));
  const log = new Log(dir),
    inbox = new Inbox(dir, log, dir);
  function file(p, raw) {
    const path = join(dir, p);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, raw);
    return path;
  }
  return { dir, log, inbox, file };
}
const row = (text, n = 0) =>
  JSON.stringify({
    type: "response_item",
    ordinal: n,
    payload: {
      type: "message",
      role: "user",
      content: [{ type: "input_text", text }],
    },
  });
const idle = async (i) => {
  for (let n = 0; n < 3000 && i.running.size; n++) await delay(10);
  assert.equal(i.running.size, 0);
};
test("local consent, split bytes, restart, redaction, pause and dedup with hook", async () => {
  const { dir, log, inbox, file } = fixture();
  const line = row("Cần tránh: Đừng quên bản sao lưu", 2);
  const path = file(
    ".codex/sessions/a.jsonl",
    row("Xin chào token=ex4mple5ecretValue") + "\n" + line.slice(0, -12),
  );
  await inbox.tick();
  assert.equal(log.all.length, 0);
  assert.equal(inbox.status().find((s) => s.id === "codex").files, 1);
  await inbox.configure("codex", "A", "P", "all");
  await idle(inbox);
  assert.equal(log.all.length, 1);
  assert(!log.all[0].text.includes("ex4mple5ecretValue"));
  appendFileSync(path, line.slice(-12) + "\n");
  const copy = new Inbox(dir, log, dir);
  await copy.tick();
  assert.equal(log.all.filter((e) => e.type === "import").length, 2);
  assert.equal(facts(log.all).length, 1);
  const msg = extract(JSON.parse(line), "codex", 2);
  assert.equal(
    commit(
      log,
      captureRows("codex", "P", "A", getSession("codex", { path }), [msg]),
    ).count,
    0,
  );
  await copy.configure("codex", "A", "P", "off");
  appendFileSync(path, row("new", 3) + "\n");
  await copy.tick();
  assert.equal(log.all.length, 3);
  // What was said while it was off stays out. What comes after is taken.
  const other = path.replace(/[^\\/]+$/, "rollout-2026-01-01-" + "b".repeat(8) + "-1111-4111-8111-" + "b".repeat(12) + ".jsonl");
  writeFileSync(other, row("private", 5) + "\n");
  await copy.configure("codex", "A", "P", "resume");
  await idle(copy);
  assert.equal(log.all.length, 3);
  appendFileSync(path, row("after", 6) + "\n");
  appendFileSync(other, row("later", 7) + "\n");
  await copy.tick();
  assert.equal(log.all.length, 5);
  assert.doesNotMatch(JSON.stringify(log.all), /private/);
  await copy.configure("codex", "A", "P", "off");
  await copy.configure("codex", "A", "P", "all");
  await idle(copy);
  // Asked for everything, it takes everything.
  assert.equal(log.all.length, 7);
  assert(
    !readFileSync(join(dir, "source-settings.json"), "utf8").includes(
      "Xin chào",
    ),
  );
});
test("new mode starts at last byte and never backfills a baseline export", async () => {
  const { log, inbox, file } = fixture();
  const path = file(".codex/sessions/demo.jsonl", row("Before") + "\n");
  const exp = file(
    "inbox/openai/a.json",
    JSON.stringify({ id: "a", messages: [{ role: "user", text: "old" }] }),
  );
  for (const id of ["codex", "openai"])
    await inbox.configure(id, "P", "A", "new");
  await idle(inbox);
  appendFileSync(path, row("After", 1) + "\n");
  appendFileSync(exp, " ");
  await inbox.tick();
  assert.deepEqual(
    log.all.map((e) => e.text),
    ["After"],
  );
  file(
    "inbox/openai/b.json",
    JSON.stringify({ id: "b", messages: [{ role: "user", text: "After2" }] }),
  );
  await inbox.tick();
  assert.deepEqual(
    log.all.map((e) => e.text),
    ["After", "After2"],
  );
});
test("Claude top-level and Antigravity full transcript only, no metadata, system, tool or reasoning", async () => {
  const { log, inbox, file } = fixture();
  file(
    ".claude/projects/p/x.jsonl",
    [
      { type: "user", message: { role: "user", content: "Hello" } },
      {
        type: "assistant",
        message: {
          role: "assistant",
          content: [
            { type: "text", text: "Hi" },
            { type: "thinking", text: "hidden" },
          ],
        },
      },
      {
        type: "api-request-blob",
        message: { role: "user", content: "hidden" },
      },
    ]
      .map((x) => JSON.stringify(x))
      .join("\n"),
  );
  file(
    ".claude/projects/p/subagents/agent-z.jsonl",
    JSON.stringify({
      type: "user",
      message: { role: "user", content: "hidden" },
    }),
  );
  const base = ".gemini/antigravity-cli/brain/123/.system_generated/logs/";
  file(
    base + "transcript.jsonl",
    JSON.stringify({ type: "USER_INPUT", content: "hidden" }),
  );
  file(
    base + "transcript_full.jsonl",
    [
      {
        type: "USER_INPUT",
        content:
          "<USER_REQUEST>Question</USER_REQUEST><ADDITIONAL_METADATA>hidden",
      },
      { type: "PLANNER_RESPONSE", content: "Answer", thinking: "hidden" },
      { type: "SYSTEM_MESSAGE", content: "hidden" },
    ]
      .map((x) => JSON.stringify(x))
      .join("\n"),
  );
  for (const id of ["claudecode", "antigravity"]) {
    await inbox.configure(id, "A", "P", "all");
    await idle(inbox);
  }
  assert.deepEqual(
    log.all.map((e) => e.text),
    ["Hello", "Hi", "Question", "Answer"],
  );
  assert(!JSON.stringify(log.all).includes("hidden"));
});
test("large journal with oversized tool row, archive move and erased task", async () => {
  const { log, inbox, file, dir } = fixture();
  const path = file(
    ".codex/sessions/abc.jsonl",
    JSON.stringify({ type: "event_msg", payload: "x".repeat(25000000) }) +
      "\n" +
      row("Read me", 2) +
      "\n",
  );
  await inbox.configure("codex", "A", "P", "all");
  await idle(inbox);
  assert.equal(log.all[0].text, "Read me");
  mkdirSync(join(dir, ".codex/archived_sessions"));
  const moved = join(dir, ".codex/archived_sessions/abc.jsonl");
  renameSync(path, moved);
  await inbox.tick();
  assert.equal(log.all.length, 1);
  log.add(log.all[0].task, { type: "erased" }, { kind: "delete" });
  appendFileSync(moved, row("ignored", 3) + "\n");
  await inbox.tick();
  assert.equal(log.all.length, 0);
});
test("topic path survives updates, cross-project retrieval requires approval and sharing and can be revoked", () => {
  const { log } = fixture(),
    task = uuid(),
    project = "A";
  const id = log.add(task, {
    project,
    type: "user",
    title: "Thiết kế UI",
    text: "Mình thích giao diện gọn nhẹ",
  });
  suggest(log, project, task, log.events.get(id));
  const n = facts(log.all)[0];
  assert.equal(n.ref, id);
  assert.equal(knowledge(log.all)[0].path, "Kỹ thuật / Giao diện");
  assert.equal(collect(log, "B", "", "giao diện").length, 0);
  log.add(task, { type: "review", project, ref: n.id, status: "accepted" });
  assert.equal(collect(log, "B", "", "giao diện").length, 0);
  log.add(task, { type: "share", project, ref: n.id, shared: true });
  assert.equal(collect(log, "B", "", "giao diện").length, 1);
  log.add(task, {
    type: "branch",
    project,
    path: branchPath("Kinh nghiệm / UI / Windows"),
  });
  for (let i = 0; i < 20; i++)
    log.add(task, { type: "answer", text: "Oracle Docker VPS SQL", project });
  assert.equal(
    knowledge(log.all, "kinh nghiem", "accepted")[0].path,
    "Kinh nghiệm / UI / Windows",
  );
  log.add(task, { type: "review", project, ref: n.id, status: "retired" });
  assert.equal(collect(log, "B", "", "giao diện").length, 0);
  assert.throws(() => branchPath("one//two"));
});
test("browser imports are gated by source and project, pause takes effect immediately", async () => {
  const { dir, log } = fixture();
  log.db.close();
  const hub = new Hub(dir, async () => {
    throw Error("offline");
  });
  hub.inbox.home = dir;
  const dto = {
    op: "webcapture",
    source: "gemini",
    project: "A",
    alias: "P",
    thread: "/app/demo",
    messages: [{ role: "user", text: "ok" }],
  };
  try {
    await assert.rejects(hub.dispatch(dto, true));
    await hub.inbox.configure("gemini", "A", "P", "all");
    await idle(hub.inbox);
    await assert.rejects(
      hub.dispatch({
        op: "settings",
        action: "option",
        project: "B",
        id: "gemini",
        key: "downloads",
        on: true,
      }),
      /đúng dự án/,
    );
    assert(!hub.inbox.settings.gemini.downloads);
    await assert.rejects(hub.dispatch({ ...dto, project: "B" }, true));
    assert.equal((await hub.dispatch(dto, true)).count, 1);
    assert.equal((await hub.dispatch(dto, true)).count, 0);
    await hub.inbox.configure("gemini", "A", "P", "off");
    await assert.rejects(hub.dispatch(dto, true));
  } finally {
    clearInterval(hub.poll);
    clearInterval(hub.heartbeat);
    clearTimeout(hub.timer);
    hub.log.db.close();
  }
});
test("browser text reconciles with exports while preserving repeated replies", async () => {
  const { log } = fixture();
  const { parseExport } = await import("../agent/memory.mjs");
  const parse = (messages) =>
    parseExport(JSON.stringify({ id: "chat-a", messages }), "claude", "P", "A")
      .rows;
  const web = parse([{ id: "0", role: "user", text: "Lặp lại" }]).map((e) => ({
    ...e,
    via: "web",
  }));
  const exported = parse([
    { id: "aa", role: "human", text: "Lặp lại" },
    { id: "ab", role: "human", text: "Lặp lại" },
  ]);
  assert.equal(commit(log, web).count, 1);
  assert.equal(commit(log, exported).count, 1);
  assert.equal(commit(log, exported).count, 0);
  assert.equal(log.all.length, 2);
});
// Hub Windows: what a person says to an AI in the folder of a project, and no more.
function pc() {
  const f = fixture(), shop = join(f.dir, "Quán Mây"), other = join(f.dir, "chỗ khác");
  f.inbox.strict = true;
  f.inbox.owner = (cwd) => (cwd.startsWith(shop) ? "Quán Mây" : "");
  const now = Date.now();
  const talk = {
    codex: (name, cwd, text, more = { source: "vscode", originator: "Codex Desktop" }) =>
      f.file(".codex/sessions/2026/" + name + ".jsonl", JSON.stringify({ type: "session_meta", payload: { cwd, ...more } }) + "\n" + row(text, 1) + "\n"),
    claudecode: (name, cwd, text, entrypoint = "cli") =>
      f.file(".claude/projects/p/" + name + ".jsonl", JSON.stringify({ type: "user", cwd, entrypoint, message: { role: "user", content: text } }) + "\n"),
    antigravity: (name, text) =>
      f.file(".gemini/antigravity-cli/brain/" + name + "/.system_generated/logs/transcript.jsonl", JSON.stringify({ type: "USER_INPUT", content: text }) + "\n"),
  };
  const agy = (folders, typed) => {
    f.file(".gemini/antigravity-cli/cache/last_conversations.json", JSON.stringify(folders));
    f.file(".gemini/antigravity-cli/history.jsonl", typed.map((x) => JSON.stringify({ display: "…", timestamp: now, ...x })).join("\n"));
  };
  const texts = () => f.log.all.filter((e) => e.type === "import").map((e) => e.project + ": " + e.text).sort();
  return { ...f, shop, other, talk, agy, texts };
}
test("Hub Windows keeps what a person says in the folder of a project, and passes over the rest", async () => {
  const { inbox, talk, agy, texts, shop, other, dir, log } = pc();
  talk.codex("a", shop, "Codex trong dự án");
  talk.codex("b", other, "Codex ngoài dự án");
  talk.codex("c", shop, "Codex do chương trình gọi", { source: "exec", originator: "codex_exec" });
  talk.codex("d", shop, "Agent phụ", { source: { subagent: "review" }, originator: "Codex Desktop" });
  talk.claudecode("a", join(shop, "src"), "Claude trong dự án");
  const later = talk.claudecode("b", other, "Claude ngoài dự án");
  talk.claudecode("c", shop, "Claude do chương trình gọi", "sdk-cli");
  for (const [name, text] of [["n1", "Agy trong dự án"], ["n2", "Agy do chương trình gọi"], ["n3", "Agy ngoài dự án"], ["n4", "Agy không rõ thư mục"], ["n5", "Agy câu đầu tiên"]]) talk.antigravity(name, text);
  agy({ [shop]: "n1", [join(shop, "bot")]: "n2", [other]: "n3", [join(shop, "ui")]: "n5" }, [{ workspace: shop, conversationId: "n1" }, { workspace: other, conversationId: "n3" }, { workspace: join(shop, "ui") }]);
  const all = ["codex", "claudecode", "antigravity"], want = ["Agy câu đầu tiên", "Agy trong dự án", "Claude trong dự án", "Codex trong dự án"].map((x) => "Quán Mây: " + x);
  for (const id of all) (await inbox.configure(id, "Cá nhân", "P", "all"), await idle(inbox));
  assert.deepEqual(texts(), want);
  assert.deepEqual(inbox.status().filter((s) => all.includes(s.id)).map((s) => [s.wide, s.left]), [[false, 2], [false, 3], [false, 3]]);
  // They go on, and still nobody is there. A restart changes nothing either.
  const again = Object.assign(new Inbox(dir, log, dir), { strict: true, owner: inbox.owner });
  appendFileSync(join(dir, ".codex/sessions/2026/c.jsonl"), row("Vẫn là chương trình", 2) + "\n");
  appendFileSync(join(dir, ".codex/sessions/2026/a.jsonl"), row("Nói tiếp", 2) + "\n");
  await again.tick();
  assert.deepEqual(texts(), [...want, "Quán Mây: Nói tiếp"].sort());
  // The folder belongs to a project from now on. What was said before stays out.
  const inShop = again.owner;
  again.owner = (cwd) => (cwd === other ? "Dự án mới" : inShop(cwd));
  appendFileSync(later, JSON.stringify({ type: "user", cwd: other, entrypoint: "cli", message: { role: "user", content: "Giờ đã là dự án" } }) + "\n");
  await again.tick();
  assert(texts().includes("Dự án mới: Giờ đã là dự án") && !texts().some((x) => x.includes("Claude ngoài dự án")));
});
test("a conversation whose first look had no words yet is judged when they come", async () => {
  const { inbox, texts, shop, other, file } = pc();
  const meta = (cwd, source) => JSON.stringify({ type: "session_meta", payload: { cwd, source } }) + "\n";
  const paths = [file(".codex/sessions/x.jsonl", meta(other, "cli")), file(".codex/sessions/y.jsonl", meta(shop, "exec")), file(".codex/sessions/z.jsonl", meta(shop, "cli"))];
  await inbox.configure("codex", "Cá nhân", "P", "new");
  await idle(inbox);
  for (const [i, p] of paths.entries()) appendFileSync(p, row("Câu " + i, 1) + "\n");
  await inbox.tick();
  assert.deepEqual(texts(), ["Quán Mây: Câu 2"]);
});
test("the owner can take everything, and stop that again", async () => {
  const { inbox, talk, texts, shop, other } = pc();
  const path = talk.codex("b", other, "Trước khi bật");
  await inbox.configure("codex", "Cá nhân", "P", "all");
  await idle(inbox);
  assert.deepEqual(texts(), []);
  inbox.option("codex", "wide", true);
  assert(["codex", "claudecode", "antigravity"].every((id) => inbox.status().find((s) => s.id === id).wide));
  appendFileSync(path, row("Sau khi bật", 2) + "\n");
  await inbox.tick();
  assert.deepEqual(texts(), ["Cá nhân: Sau khi bật"]);
  inbox.option("codex", "wide", false);
  appendFileSync(path, row("Sau khi tắt", 3) + "\n");
  talk.codex("e", shop, "Trong dự án");
  await inbox.tick();
  assert.deepEqual(texts(), ["Cá nhân: Sau khi bật", "Quán Mây: Trong dự án"]);
});
test("500 conversations of a program leave no row and no digest", async () => {
  const { inbox, talk, agy, log, dir } = pc(), folders = {};
  for (let i = 0; i < 500; i++) {
    talk.antigravity("m" + i, "Chấm bài số " + i);
    folders[join(dir, "bot", String(i))] = "m" + i;
  }
  agy(folders, []);
  await inbox.configure("antigravity", "Cá nhân", "P", "all");
  await idle(inbox);
  assert.equal(log.all.length, 0);
  assert.equal(inbox.status().find((s) => s.id === "antigravity").left, 500);
});
