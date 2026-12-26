import test from "node:test";
import assert from "node:assert/strict";
import { approvedPlan, editPlan, planHashes, runsAsTest, stalePaths } from "../agent/team-plan.mjs";
import { digest } from "../server/files.mjs";

const may = { id: "p1", agent: "codex", name: "Mây", tag: "Mây", method: "device" };
const lan = { id: "p2", agent: "codex", name: "Lan", tag: "Lan", method: "token" };
const mochi = { id: "p3", agent: "antigravity", name: "Mochi", tag: "Mochi", method: "device" };
const que = { id: "p4", agent: "gemini", name: "Quế", tag: "Quế", method: "api" };
const files = [
  { path: "src/sum.mjs", text: "export const sum = (a, b) => a - b;\n" },
  { path: "src/App.jsx", text: "export const App = 1;\n" },
  { path: "sum.test.mjs", text: 'import "node:test";\nimport { sum } from "./src/sum.mjs";\n' },
  { path: "package.json", text: '{"name":"demo"}' },
  { path: "README.md", text: "# Demo\n" },
];
const plan = (raw, { accounts = [may, lan, mochi], ...options } = {}) => editPlan(
  { summary: "Sửa hàm cộng", work: [{ member: "@Mây", task: "Sửa sum", paths: ["src/sum.mjs"] }], ...raw },
  { files, accounts, who: (name) => accounts.find((p, i) => [p.tag, "@" + p.tag, "a" + (i + 1)].includes(name)), ...options },
);
const problem = (raw, options) => {
  try { plan(raw, options); } catch (e) { return e.message; }
  assert.fail("no problem found");
};

test("Edit plan · a proposal becomes one concrete scope with an independent reviewer", () => {
  const p = plan({
    work: [
      { member: "a1", task: "Sửa sum", paths: ["./src/sum.mjs", "/work/src/math\\pi.mjs"], model: "gpt-6.2-sol", effort: "medium" },
      { member: "@Lan", task: "Thêm bài thử", paths: ["pi.test.mjs", "sum.test.mjs", "package.json"], model: "no such model" },
    ],
  }, { limit: 9 });
  assert.deepEqual(p.parts.map((x) => [x.profileId, x.alias, x.tag, x.agent, x.paths, x.tuning]), [
    ["p1", "Mây", "Mây", "codex", ["src/sum.mjs", "src/math/pi.mjs"], { model: "gpt-6.2-sol", effort: "medium" }],
    ["p2", "Lan", "Lan", "codex", ["pi.test.mjs", "sum.test.mjs", "package.json"], {}],
  ]);
  assert.deepEqual(p.reviewers.map((r) => [r.profileId, r.agent, r.tuning]), [["p3", "antigravity", { effort: "high" }]]);
  assert.ok(p.reviewers[0].task && !p.same && !p.untested);
  assert.deepEqual(p.added, ["src/math/pi.mjs", "pi.test.mjs"]);
  assert.deepEqual(p.unlocked, ["sum.test.mjs", "package.json"]);
  assert.deepEqual(p.tests, ["sum.test.mjs", "pi.test.mjs"]);
  assert.equal(p.turns, 9);
  assert.deepEqual(p.hashes, {
    "src/math/pi.mjs": null, "pi.test.mjs": null,
    "src/sum.mjs": digest(files[0].text), "sum.test.mjs": digest(files[2].text), "package.json": digest(files[3].text),
  });
});
test("Edit plan · a draft on a PC takes a writer from every account, and its turns grow with the team", () => {
  const crowd = Array.from({ length: 9 }, (_, i) => ({ ...may, id: "w" + i, name: "Viết " + i, tag: "Viet" + i }));
  const many = crowd.slice(0, 7).map((p, i) => ({ path: "src/m" + i + ".mjs", text: "export const n = " + i + ";\n" }));
  const work = many.map((f, i) => ({ member: "@Viet" + i, task: "Sửa " + i, paths: [f.path] })), all = [...files, ...many];
  const raw = { mode: "draft", work, reviews: [{ member: "@Viet7" }, { member: "@Viet8" }] }, here = { accounts: crowd, files: all, localDraft: true, limit: Infinity };
  const p = plan(raw, here);
  assert.deepEqual([p.parts.length, p.reviewers.length, p.turns, p.hubTools], [7, 2, 38, true]);
  assert.equal(approvedPlan(p, here).parts.length, 7);
  assert.throws(() => approvedPlan({ ...p, turns: 200 }, here));
  assert.equal(plan(raw, { ...here, long: true }).turns, 200);
  assert.match(problem(raw, { accounts: crowd, files: all }), /cần từ 1 đến 4 phần/);
});
test("Edit plan · reviewers never wrote anything, paid accounts only when named, one account checks in a new session", () => {
  const who = (raw, accounts) => { const p = plan(raw, { accounts }); return [p.reviewers.map((r) => r.profileId), p.same]; };
  assert.deepEqual(who({}, [may, lan, mochi]), [["p3"], undefined]);
  assert.deepEqual(who({}, [may, lan]), [["p2"], undefined]);
  assert.deepEqual(who({ reviews: [{ member: "@Mây", task: "tự xem" }] }, [may, lan]), [["p2"], undefined]);
  assert.deepEqual(who({ reviews: [{ member: "@Quế" }, { member: "@Quế" }, { member: "@Mochi" }] }, [may, que, mochi]), [["p4", "p3"], undefined]);
  assert.deepEqual(who({}, [may, que]), [["p1"], true]);
  const alone = plan({ work: [{ member: "@Mây", task: "x", paths: ["src/sum.mjs"], model: "gpt-6.3-astra" }] }, { accounts: [may] });
  assert.notEqual(alone.reviewers[0].tuning.model, "gpt-6.3-astra");
  // A model the owner pinned stays, whatever the lead asks for.
  const pinned = { ...may, model: "gpt-6-luna" };
  const fixed = plan({ work: [{ member: "@Mây", task: "x", paths: ["src/sum.mjs"], model: "gpt-6.3-astra", effort: "low" }] }, { accounts: [pinned] });
  assert.deepEqual([fixed.parts[0].tuning, fixed.reviewers[0].tuning.model], [{ model: "gpt-6-luna", effort: "low" }, "gpt-6-luna"]);
  assert.deepEqual(plan({ work: [{ member: "@Mây", task: "x", paths: ["src/sum.mjs"], model: "gpt-6.3-astra" }] }, { auto: false }).parts[0].tuning, {});
});
test("Edit plan · one error lists everything to correct, by position and in plain words", () => {
  const text = problem({
    summary: " ",
    work: [
      { member: "@Mochi", task: "x".repeat(16001), paths: ["src/app.jsx", "src", "../a.js", ".env", "package-lock.json"] },
      { member: "@Lan", task: "y", paths: ["README.md", "README.md", "src/sum.mjs/a.js", "src/a\u202ejs.ts"] },
      { member: "@Lan", task: "", paths: ["readme.md", "README.md"] },
      { member: "@Lan", task: "z", paths: [] },
    ],
    reviews: [{ member: "@Ai" }],
  }, { withheld: [{ path: "src/keys.ts", why: "Có khóa hoặc mật khẩu ở dòng 2" }] });
  for (const part of [
    "summary: chưa có nội dung", 'work[0].member: "@Mochi" không phải tài khoản Codex. Chọn trong: @Mây, @Lan', "work[0].task: dài 16001 ký tự, tối đa 16000",
    '"src/app.jsx" sai chữ hoa hoặc chữ thường, tệp có sẵn tên là src/App.jsx', '"src" là thư mục', '"../a.js" nằm ngoài thư mục dự án', '".env" tệp hoặc thư mục ẩn', '"package-lock.json" do trình cài gói tự tạo',
    '"src/sum.mjs/a.js" nằm trong một tệp', "tên có ký tự không nhìn thấy", "work[2].task: chưa có nội dung", '"readme.md" sai chữ hoa', '"README.md" đã giao cho một phần khác',
    "work[3].paths: ghi rõ", 'reviews[0].member: "@Ai" không có trong danh sách',
  ]) assert.ok(text.includes(part), part + "\n" + text);
  assert.match(problem({ work: [{ member: "@Mây", task: "x", paths: ["src/keys.ts"] }] }, { withheld: [{ path: "src/keys.ts", why: "Có khóa hoặc mật khẩu ở dòng 2" }] }), /AI không được xem \(có khóa hoặc mật khẩu ở dòng 2\)/);
  assert.match(problem({ work: [] }), /cần từ 1 đến 4 phần/);
  assert.match(problem({ work: [{ member: "@Mây", task: "x", paths: Array.from({ length: 21 }, (_, i) => "a" + i + ".js") }] }), /21 tệp, tối đa 20/);
  for (const raw of [null, "x", 7, { work: "x" }]) assert.throws(() => editPlan(raw, { who: () => undefined, accounts: [may], files }), /summary: chưa có nội dung/);
  assert.match(problem({}, { accounts: [mochi] }), /Chưa có tài khoản Codex/);
  // Secrets in a task never reach the card or the stored plan.
  assert.ok(!JSON.stringify(plan({ summary: "Dùng ghp_" + "a1".repeat(18) })).includes("ghp_a1"));
});
test("Edit plan · says before the approval when nothing can be tested", () => {
  const with_ = (list, paths = ["src/sum.mjs"]) => plan({ work: [{ member: "@Mây", task: "x", paths }] }, { files: list }).untested;
  const lib = files[0], t = (text, path = "a.test.mjs") => ({ path, text });
  assert.equal(with_(files), undefined);
  assert.equal(with_(files, ["README.md", "docs/moi.md"]), "Chỉ sửa tài liệu");
  assert.equal(with_([lib]), "Dự án chưa có bài kiểm thử Node");
  assert.equal(with_([lib], ["src/sum.mjs", "sum.test.mjs"]), undefined, "the plan brings its own test");
  assert.equal(with_([lib, t('import { it } from "vitest";')]), "Bài kiểm thử cần gói vitest nhưng VPS không có");
  assert.equal(with_([lib, t('import {\n  a,\n} from "./lib.mjs";'), { path: "lib.mjs", text: 'import x from "@scope/pkg/deep";\nexport const a = x;' }]), "Bài kiểm thử cần gói @scope/pkg nhưng VPS không có");
  assert.equal(with_([lib, t('import { a } from "./gone.mjs";')]), "Bài kiểm thử cần gone.mjs nhưng VPS không có");
  // One test file that can run is enough. Types, built-ins and imports inside a function do not count.
  assert.equal(with_([lib, t('import { it } from "vitest";'), t('import test from "node:test";\nimport fs from "fs";\nimport type { X } from "zod";\ntest("a", async () => { await import("zod"); });', "b.test.ts")]), undefined);
  assert.equal(with_([lib, t('const x = require("./src/lib");\nconst fs = require("fs");', "a.test.cjs"), { path: "src/lib.js", text: "module.exports = 1;" }]), undefined);
  for (const [p, yes] of [["a.test.mjs", 1], ["x/a_test.ts", 1], ["test-a.js", 1], ["test/x/y.js", 1], ["test.cjs", 1], ["tests/a.js", 0], ["a.test.tsx", 0], ["a.spec.ts", 0], ["latest.js", 0], ["contest.mjs", 0]]) assert.equal(runsAsTest(p), !!yes, p);
});
test("Edit plan · a new test lacks what the tests of the project lack", () => {
  const card = (list, ...paths) => plan({ work: [{ member: "@Mây", task: "x", paths }] }, { files: list }).untested;
  const t = (text, path = "a.test.mjs") => ({ path, text }), lib = files[0], vitest = "Bài kiểm thử cần gói vitest nhưng VPS không có";
  const jest = { path: "package.json", text: '{"devDependencies":{"jest":"^30.0.0"}}' };
  assert.equal(card([lib, t('import { it } from "vitest";')], "src/sum.mjs", "b.test.mjs"), vitest);
  // A helper beside them proves nothing. A .tsx that Node leaves alone tells as well.
  assert.equal(card([t('import { it } from "vitest";', "src/a.test.ts"), t("export const a = 1;", "src/test/data.ts")], "src/b.test.ts"), vitest);
  assert.equal(card([t('import { it } from "vitest";', "src/A.test.tsx")], "src/b.test.ts"), vitest);
  assert.equal(card([t('import { it } from "vitest";', "src/A.test.tsx")], "src/b.ts"), "Dự án chưa có bài kiểm thử Node");
  // Tests for a browser say nothing about the first test for Node.
  assert.equal(card([t('import { test } from "@playwright/test";', "e2e/home.spec.ts")], "src/b.test.ts"), undefined);
  // Jest and Mocha bring their words along, so nothing is imported.
  const sum = t("const sum = require('./sum')\n\ndescribe('test của sum', () => {\n  it('cộng', () => {})\n})\n", "sum.test.js"), at = { path: "sum.js", text: "" };
  assert.equal(card([jest, at, sum], "nhan.js", "nhan.test.js"), "Bài kiểm thử cần gói jest nhưng VPS không có");
  assert.equal(card([at, sum], "nhan.js"), "Bài kiểm thử cần công cụ kiểm thử riêng nhưng VPS không có");
  // These get them from somewhere, and Node runs them.
  for (const text of [
    "import { describe, it } from 'node:test'\n\ndescribe('a', () => {\n  it('b', () => {})\n})", "const { test } = require('node:test')\ntest('a', () => {})",
    "import { test } from './giup.mjs';\ntest('a', () => {});", "import assert from 'node:assert';\nfunction test(name, run) { run(); }\ntest('a', () => {});",
    "import assert from 'node:assert';\nconst test = (name, run) => run();\ntest('a', () => {});",
  ]) assert.equal(card([jest, t(text), { path: "giup.mjs", text: "export const test = (name, run) => run();" }], "b.test.mjs"), undefined, text);
  // What the plan itself brings is not missing.
  assert.equal(card([t('import test from "node:test";\nimport { b } from "./b.mjs";')], "b.mjs", "c.test.mjs"), undefined);
});
test("Edit plan · a plan for thousands of files is refused at once", () => {
  const paths = Array.from({ length: 20000 }, (_, i) => "src/deep/folder/file-" + i + ".mjs"), at = Date.now();
  assert.match(problem({ work: [{ member: "@Mây", task: "Sửa hết", paths }] }), /có 20000 tệp, tối đa 20 tệp/);
  const good = plan({});
  assert.throws(() => approvedPlan({ ...good, parts: [{ ...good.parts[0], paths }] }, { accounts: [may, lan, mochi], files }), /không hợp lệ/);
  assert(Date.now() - at < 800, "took " + (Date.now() - at) + " ms");
});

test("Edit plan · only what the code really imports can be missing", () => {
  const card = (text, path = "a.mjs") => plan({ work: [{ member: "@Mây", task: "x", paths: ["b.mjs"] }] }, {
    files: [{ path, text }, { path: "a.test.mjs", text: 'import test from "node:test";\nimport "./' + path + '?v=1";\n' }],
  }).untested;
  for (const text of [
    "/*\nimport _ from 'lodash';\n*/", "/**\n * Xem `\n * import _ from 'lodash';\n */", "// it's old\n// `\n", "export const page = `\nimport React from 'react';\n`;",
    "export const page = `<ul>${list.map((x) => `<li>${x}</li>`)}</ul>\nimport React from 'react';\n`;", "export const q = `select * from \"orders\" where id = 1`;",
    "export const hint = `Imported from \"Quán Mây\"`;", "export const list = Array.from('abc')", "export function read(x) {\n  return x.from\n}\n'abc'",
    "export default 1\nimport type { Z } from 'zod'", "export const files = 'src/*.js', more = 'a*/';", "import './a.mjs#x';", "exports.pdf = () => { const p = require('pdfkit'); return p; };",
  ]) assert.equal(card(text), undefined, text);
  const zod = "Bài kiểm thử cần gói zod nhưng VPS không có";
  for (const text of [
    "/* cũ */ \nimport { z } from 'zod';", "import{z}from'zod';", "import {\n  z, // kiểm tra\n  số as n,\n} from \"zod\";", "export * from 'zod/v4';", "const link = 'http://a/*', b = 1;\nimport 'zod';",
    "const {\n  z,\n} = require('zod');", "import type { A } from 'a'\nimport { z } from 'zod'",
  ]) assert.equal(card(text), zod, text);
  // Node looks for a.js, never for a.cjs.
  const called = (name) => plan({}, { files: [files[0], { path: name, text: "" }, { path: "a.test.cjs", text: "const test = require('node:test');\nconst a = require('./a');" }] }).untested;
  assert.deepEqual([called("a.js"), called("a.cjs")], [undefined, "Bài kiểm thử cần a nhưng VPS không có"]);
  // A test may call the project itself.
  const whole = (main, path) => plan({}, { files: [{ path: "package.json", text: JSON.stringify({ main }) }, { path, text: "" }, { path: "test/a.test.cjs", text: "const test = require('node:test');\nconst a = require('..');" }] }).untested;
  assert.deepEqual([whole("./lib/a", "lib/a.js"), whole(undefined, "index.js"), whole("dist/a.js", "a.js")], [undefined, undefined, "Bài kiểm thử cần dist/a.js nhưng VPS không có"]);
  // A long file takes no longer than others.
  const start = performance.now();
  for (const text of ["export\n".repeat(57000), "const x\n".repeat(50000), "import" + " ".repeat(390000), "'\\'".repeat(130000)]) card(text);
  assert(performance.now() - start < 3000);
});
test("Edit plan · an account with a new name keeps its seat under that name", () => {
  const accounts = [{ ...may, name: "Mây hồng", tag: "Mây_hồng" }, lan, { ...mochi, name: "Mochi xanh", tag: "Mochi_xanh" }];
  const { parts, reviewers } = approvedPlan(structuredClone(plan()), { accounts, files });
  assert.deepEqual([...parts, ...reviewers].map((x) => [x.profileId, x.alias, x.tag]), [["p1", "Mây hồng", "Mây_hồng"], ["p3", "Mochi xanh", "Mochi_xanh"]]);
});
test("Edit plan · changes in scope, tests or package.json make it stale, other files do not", () => {
  const p = plan({ work: [{ member: "@Mây", task: "x", paths: ["src/sum.mjs", "src/new.mjs"] }] });
  const now = (change) => stalePaths(p, files.map((f) => (change[f.path] === undefined ? f : { ...f, text: change[f.path] })).filter((f) => f.text !== null).concat(change.more || []));
  assert.deepEqual(now({}), []);
  assert.deepEqual(now({ "README.md": "khác", "src/App.jsx": "khác" }), []);
  assert.deepEqual(now({ "src/sum.mjs": "khác", "package.json": "{}" }).sort(), ["package.json", "src/sum.mjs"]);
  assert.deepEqual(now({ "sum.test.mjs": null }), ["sum.test.mjs"]);
  assert.deepEqual(now({ more: [{ path: "src/new.mjs", text: "có rồi" }, { path: "b.test.mjs", text: "" }, { path: "c.mjs", text: "" }] }).sort(), ["b.test.mjs", "src/new.mjs"]);
  assert.deepEqual(planHashes(["x.js"], []), { "x.js": null });
});
