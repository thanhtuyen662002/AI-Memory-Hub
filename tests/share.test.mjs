// AI programs that are opened directly on a PC read the shared memory there.
// Two real Hubs with one account and folders on disk. No AI starts here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { sharedPages } from "../agent/memory.mjs";
import { dressed } from "../agent/share.mjs";
import { scan } from "../server/files.mjs";
import { start, world } from "./pair-world.mjs";

const project = "Quán Mây";
const put = (file, text) => (mkdirSync(dirname(file), { recursive: true }), writeFileSync(file, text));
const text = (file) => (existsSync(file) ? readFileSync(file, "utf8") : null);
async function pair(t) {
  const w = await world(t), pc = w.machine("pc"), laptop = w.machine("laptop");
  await pc.hub.dispatch({ op: "project", project });
  await start(pc);
  await start(laptop);
  const share = (m, on) => m.act("share", { on }, project);
  return { ...w, pc, laptop, share };
}
const memory = (m, name = "MEMORY.md", at = project) => text(m.file(at + "/.hub/" + name));
const line = (v) => JSON.stringify(v) + "\n";
const codex = (role, words, n) => line({ type: "response_item", ordinal: n, timestamp: new Date(1766000000000 + n * 1000).toISOString(), payload: { type: "message", role, content: [{ type: "input_text", text: words }] } });

test("a talk in the project folder on the PC is read by the AIs opened on the laptop", async (t) => {
  const { pc, laptop, share, names } = await pair(t);
  const rules = "Quy tắc của tôi.\r\nLuôn trả lời ngắn.";
  put(join(laptop.home, ".claude/CLAUDE.md"), rules);
  put(join(laptop.home, ".codex/config.toml"), "");
  put(join(pc.home, ".codex/sessions/a.jsonl"),
    line({ type: "session_meta", payload: { id: "a", cwd: pc.file(project).toUpperCase() } }) + codex("user", "Menu nên có mấy món?", 1) + codex("assistant", "Mười hai món là vừa.", 2));
  put(join(pc.home, ".codex/sessions/b.jsonl"),
    line({ type: "session_meta", payload: { id: "b", cwd: pc.home } }) + codex("user", "Chuyện ngoài quán", 1));
  await pc.hub.inbox.configure("codex", "Cá nhân", "Chính", "all");
  while (pc.hub.inbox.running.size) await delay(10);
  await pc.hub.dispatch({ op: "note", project, text: "Giá luôn tính theo nghìn đồng.", always: true });
  await pc.hub.dispatch({ op: "note", project, text: "Quán mở cửa lúc bảy giờ." });
  await pc.go(2);
  await laptop.go(2);
  // Nothing before the owner says yes on this machine.
  laptop.hub.connector.share.tick();
  assert.equal(memory(laptop), null);
  assert.equal(text(join(laptop.home, ".claude/CLAUDE.md")), rules);
  assert.deepEqual((await laptop.act("state", {}, project)).local.share, { on: false, folders: 0, programs: ["codex", "claudecode"], issue: "" });

  const { share: state } = await share(laptop, true);
  assert.deepEqual([state.on, state.programs, state.issue], [true, ["codex", "claudecode"], ""]);
  const page = memory(laptop);
  assert.match(page, /# Quy tắc của chủ dự án\n[^#]*nghìn đồng/);
  assert.match(page, /# Ghi nhớ\n[^#]*bảy giờ/);
  assert.match(page, /Hỏi: Menu nên có mấy món\?\n {2}Codex: Mười hai món là vừa\./);
  assert.doesNotMatch(page, /Chuyện ngoài quán/);
  assert.doesNotMatch(memory(laptop, "MEMORY.md", "Cá nhân"), /Chuyện ngoài quán/);
  assert.match(memory(laptop, page.match(/talks\/[\w-]+\.md/)[0]), /Mười hai món là vừa/);
  // The other machine has its own switch.
  pc.hub.connector.share.tick();
  assert.equal(memory(pc), null);
  // The programs are told, and only those on this machine.
  const told = text(join(laptop.home, ".claude/CLAUDE.md"));
  assert.ok(told.startsWith(rules + "\r\n<!-- AI Memory Hub"));
  assert.ok(!/[^\r]\n/.test(told));
  assert.match(text(join(laptop.home, ".codex/AGENTS.md")), /\.hub\/MEMORY\.md/);
  assert.ok(!existsSync(join(laptop.home, ".gemini")));
  // None of it is synced, listed as left out, or a project of its own.
  await laptop.go(2);
  assert.ok(!(await names(project)).some((n) => n.includes(".hub")));
  assert.deepEqual(scan(laptop.file(project)).withheld, []);
  // What is new comes by itself. The same content is not written again.
  await pc.hub.dispatch({ op: "note", project, text: "Thứ hai quán nghỉ." });
  await pc.go();
  await laptop.go();
  laptop.hub.connector.share.tick();
  assert.match(memory(laptop), /Thứ hai quán nghỉ/);

  await share(laptop, false);
  assert.ok(!existsSync(laptop.file(project + "/.hub")) && !existsSync(laptop.file("Cá nhân/.hub")));
  assert.equal(text(join(laptop.home, ".claude/CLAUDE.md")), rules);
  assert.ok(!existsSync(join(laptop.home, ".codex/AGENTS.md")));
  assert.deepEqual(laptop.hub.connector.cfg.share, { on: false, places: [], files: {} });
});

test("an AI that is opened directly can look up everything the project knows", async (t) => {
  const { pc } = await pair(t), { log } = pc.hub, note = (text, more) => [randomUUID(), { project, type: "note", status: "accepted", tag: "Bài học", source: "Bạn", text, ...more }];
  log.addAll(Array.from({ length: 1500 }, (_, i) => note("Điều số " + i + ": " + "chi tiết về món ăn trong quán ".repeat(4))));
  log.addAll(Array.from({ length: 60 }, (_, i) => [randomUUID(), { project, type: "digest", chat: randomUUID(), through: i + 1, machine: "Laptop", title: "Việc " + i, text: "Đã làm xong\n\nphần " + i }]));
  const pages = sharedPages(log, project), lines = (s) => s.split("\n").filter((l) => l.startsWith("- ["));
  // One line each, so whoever looks for a word gets the whole of it.
  assert.equal(lines(pages.notes).length, 1500);
  assert.equal(lines(pages.done).length, 60);
  assert.match(pages.notes, /Điều số 0: /);
  assert.match(lines(pages.done).at(-1), /Laptop\] “Việc 0”: Đã làm xong phần 0$/);
  // The first page stays short and says where the rest is.
  assert(pages.main.length < 20000, String(pages.main.length));
  assert.match(pages.main, /\.hub\/notes\.md`: toàn bộ 1500 ghi nhớ/);
  assert.match(pages.main, /\.hub\/done\.md`: tóm tắt của 60 việc/);
  assert.equal(sharedPages(log, "Trống").done, "");
});

test("a talk stays in the project it began in, and one that was under way stays where it was", async (t) => {
  const { pc } = await pair(t), at = (n) => join(pc.home, ".claude/projects/p", n + ".jsonl");
  const claude = (words, uuid, cwd) => line({ type: "user", uuid, cwd, timestamp: "2026-12-01T00:00:00Z", message: { role: "user", content: words } });
  put(at("old"), claude("Trước khi bật", "1", pc.file(project)));
  await pc.hub.inbox.configure("claudecode", "Cá nhân", "Chính", "new");
  while (pc.hub.inbox.running.size) await delay(10);
  appendFileSync(at("old"), claude("Sau khi bật", "2", pc.file(project)));
  put(at("new"), claude("Mở trong quán", "3", pc.file(project + "/src")));
  await pc.hub.inbox.tick();
  appendFileSync(at("new"), claude("Rồi ra ngoài", "4", pc.home));
  // Read by a version that did not look at the folder.
  pc.hub.inbox.option("claudecode", "wide", true);
  put(at("before"), claude("Ngày xưa", "5", pc.home));
  await pc.hub.inbox.tick();
  pc.hub.inbox.option("claudecode", "wide", false);
  const { offsets } = pc.hub.inbox.settings.claudecode;
  for (const k of ["project", "wide"]) delete Object.values(offsets).at(-1)[k];
  appendFileSync(at("before"), claude("Hôm nay", "6", pc.file(project)));
  await pc.hub.inbox.tick();
  const said = (p) => pc.hub.log.of(p).filter((e) => e.type === "import").map((e) => e.text).sort();
  assert.deepEqual(said(project), ["Mở trong quán", "Rồi ra ngoài", "Sau khi bật"]);
  assert.deepEqual(said("Cá nhân"), ["Hôm nay", "Ngày xưa"]);
  // Begun while it was off. What comes after belongs to its folder too.
  await pc.hub.inbox.configure("claudecode", "Cá nhân", "Chính", "off");
  put(at("paused"), claude("Lúc đang tắt", "7", pc.file(project)));
  await pc.hub.inbox.configure("claudecode", "Cá nhân", "Chính", "resume");
  while (pc.hub.inbox.running.size) await delay(10);
  appendFileSync(at("paused"), claude("Lúc đã bật lại", "8", pc.file(project)));
  await pc.hub.inbox.tick();
  assert.ok(said(project).includes("Lúc đã bật lại") && !said(project).includes("Lúc đang tắt"));
  // Of two folders, one in the other, the inner one is meant.
  pc.hub.bindings.inner = { project: "Con", folder: pc.file(project + "/con") };
  assert.deepEqual([pc.hub.projectAt(pc.file(project + "/con/src")), pc.hub.projectAt(pc.file(project + "/connect"))], ["Con", project]);
  delete pc.hub.bindings.inner;
});

test("it leaves with the folder, the project or the connection, and never takes what others wrote", async (t) => {
  const { pc, share } = await pair(t), s = pc.hub.connector.share;
  put(join(pc.home, ".gemini/GEMINI.md"), "Của tôi\n");
  await pc.hub.dispatch({ op: "project", project: "Tạm" });
  await pc.go(2);
  await share(pc, true);
  assert.ok(memory(pc, "MEMORY.md", "Tạm"));
  // Hidden here.
  await pc.hub.dispatch({ op: "project", project: "Tạm", hidden: true });
  s.tick();
  assert.equal(memory(pc, "MEMORY.md", "Tạm"), null);
  // A file somebody put beside ours stays when ours goes.
  put(pc.file(project + "/.hub/của-tôi.md"), "giữ");
  s.hide();
  assert.deepEqual(readdirSync(pc.file(project + "/.hub")).sort(), [".gitignore", "của-tôi.md"]);
  assert.equal(text(join(pc.home, ".gemini/GEMINI.md")), "Của tôi\n");
  assert.equal(s.cfg.on, true);
  s.tick();
  assert.ok(memory(pc));
  // The owner ends the connection here.
  s.hide(true);
  assert.deepEqual([s.cfg.on, memory(pc), text(join(pc.home, ".gemini/GEMINI.md"))], [false, null, "Của tôi\n"]);
  // The folder of another program is not ours.
  put(pc.file("Cá nhân/.hub/other.txt"), "x");
  const { share: state } = await share(pc, true);
  assert.match(state.issue, /của chương trình khác/);
  assert.deepEqual(readdirSync(pc.file("Cá nhân/.hub")), ["other.txt"]);
  assert.ok(memory(pc));
  // The sync ends: nothing of it is left behind in the project folders.
  await pc.act("rootOff", { confirm: true });
  s.tick();
  assert.equal(memory(pc), null);
  assert.equal(s.cfg.places.length, 0);
  assert.equal(text(join(pc.home, ".gemini/GEMINI.md")), "Của tôi\n");
});

test("a file it cannot read, a drive that is away and a lost mark stop nothing and forget nothing", async (t) => {
  const { pc, share } = await pair(t), s = pc.hub.connector.share, override = join(pc.home, ".codex/AGENTS.override.md");
  mkdirSync(override, { recursive: true });
  await share(pc, true);
  assert.match(s.describe().issue, /Hub tự thử lại/);
  rmSync(override, { recursive: true });
  s.tick();
  assert.equal(s.describe().issue, "");
  // The owner tidied the mark away. What was written goes all the same.
  rmSync(pc.file(project + "/.hub/.gitignore"));
  s.cfg.places.push("Q:\\không-có\\dự án");
  await share(pc, false);
  assert.equal(memory(pc), null);
  assert.deepEqual(s.cfg.places, ["Q:\\không-có\\dự án"]);
  assert.match(s.describe().issue, /Nối lại ổ đĩa/);
});

test("our part goes in and out of a file without changing one sign of the rest", () => {
  for (const own of ["", "a", "a\n", "a\r\nb", "\uFEFFa\n\n", "\n"]) {
    const on = dressed(own, true);
    assert.equal(dressed(on, true), on);
    assert.equal(dressed(on, false), own);
    // Also when the owner goes on writing below it.
    if (own !== "a" && own !== "a\r\nb") assert.equal(dressed(on + "sau\n", false), own + "sau\n");
  }
  assert.equal(dressed(dressed("cuối", true) + "mới\n", false), "cuối\nmới\n");
  const on = dressed("a\n", true);
  assert.equal(dressed(on.replace(/<!-- AI Memory Hub: kết thúc -->/, ""), true), undefined);
});
