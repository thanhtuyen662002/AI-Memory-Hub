import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  mkdtempSync,
  writeFileSync,
  mkdirSync,
  readFileSync,
  existsSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { Inbox } from "../agent/ingest.mjs";
import { Log } from "../agent/log.mjs";
import { Semantic } from "../agent/semantic.mjs";
import { transcript } from "../agent/desktop.mjs";
import { collect, uuid } from "../agent/memory.mjs";
import { mentions } from "../src/mentions.mjs";
import { validatePlan, waitForConsent } from "../agent/planner.mjs";
const tmp = () => mkdtempSync(join(tmpdir(), "hub-release-"));
test("explicit ordered assignments and single lead are separate; email never routes", () => {
  const route = mentions(
    "@Claude lên kế hoạch, @Codex thực hiện @Antigravity phản biện @Test",
  );
  assert.equal(route.steps.length, 4);
  assert.deepEqual(
    route.steps.map((s) => s.source),
    ["claudecode", "codex", "antigravity", "test"],
  );
  assert.equal(route.steps[2].mode, "review");
  assert.equal(mentions("abc@codex.example").auto, false);
  assert.equal(mentions("@Claude thiết kế bố cục").auto, true);
  for (const text of [
    "@Antigravity bạn nhận được tin nhắn không?",
    "@Antigravity bạn đọc được tin nhắn không",
    "@Claude xin chào",
    "@Codex trả lời trực tiếp bằng một số",
  ]) {
    assert.equal(mentions(text).auto, false);
    assert.equal(mentions(text).direct, true);
  }
  assert(mentions("@Codex chia việc giúp mình được không?").auto);
  assert(!mentions("@Codex kiểm tra @Antigravity có đúng không?").direct);
  assert(mentions("@Claude").error);
  assert(mentions("@Claude làm @Codex @Test @Codex @Test").error);
});
test("planner rejects invalid tools and write escalation, explicit approval required", async () => {
  const build = (s) =>
    validatePlan(
      JSON.stringify({
        steps: [{ source: "codex", mode: "do", task: "hi", ...s }],
      }),
      ["codex", "antigravity"],
    );
  assert.equal(build({})[0].write, false);
  for (const patch of [
    { source: "shell" },
    { source: "test" },
    { mode: "review" },
    { write: "yes" },
    { source: "antigravity", write: true },
  ])
    assert.throws(() => build(patch));
  const r = { controller: new AbortController() };
  const wait = waitForConsent(r, { test: true }, () => {}, 800);
  assert(r.approval.id);
  r.confirm(true);
  await wait;
  assert(!r.approval);
  const cancel = waitForConsent(r, { write: true }, () => {}, 800);
  r.controller.abort();
  await assert.rejects(cancel);
});
test("desktop consent gate, repeated samples, no ambiguous role or draft capture", async () => {
  const dir = tmp(),
    log = new Log(dir),
    inbox = new Inbox(dir, log, dir);
  const snap = {
    source: "openai",
    window: "Demo",
    parts: [
      "Sidebar",
      "You said:",
      "Chào",
      "ChatGPT said:",
      "Câu trả lời",
      "ChatGPT can make mistakes.",
    ],
  };
  assert.equal(transcript(["title", "text", "submit"]).length, 0);
  assert.equal(transcript(["You said:", "unfinished"]).length, 0);
  assert.equal(transcript(snap.parts).length, 2);
  const run = () => inbox.desktop.sample("openai", snap);
  run();
  run();
  assert.equal(log.all.length, 0);
  await inbox.configure("openai", "A", "P", "all");
  run();
  run();
  assert.equal(log.all.length, 0);
  inbox.option("openai", "desktop", true);
  run();
  assert.equal(log.all.length, 0);
  run();
  run();
  assert.deepEqual(
    log.all.map((e) => e.text),
    ["Chào", "Câu trả lời"],
  );
  inbox.option("openai", "desktop", false);
  snap.parts[4] = "private";
  run();
  run();
  assert.equal(log.all.length, 2);
  log.db.close();
});
test(
  "provider archive imports only recognized conversations, no files extracted, idempotent",
  { skip: process.platform !== "win32" },
  async () => {
    const dir = tmp(),
      log = new Log(dir),
      inbox = new Inbox(dir, log, dir);
    const target = join(dir, "inbox", "claude");
    mkdirSync(target, { recursive: true });
    writeFileSync(
      join(dir, "conversations.json"),
      JSON.stringify([
        {
          uuid: "one",
          chat_messages: [
            { sender: "human", text: "xin chào" },
            { sender: "assistant", text: "chào bạn" },
          ],
        },
      ]),
    );
    writeFileSync(join(dir, "ignore.txt"), "Not part of transcript");
    execFileSync(
      "tar.exe",
      [
        "-a",
        "-cf",
        join(target, "claude.zip"),
        "conversations.json",
        "ignore.txt",
      ],
      { cwd: dir, windowsHide: true },
    );
    await inbox.configure("claude", "A", "P", "all");
    for (let i = 0; i < 100 && inbox.running.size; i++)
      await new Promise((r) => setTimeout(r, 20));
    assert.equal(inbox.settings.claude.issue, "");
    assert.equal(log.all.length, 2);
    assert(!existsSync(join(target, "ignore.txt")));
    await inbox.tick();
    assert.equal(log.all.length, 2);
    log.db.close();
  },
);
const model = join(
  process.env.LOCALAPPDATA || "",
  "AI-Memory-Hub",
  "model-e5-v1",
);
test(
  "real quantized E5 · multilingual search, approved-only memory and encrypted index cleanup",
  { skip: !existsSync(join(model, "model_quantized.onnx")) },
  async () => {
    const dir = tmp(),
      log = new Log(dir),
      task = uuid();
    const notes = [
      "Lấy lại tài liệu vô tình xóa khỏi máy tính",
      "Công thức nấu phở gà tại nhà",
      "Thiết kế giao diện trên điện thoại",
      "Viết bài truyền thông cho nhãn hiệu",
      "Đặt vé máy bay du lịch",
      "Phân quyền cho tài khoản khách",
    ];
    const ids = notes.map((text, i) =>
      log.add(i ? uuid() : task, {
        project: "A",
        type: "note",
        status: "candidate",
        tag: "Bài học",
        text,
      }),
    );
    const service = new Semantic(log, model);
    try {
      await service.ready;
      assert.equal(service.state, "ready");
      assert.equal(service.records.size, 6);
      const query = "recover deleted files",
        q = await service.query(query);
      assert.equal(q.v.length, 384);
      assert(Math.abs(Math.hypot(...q.v) - 1) < 0.0001);
      const hit = await service.tree(log.all, query, "all");
      assert.equal(hit[0]?.id, task);
      assert(hit[0].concept);
      assert(!collect(log, "A", "", query, service, q).length);
      log.add(task, {
        project: "A",
        type: "review",
        ref: ids[0],
        status: "accepted",
      });
      assert.equal(collect(log, "A", "", query, service, q)[0]?.id, ids[0]);
      assert.equal(collect(log, "B", "", query, service, q).length, 0);
      log.add(task, { project: "A", type: "erased" }, { kind: "delete" });
      await service.refresh();
      assert.equal(service.records.size, 5);
      assert(!log.db.prepare("SELECT body FROM e5 WHERE id=?").get(ids[0]));
    } finally {
      await service.close();
      log.db.close();
    }
  },
);
