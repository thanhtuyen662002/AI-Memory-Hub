import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import {
  copyFileSync,
  cpSync,
  mkdtempSync,
  writeFileSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  existsSync,
} from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { Inbox } from "../agent/ingest.mjs";
import { Log } from "../agent/log.mjs";
import { Semantic } from "../agent/semantic.mjs";
import { transcript } from "../agent/desktop.mjs";
import { collect, uuid } from "../agent/memory.mjs";
import { mentions } from "../src/mentions.mjs";
import { validatePlan, waitForConsent } from "../agent/planner.mjs";
import { windows } from "./windows-fixture.mjs";
const tmp = (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hub-release-"));
  t?.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 6 }));
  return dir;
};
const system = join(process.env.SystemRoot || "", "System32");
// Opens a file the way a double click does. Nobody answers its "press any key".
const press = (file, PATH = process.env.PATH) =>
  spawnSync(join(system, "cmd.exe"), ["/d", "/s", "/c", '""' + file + '""'], {
    cwd: tmpdir(),
    env: { ...process.env, PATH },
    input: "",
    encoding: "utf8",
    windowsVerbatimArguments: true,
    timeout: 20000,
  }).stdout;
test(
  "the file to open says in Vietnamese what is missing, and starts the Hub from any folder",
  { skip: process.platform !== "win32" },
  (t) => {
    const dir = join(tmp(t), "Thư mục của tôi & bạn"),
      file = join(dir, "Finora-Windows.cmd"),
      ran = join(dir, "ran");
    mkdirSync(join(dir, "agent"), { recursive: true });
    copyFileSync("Finora-Windows.cmd", file);
    writeFileSync(
      join(dir, "agent", "finora-open.mjs"),
      'import { writeFileSync } from "node:fs"; writeFileSync("ran", process.cwd());',
    );
    // Only System32 on the path, so there is no Node.js.
    assert.match(press(file, system), /chưa có Node\.js.* https:\/\/nodejs\.org,/);
    assert(!existsSync(ran));
    // A window reads accents as UTF-8 only below this line, and a mark in front
    // of the first one would make it show every command.
    const lines = readFileSync(file, "utf8").split("\r\n");
    assert.equal(lines[0], "@echo off");
    assert.equal(lines.findIndex((x) => /[^\x00-\x7f]/.test(x)), lines.indexOf("chcp 65001 >nul") + 1);
    press(file);
    assert.equal(readFileSync(ran, "utf8"), dir);
  },
);
test(
  "the older launcher finds its Hub from the top and from the folder ops",
  { skip: process.platform !== "win32" },
  (t) => {
    const dir = join(tmp(t), "Hub của tôi"),
      ran = join(dir, "ran");
    for (const name of ["agent", "ops"]) mkdirSync(join(dir, name), { recursive: true });
    writeFileSync(
      join(dir, "agent", "open.mjs"),
      'import { writeFileSync } from "node:fs"; writeFileSync("ran", process.cwd());',
    );
    for (const at of ["", "ops"]) {
      const file = join(dir, at, "Open-Hub.vbs");
      copyFileSync("Open-Hub.vbs", file);
      // No profile of this computer, so it asks nothing.
      spawnSync(join(system, "cscript.exe"), ["//B", file], {
        env: { ...process.env, LOCALAPPDATA: dir },
        timeout: 20000,
      });
      assert.equal(readFileSync(ran, "utf8"), dir, at);
      rmSync(ran);
    }
  },
);
test(
  "the Windows package has one file to open, no secrets, and all that its programs load",
  { skip: process.platform !== "win32" },
  async (t) => {
    const dir = tmp(t),
      from = join(dir, "from"),
      root = join(dir, "Hub của tôi");
    // Packed from a copy with a page of its own: the real one may be built right now.
    for (const name of ["agent", "docs", "extension", "ops", "server", "src", "windows", "Finora-Windows.cmd", "Open-Hub.vbs", "package.json", "package-lock.json"]
      .concat(["asn1", "bcrypt-pbkdf", "safer-buffer", "ssh2", "tweetnacl", "yauzl", "pend", "pdfjs-dist", "playwright-core"].map((n) => "node_modules/" + n)))
      cpSync(name, join(from, name), { recursive: true });
    mkdirSync(join(from, "dist"));
    writeFileSync(join(from, "dist", "index.html"), "<!doctype html>");
    execFileSync("pwsh.exe", ["-NoProfile", "-File", join(from, "ops", "Package-Windows.ps1")], { stdio: "pipe" });
    const size=readFileSync(join(from,".local","AI-Memory-Hub-Windows.zip")).length;
    console.log("Windows ZIP bytes",size);
    assert.ok(size<30000000);
    mkdirSync(root);
    execFileSync(join(system, "tar.exe"), ["-xf", join(from, ".local", "AI-Memory-Hub-Windows.zip")], { cwd: root });
    const files = readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => join(e.parentPath, e.name).slice(root.length + 1).replaceAll("\\", "/"));
    assert.deepEqual(files.filter((f) => !f.includes("/")).sort(), ["Finora-Windows.cmd", "package-lock.json", "package.json"]);
    for (const f of ["agent/game-qa.cjs","agent/game-assets.cjs","node_modules/playwright-core/lib/coreBundle.js","extension/icon.png", "extension/manifest.json", "ops/Open-Hub.vbs", "windows/hub.ico"]) assert(files.includes(f), f);
    assert.deepEqual(files.filter((f) => /\.(?:key|pem|aimh|aimember|db|sqlite|log|env)$|(?:^|\/)(?:tests?|\.local|\.git)\//.test(f)), []);
    // Fails at the first import that does not lead to a file of the package. The
    // named ones are fetched by the Hub itself when somebody asks for them.
    await build({
      absWorkingDir: root,
      entryPoints: files.filter((f) => /^(?:agent|server|src)\/.*\.mjs$/.test(f)),
      external: ["@huggingface/tokenizers", "@modelcontextprotocol/sdk", "onnxruntime-node", "zod"],
      bundle: true,
      platform: "node",
      format: "esm",
      outdir: dir,
      write: false,
      logLevel: "silent",
    });
    // It really starts there, up to the page that asks for the sync folder.
    const w = await windows(pathToFileURL(root + "/"));
    t.after(w.end);
    assert.match(await w.boot().next(), /^http:\/\/127\.0\.0\.1:\d+\/#/);
  },
);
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
      join(system, "tar.exe"),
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
