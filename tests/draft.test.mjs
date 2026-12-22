// What is read from the reply of a writer, and how its tests are judged.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { judge, readReplies, syntaxErrors } from "../server/draft.mjs";

test("A broken reply of a writer or a reviewer keeps the engine from nobody", () => {
  for (const text of ['{"edits":['.repeat(40000), '{"edits": "x" y} '.repeat(24000), "{".repeat(400000)]) {
    const at = Date.now();
    assert.throws(() => readReplies(text, ["edits"]), /JSON/);
    assert(Date.now() - at < 1500, "took " + (Date.now() - at) + " ms");
  }
  assert.deepEqual(readReplies('Trước {x} \n{"edits":[1,],} rồi {"need":["a.js"]}', ["edits", "need"]), [{ edits: [1] }, { need: ["a.js"] }]);
});
import { RAW, testArgs, testReport } from "../server/sandbox.mjs";

const head = "import test, { describe } from 'node:test';\nimport assert from 'node:assert/strict';\n";
// Runs these files as a project, the way the VPS does.
function run(t, files) {
  const dir = mkdtempSync(join(tmpdir(), "draft-"));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 4 }));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  const { NODE_TEST_CONTEXT, ...env } = process.env;
  return new Promise((done) => execFile(process.execPath, testArgs, { cwd: dir, env }, (e, out) => done(testReport(out, e ? e.code : 0))));
}

test("A broken reply is explained, but never with a part of a key", () => {
  const key = "ghp_" + "q7Zk2Lw9Xb4Rt6Vn1Ms8Hd3Pf5Gj0Cy2Ae7U";
  const why = (after) => {
    try {
      readReplies('{"edits":[{"path":"a.js","after":"' + after + '" oops}]}', ["edits"]);
    } catch (e) {
      return e.message;
    }
  };
  assert.match(why("let a = 1;"), /^JSON sai cú pháp gần đoạn: .*oops/);
  assert.equal(why(key), "JSON sai cú pháp");
});

test("A .js file may hold JSX where the project already writes it that way", () => {
  const page = (name) => ({ path: "src/" + name + ".js", text: "export function " + name + "() {\n  return <div>xin chào</div>;\n}\n" });
  const plain = [{ path: "src/a.js", text: "export const a = 1;\n" }], react = [page("A")];
  assert.deepEqual(syntaxErrors(react, [...react, page("B")]), []);
  assert.deepEqual(syntaxErrors(plain, [...plain, page("B")]).map((e) => e.file), ["src/B.js"]);
  // The file may be new, or one that did without until now.
  assert.deepEqual(syntaxErrors([...react, ...plain], [...react, { ...page("a"), path: "src/a.js" }]), []);
  assert.equal(syntaxErrors(plain, [{ ...page("a"), path: "src/a.js" }]).length, 1);
  assert.equal(syntaxErrors([...react, ...plain], [...react, { path: "src/a.js", text: "export const a = ;\n" }]).length, 1);
  assert.equal(syntaxErrors(react, [...react, { path: "src/C.js", text: "export const c = ;\n" }]).length, 1);
});

test("A test that breaks among many old failures still comes with its reason", async (t) => {
  const all = (value) => run(t, { "a.test.mjs": head +
    Array.from({ length: 13 }, (_, i) => "test('cũ " + i + "', () => assert.equal(1, 2));\n").join("") + "test('mới', () => assert.equal(" + value + ", 5));\n" });
  const { problems, known } = judge(...await Promise.all([all(5), all(4)]), { list: RAW });
  assert.equal(known, 13);
  assert.deepEqual(problems.map((p) => p.name), ["mới"]);
  assert.match(problems[0].error, /4 !== 5/);
});

test("A run that was cut off never counts as one in which nothing broke", () => {
  const cut = testReport("TAP version 13\n# tests 2\n# pass 2\n# fail 0\n", null);
  const whole = (state, complete) => ({ ok: complete, text: "", report: { passed: 1, failed: 0, failures: [], complete }, [RAW]: [{ file: "a.test.mjs", name: "cộng", state }] });
  const why = (was, now) => judge(was, now, { list: RAW }).problems.map((p) => p.error.split(" Phần cuối")[0]);
  assert.deepEqual(why(cut, cut), ["Chưa chạy hết."]);
  assert.deepEqual(why(whole("pass", true), cut), ["Chưa chạy hết."]);
  // With nothing to compare to, every test has to pass.
  assert.deepEqual(why(cut, whole("pass", true)), []);
  assert.deepEqual(why(cut, whole("skip", false)), ["Không so được với bản gốc nên mọi bài phải đạt."]);
});

test("One test that fails inside groups is one failure, and only tests are missed", async (t) => {
  const inside = (body) => run(t, { "a.test.mjs": head + "describe('ngoài', () => describe('trong', () => " + body + "));\n" });
  const [good, bad, gone, broken, other, part, wrong] = await Promise.all([
    inside("test('cộng', () => {})"), inside("test('cộng', () => assert.equal(4, 5))"), inside("test('trừ', () => {})"),
    run(t, { "a.test.mjs": head + "describe('ngoài', () => { throw Error('hỏng'); });\n" }),
    run(t, { "a.test.mjs": head + "describe('mới', () => test('cộng', () => {}));\n" }),
    ...["4", "5"].map((x) => run(t, { "a.test.mjs": head + "test('cha', (t) => t.test('con', () => assert.equal(" + x + ", 4)));\n" })),
  ]);
  const names = (was, now, more) => judge(was, now, { list: RAW, ...more }).problems.map((p) => p.name);
  assert.equal(judge(bad, bad, { list: RAW }).known, 1);
  assert.deepEqual(names(good, bad), ["ngoài › trong › cộng"]);
  assert.deepEqual(names(good, gone), ["ngoài › trong › cộng"]);
  for (const now of [gone, other])
    assert.deepEqual(judge(good, now, { list: RAW, paths: ["a.test.mjs"] }).dropped.map((x) => x.name), ["ngoài › trong › cộng"]);
  assert.deepEqual([names(part, wrong), judge(wrong, wrong, { list: RAW }).known], [["cha › con"], 1]);
  // A group that breaks by itself is a failure like any other.
  assert.deepEqual(names(good, broken), ["ngoài"]);
});

test("A new test file has to hold a test, unless the project tests with plain scripts", async (t) => {
  const old = { "a.test.mjs": head + "test('a', () => {});\n" }, script = "import assert from 'node:assert';\nassert.equal(1, 1);\n";
  const empty = async (start, more) =>
    judge(...await Promise.all([run(t, start), run(t, { ...start, ...more })]), { list: RAW, added: Object.keys(more) }).problems.map((p) => p.file + " " + p.error);
  assert.deepEqual(await Promise.all([
    empty(old, { "b.test.mjs": "// chưa viết\n", "test/giup.mjs": "export const a = 1;\n" }),
    empty({ "a.test.mjs": script }, { "b.test.mjs": script }),
  ]), [["b.test.mjs Không có bài nào trong tệp này chạy."], []]);
});
