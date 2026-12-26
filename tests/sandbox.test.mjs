import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { execute, failure, perform, RAW, shown, endArgs, testArgs, testReport } from "../server/sandbox.mjs";

const key = "sk-proj-" + "Qw7Er5Ty3Ui9Op1As8Df6Gh4", block = '\n```hub\n{"send":[{"to":"@Bơ","text":"x"}]}\n```';
// A program that writes these events and ends. `job` is what the page can see of it.
async function run(id, events, { code = 0, log = "", job = { steps: [], whole: true }, models = {}, look } = {}) {
  let opts;
  const launch = (o) => {
    opts = o;
    const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), kill() {} });
    void (async () => {
      for (const e of events) {
        child.stdout.write(JSON.stringify(e) + "\n");
        if (look) await delay(150), look(job);
      }
      child.stderr.write(log);
      await delay(2);
      child.emit("close", code);
    })();
    return child;
  };
  const out = await perform({ id, models, machine:"vps", project:"fake" }, job, "hỏi", launch).catch((e) => e);
  return { out, opts, job };
}
const claude = (text) => ({ type: "stream_event", event: { type: "content_block_delta", delta: { type: "text_delta", text } } });
const start = { type: "stream_event", event: { type: "message_start" } };

test("Claude and Antigravity write their answer live, without the request to the Hub", async () => {
  const seen = [], look = (job) => seen.push(job.partial);
  const c = await run("claudecode", [start, claude("Để mình xem."), start, claude("Kết quả "), claude("là 7." + block), { type: "result", result: "Kết quả là 7." + block, usage: { input_tokens: 1, output_tokens: 2 } }], { look });
  assert.deepEqual([c.out.text, c.out[RAW], c.out.cut], ["Kết quả là 7." + block, "Kết quả là 7." + block, undefined]);
  assert(seen.includes("Để mình xem.") && seen.at(-1) === "Kết quả là 7.", JSON.stringify(seen));
  assert(c.opts.params.includes("--include-partial-messages") && c.opts.params.includes("plan"));
  const say = (text_delta) => ({ event: "step_update", step_update: { step_type: "agent_response", text_delta } });
  const a = await run("antigravity", [say("Một "), say("hai."), { event: "result", result: { status: "SUCCESS", response: "Một hai." } }], { look, models: { antigravity: { model: "gemini-4-carbon", effort: "high" } } });
  assert.deepEqual([a.out.text, seen.at(-1)], ["Một hai.", "Một hai."]);
  assert.deepEqual(a.opts.params.slice(0, 2), ["--model", "gemini-4-carbon-high"]);
  assert(a.opts.params.includes("--no-server"));
});

test("A key in an answer is hidden from the page and stays in memory only", async () => {
  const seen = [];
  const { out, job } = await run("claudecode", [claude("Khóa " + key + " đây."), { type: "result", result: "Khóa " + key + " đây." }], { look: (j) => seen.push(j.partial) });
  assert(!JSON.stringify([out, job, seen]).includes(key) && out[RAW].includes(key));
  // Half a key at the end of the text is not shown either.
  assert.equal(shown("Khóa của bạn là " + key.slice(0, 20)), "Khóa của bạn là");
  assert.equal(shown("Xong rồi"), "Xong rồi");
  // A request to the Hub is hidden, also while it begins. JSON somebody asked for is not.
  for (const v of ['{"send": [{"to": "Mây"', '{"title": "Trang chủ", "edit": {"work"', '{"send": ', "{ "]) assert.equal(shown("Đây:\n```json\n" + v), "Đây:");
  for (const v of ['{"title": "Trang chủ", "lang": "vi" }', '{"send": "mỗi sáng", '])
    assert.equal(shown("Đây:\n```json\n" + v), ("Đây:\n```json\n" + v).trimEnd());
});

test("A room keeps a half answer, a draft never does", async () => {
  const half = [claude("Đã xem hai tệp.")];
  const kept = await run("claudecode", half, { code: 1 });
  assert.deepEqual([kept.out.text, kept.out.cut], ["Đã xem hai tệp.", true]);
  assert.equal((await run("claudecode", half, { code: 1, job: { steps: [] } })).out.kind, "lost");
  // Out of quota is no half answer. Another account can write the whole one.
  assert.equal((await run("claudecode", half, { code: 1, log: "usage limit reached" })).out.kind, "quota");
});

test("Every failure gets the class that says what helps", async () => {
  const problem = (text) => [{ event: "result", result: { status: "ERROR", error: text } }];
  for (const [text, kind] of [
    ["RESOURCE_EXHAUSTED: quota exceeded", "quota"], ["401 Unauthorized", "login"], ["model gemini-x is not found", "model"],
    ["503 Service unavailable", "busy"], ["429 too many requests", "busy"], ["connection reset", "lost"],
  ]) assert.equal((await run("antigravity", problem(text), { code: 1 })).out.kind, kind, text);
  // It ends without an error and without a word, whatever it warned about.
  for (const log of ["", "W: connection pool is empty, retry after timeout"]) assert.equal((await run("antigravity", [], { log })).out.kind, "empty");
  assert.equal((await run("antigravity", [], { log: "please log in again" })).out.kind, "login");
  const late = await run("antigravity", problem("print timeout reached"), { code: 1 });
  assert.deepEqual([late.out.kind, late.out.late], ["lost", true]);
  // Its own time limit looks like a usual end without a word. Only the clock tells.
  const { now } = Date, step = [{ event: "step_update", step_update: { step_type: "tool" } }];
  try {
    const slow = await run("antigravity", step, { look: () => (Date.now = () => now() + 480000) });
    assert.deepEqual([slow.out.kind, slow.out.late], ["lost", true]);
  } finally {
    Date.now = now;
  }
  assert.equal((await run("antigravity", step)).out.kind, "empty");
  // Words in an answer or a harmless warning decide nothing.
  assert.equal(failure("Đã đọc 12 tệp trong src"), undefined);
  assert.equal((await run("claudecode", [{ type: "result", result: "Lỗi 401 là do quota." }], { log: "rate limit warning" })).out.text, "Lỗi 401 là do quota.");
});

test("Gemini answers as it writes, and a broken connection keeps what came", async (t) => {
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  const line = (text, more) => "data: " + JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, ...more }], modelVersion: "gemini-3.5-flash" }) + "\r\n\r\n";
  const answer = (chunks, end) => {
    globalThis.fetch = async (url, o) => {
      assert(url.includes(":streamGenerateContent?alt=sse") && o.headers["x-goog-api-key"] === "k" && !url.includes("k="));
      return new Response(new ReadableStream({
        async start(c) {
          for (const x of chunks) c.enqueue(new TextEncoder().encode(x)), await delay(140);
          end ? c.error(end) : c.close();
        },
      }));
    };
  };
  const ask = (job = { steps: [], whole: true }) => perform({ id: "gemini", key: "k", machine:"vps", project:"fake" }, job, "hỏi");
  const all = line("Một ") + line("hai ba bốn.", { finishReason: "STOP" });
  // The pieces of the network do not match the lines.
  answer([all.slice(0, 40), all.slice(40, 95), all.slice(95)]);
  const job = { steps: [], whole: true }, out = await ask(job);
  assert.deepEqual([out.text, out.reported, out.cut, job.partial], ["Một hai ba bốn.", "gemini-3.5-flash", undefined, "Một hai ba bốn."]);
  answer([line("Một nửa ")], Error("mất mạng"));
  assert.deepEqual([(await ask()).text.trim(), (await ask()).cut], ["Một nửa", true]);
  await assert.rejects(ask({ steps: [] }), (e) => e.kind === "lost");
  globalThis.fetch = async () => new Response("{}", { status: 429 });
  await assert.rejects(ask(), (e) => e.kind === "busy");
  globalThis.fetch = async () => new Response("{}", { status: 403 });
  await assert.rejects(ask(), (e) => e.kind === "login");
});

// Runs these files as a project, the way the VPS does.
async function tested(t, files, args = testArgs) {
  const dir = mkdtempSync(join(tmpdir(), "sandbox-tests-"));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 4 }));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  const { NODE_TEST_CONTEXT, ...env } = process.env;
  return execute(spawn(process.execPath, args, { cwd: dir, env, signal: t.signal }));
}

test("A test run says which test failed where, and lists every test for a comparison", async (t) => {
  const { out, code } = await tested(t, {
    "a.test.mjs": 'import { test } from "node:test";\nimport assert from "node:assert";\ntest("cộng", () => {});\ntest("trừ", () => assert.equal(2, 3));\ntest.skip("nhân", () => {});\n',
    "test/b.test.mjs": 'import "./khong-co.mjs";\n',
  });
  const { ok, report, text, [RAW]: tests } = testReport(out, code);
  assert.deepEqual([ok, report.passed, report.failed, report.complete], [false, 1, 2, false]);
  const [one, two] = report.failures.toSorted((x, y) => x.file < y.file ? -1 : 1);
  assert.deepEqual([one.file, one.line, one.name, one.actual, one.expected], ["a.test.mjs", 4, "trừ", "2", "3"]);
  assert(two.file === "test/b.test.mjs" && two.error.includes("khong-co.mjs"), JSON.stringify(two));
  assert.deepEqual(tests.map((x) => [x.name, x.state]).filter(([n]) => ["cộng", "trừ", "nhân"].includes(n)), [["cộng", "pass"], ["trừ", "fail"], ["nhân", "skip"]]);
  assert(!text.includes("hub: ") && text.includes("not ok"));
});

test("A run that was cut off has no result, whatever its tests print", async (t) => {
  const list = JSON.stringify([{ file: "a.test.mjs", line: 1, name: "x", state: "pass" }]);
  const lines = [...["hub ", "hub: ", "\u2028hub: ", "\n# hub ", "\r\nhub: "].map((mark) => mark + list), "tests 1\npass 1\nfail 0"];
  const { out, code } = await tested(t, {
    "a.test.mjs": 'import test from "node:test";\nfor (const line of ' + JSON.stringify(lines) + ') console.log(line);\ntest("trừ", () => { throw Error("sai"); });\n',
  });
  const whole = testReport(out, code);
  assert.deepEqual([whole[RAW].map((x) => [x.name, x.state]), whole.report.passed, whole.report.failed], [[["trừ", "fail"]], 0, 1]);
  const none = (text, code) => {
    const { ok, report, [RAW]: tests } = testReport(text, code);
    assert.deepEqual([ok, report.passed, report.complete, tests], [false, -1, false, undefined], code + " after " + text.slice(-90));
  };
  // Only the last line is the Hub's own. A runner that is ended from outside may
  // stop after any other line, and may still leave with a 1.
  for (const { index } of [...out.matchAll(/\n/g)].slice(0, -1)) for (const code of [0, 1, null]) none(out.slice(0, index + 1), code);
  for (const code of [137, null]) none(out, code);
});

test("Tests that wait for each other are all seen", async (t) => {
  const { out, code } = await tested(t, {
    "a.test.mjs": 'import test from "node:test";\nfor (const name of ["một", "hai", "ba"]) {\n  await test(name, () => {});\n  await new Promise((ok) => setTimeout(ok, 20));\n}\n',
  });
  assert.deepEqual(testReport(out, code)[RAW]?.map((x) => x.name + " " + x.state), ["một pass", "hai pass", "ba pass"]);
});
test("A test that leaves something open or never ends costs the others nothing", { timeout: 20000 }, async (t) => {
  const { out, code } = await tested(t, {
    "a.test.mjs": 'import test from "node:test";\nimport { createServer } from "node:net";\ntest("mở", () => void createServer().listen(0, "127.0.0.1"));\n',
    "b.test.mjs": 'import test from "node:test";\ntest("treo", () => new Promise(() => setInterval(() => {}, 1000)));\ntest("sau", () => {});\n',
  }, endArgs.map((x) => x.replace("=120000", "=300")));
  assert.deepEqual(testReport(out, code)[RAW]?.map((x) => x.name + " " + x.state).toSorted(), ["mở pass", "sau pass", "treo fail"]);
  // Only the second try of a build asks for it.
  const params = [], launch = (o) => (params.push(o.params), spawn(process.execPath, ["--version"]));
  for (const force of [false, true]) await perform({ id: "test", force }, { steps: [] }, "", launch);
  assert.deepEqual(params, [testArgs, endArgs]);
});
