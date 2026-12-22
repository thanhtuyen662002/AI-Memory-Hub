// What is read from the reply of a writer, and how its tests are judged.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { judge, readReplies, syntaxErrors } from "../server/draft.mjs";
import { RAW, testArgs, testReport } from "../server/sandbox.mjs";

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

test("A new .js file may hold JSX where the project already writes it that way", () => {
  const page = (name) => ({ path: "src/" + name + ".js", text: "export function " + name + "() {\n  return <div>xin chào</div>;\n}\n" });
  const plain = [{ path: "src/a.js", text: "export const a = 1;\n" }], react = [page("A")];
  assert.deepEqual(syntaxErrors(react, [...react, page("B")]), []);
  assert.deepEqual(syntaxErrors(plain, [...plain, page("B")]).map((e) => e.file), ["src/B.js"]);
  assert.equal(syntaxErrors(react, [...react, { path: "src/C.js", text: "export const c = ;\n" }]).length, 1);
});

test("A test that breaks among many old failures still comes with its reason", (t) => {
  const run = (value) => {
    const dir = mkdtempSync(join(tmpdir(), "draft-"));
    t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 4 }));
    writeFileSync(join(dir, "a.test.mjs"), "import test from 'node:test';\nimport assert from 'node:assert/strict';\n" +
      Array.from({ length: 13 }, (_, i) => "test('cũ " + i + "', () => assert.equal(1, 2));\n").join("") + "test('mới', () => assert.equal(" + value + ", 5));\n");
    const { NODE_TEST_CONTEXT, ...env } = process.env;
    try {
      return testReport(execFileSync(process.execPath, testArgs, { cwd: dir, env, encoding: "utf8" }), 0);
    } catch (e) {
      return testReport(e.stdout, e.status);
    }
  };
  const { problems, known } = judge(run(5), run(4), { list: RAW });
  assert.equal(known, 13);
  assert.deepEqual(problems.map((p) => p.name), ["mới"]);
  assert.match(problems[0].error, /4 !== 5/);
});
