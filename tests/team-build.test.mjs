import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { basename, join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { editPlan } from "../agent/team-plan.mjs";
import { Engine } from "../server/engine.mjs";
import { revision } from "../server/files.mjs";
import { forProject } from "../server/profile-routing.mjs";
import { RAW, endArgs, testArgs, testReport } from "../server/sandbox.mjs";
import { codexApp } from "./codex-app.mjs";

const head = (name) => "import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { " + name + " } from './" + name + ".mjs';\n";
const files = [
  { path: "sum.mjs", text: "export const sum = (a, b) => a + b;\n" },
  { path: "sum.test.mjs", text: head("sum") + "test('cộng', () => assert.equal(sum(2, 3), 5));\n" },
];
const people = [["codex", "Mây"], ["codex", "Bơ"], ["antigravity", "Mochi"]];
const three = {
  summary: "Thêm phép nhân",
  work: [
    { member: "@Mây", task: "phép cộng", paths: ["sum.mjs"], model: "gpt-6-luna", effort: "low" },
    { member: "@Mây", task: "phép nhân", paths: ["mul.mjs"], model: "gpt-6.3-astra", effort: "high" },
    { member: "@Bơ", task: "bài kiểm thử", paths: ["mul.test.mjs"] },
  ],
  reviews: [{ member: "@Mochi", task: "xem lại phép nhân" }],
};
const one = { summary: "Sửa phép cộng", work: [{ member: "@Mây", task: "phép cộng", paths: ["sum.mjs"] }], reviews: three.reviews };
const edit = (path, before, after) => ({ note: "đã sửa " + path, edits: [{ path, before, after }] });
const agree = { ok: true, note: "ổn", issues: [] };
// Without tests of its own a project needs no test run, which keeps these cases quick.
const bare = { start: [files[0]] };
const refuse = (problem, path = "") => ({ ok: false, note: "chưa đạt", issues: [{ path, line: 1, problem, fix: "sửa lại", blocking: true }] });
// What each part of `three` writes when all goes well.
const good = ({ prompt }) =>
  prompt.includes("Việc của bạn: phép cộng") ? edit("sum.mjs", "a + b", "b + a")
    : prompt.includes("Việc của bạn: phép nhân") ? edit("mul.mjs", "", "export const mul = (a, b) => a * b;\n")
      : edit("mul.test.mjs", "", head("mul") + "test('nhân', () => assert.equal(mul(2, 3), 6));\n");
const kind = (prompt) => prompt.includes("TEAM_REVIEW") ? "review" : prompt.includes("TEAM_EDIT · Bạn soạn") ? "write" : "fix";

// A real engine with real tests. Only the AIs are played by `answer`.
// `ends`: the code that a test run ends with, null for one that was killed.
async function hub(t, { start = files, accounts = people, ends } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "team-build-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const actor = randomUUID(), calls = [], state = {};
  const profiles = accounts.map(([agent, name, method = "browser"]) => ({ id: randomUUID(), agent, name, method, state: "ready" }));
  const run = async (opts, seat, prompt) => {
    if (opts.id === "test") {
      calls.push({ kind: "test", copy: basename(opts.work), force: !!opts.force });
      const { NODE_TEST_CONTEXT, ...env } = process.env;
      return new Promise((done) => {
        seat.child = execFile(process.execPath, opts.force ? endArgs : testArgs, { cwd: opts.work, env, maxBuffer: 9e6 }, (e, out) => {
          const code = ends?.(opts);
          done(testReport(out, code === undefined ? (e ? e.code : 0) : code));
        });
      });
    }
    assert.notEqual(opts.write, true);
    const call = {
      kind: kind(prompt), who: profiles.find((p) => p.id === basename(opts.home)).name, prompt,
      tuning: Object.fromEntries(Object.entries(opts.models[opts.id]).filter(([, v]) => v)),
      read: (path) => readFileSync(join(opts.work, path), "utf8"),
    };
    calls.push(call);
    state.peak = Math.max(state.peak || 0, (state.open = (state.open || 0) + 1));
    try {
      await delay(10);
      const v = await state.answer(call);
      return typeof v === "string" ? { text: v } : v[RAW] ? v : { text: JSON.stringify(v) };
    } catch (e) {
      // The engine takes any error for trouble with an AI. A failed check is not that.
      if (e.code === "ERR_ASSERTION") state.wrong ||= e;
      throw e;
    } finally {
      state.open--;
    }
  };
  const key = randomBytes(32).toString("hex");
  let engine = new Engine(dir, key, run);
  const scope = engine.scope(actor);
  scope.save("profiles", profiles);
  const op = (name, args) => engine.handle(actor, { op: name, project: "QA", ...args });
  const { revision: base } = await op("upload", { files: start, base: revision([]) });
  const known = forProject(profiles);
  return {
    op, calls, base, profiles, scope,
    get engine() { return engine; },
    restart: () => (engine = new Engine(dir, key, run)),
    plan: async (raw, limit) => editPlan(raw, {
      who: (name) => known.find((p) => "@" + p.tag === name), accounts: known, files: (await op("download")).files, limit,
    }),
    begin: async (answer, plan, more) => {
      state.answer = answer;
      const job = randomUUID();
      await op("start", { job, task: randomUUID(), agent: "codex", write: true, teamBuild: { plan, request: "Thêm phép nhân cho máy tính", ...more } });
      return job;
    },
    finish: async (job) => {
      let j;
      do j = await op("poll", { job, version: j?.version, wait: 5000 });
      while (j.status === "running");
      if (state.wrong) throw state.wrong;
      return j;
    },
    left: () => readdirSync(scope.root).filter((name) => name.startsWith("session-")),
    get peak() { return state.peak; },
  };
}
async function build(t, raw, answer, { limit, change = (p) => p, ...more } = {}) {
  const h = await hub(t, more), plan = change(await h.plan(raw, limit));
  const job = await h.begin((call) => answer(call, { ...h, job }), plan), j = await h.finish(job);
  const now = (await h.op("download")).files;
  assert.deepEqual(h.left(), []);
  return { ...h, plan, job, j, result: j.summary, now, text: (path) => now.find((f) => f.path === path)?.text, same: revision(now) === h.base };
}
const count = (r, what) => r.calls.filter((c) => c.kind === what).length;
// What the service keeps of a project, such as its drafts.
const kept = (h, what) => readdirSync(h.scope.root).find((f) => f.startsWith(what + "-")).slice(0, -4);
const quota = () => { throw Object.assign(Error("QUOTA"), { kind: "quota" }); };
// The draft goes on once everybody has quota again. `seen` is what the AIs were asked.
async function goOn(r, answer) {
  r.scope.save("profiles", r.profiles);
  const seen = [], j = await r.finish(await r.begin((c) => (seen.push(c), answer(c)), r.plan, { draft: r.result.draft }));
  return { seen, result: j.summary, kinds: seen.map((c) => c.kind) };
}

test("Three parts are written side by side, compared with the untouched copy, reviewed and saved", async (t) => {
  const r = await build(t, three, (c) => {
    if (c.kind === "review") {
      assert.equal(c.who, "Mochi");
      // The draft is in the folder, and the difference is in the question.
      assert.match(c.read("mul.mjs"), /a \* b/);
      assert.match(c.prompt, /=== mul\.mjs \(tệp mới\)\n +1 \+ export const mul/);
      assert.match(c.prompt, / - export const sum = \(a, b\) => a \+ b;\n +1 \+ export const sum = \(a, b\) => b \+ a;/);
      assert.match(c.prompt, /Kiểm thử: 2 bài đạt, không bài nào hỏng thêm/);
      return agree;
    }
    assert.match(c.prompt, /Thêm phép nhân cho máy tính/);
    return good(c);
  });
  assert.equal(r.j.status, "done", r.j.error);
  const { applied, save, paths, turns, people: worked, error } = r.result;
  assert.deepEqual({ applied, save, paths: paths.toSorted(), turns, worked, error },
    { applied: true, save: r.job, paths: ["mul.mjs", "mul.test.mjs", "sum.mjs"], turns: 4, worked: 3, error: undefined });
  assert.match(r.result.text, /^Đã lưu 3 tệp, 2 bài kiểm thử đạt, @Mochi đã phản biện\.$/);
  assert.match(r.text("sum.mjs"), /b \+ a/);
  assert.equal(r.peak, 3);
  assert.deepEqual(r.calls.filter((c) => c.kind === "test").map((c) => c.copy).toSorted(), ["base", "work"]);
  assert.deepEqual(r.calls.filter((c) => c.kind === "write").map((c) => [c.who, c.tuning.model]).toSorted(),
    [["Bơ", undefined], ["Mây", "gpt-6-luna"], ["Mây", "gpt-6.3-astra"]]);
  // One account in two seats still has two names to talk to.
  assert.deepEqual(r.j.crew.members.map((m) => [m.tag, m.role, m.state]),
    [["Mây", "writer", "done"], ["Mây_2", "writer", "done"], ["Bơ", "writer", "done"], ["Mochi", "reviewer", "done"]]);
  assert.deepEqual(r.j.outputs.map((o) => o.role), ["writer", "writer", "writer", "test", "reviewer"]);
});

test("The owner of a broken file repairs it with the exact failure, and thinks harder the second time", async (t) => {
  let fixes = 0;
  const r = await build(t, three, (c) => {
    if (c.kind === "review") return agree;
    if (c.kind === "write") return c.prompt.includes("Việc của bạn: phép nhân") ? edit("mul.mjs", "", "export const mul = (a, b) => a + b;\n") : good(c);
    assert.equal(c.who, "Bơ");
    assert.match(c.prompt, /mul\.test\.mjs:4 · nhân\n   Cần: 6\n   Nhận: 5/);
    // The draft in the folder has the parts of everybody.
    assert.match(c.read("mul.test.mjs"), /mul\(2, 3\)/);
    return ++fixes < 2 ? edit("mul.mjs", "a + b;", "a + b; // thử") : edit("mul.mjs", "a + b;", "a * b;");
  });
  assert(r.result.applied, r.result.text);
  assert.deepEqual([fixes, count(r, "review")], [2, 1]);
  assert.deepEqual(r.calls.filter((c) => c.kind === "fix").map((c) => c.tuning), [{}, { model: "gpt-6.3-astra", effort: "high" }]);
  const failed = r.j.outputs.find((o) => o.role === "test");
  assert.deepEqual([failed.ok, failed.report.failures[0].name], [false, "nhân"]);
});

test("Tests that stay red end the build with a kept draft and an untouched project", async (t) => {
  let n = 0;
  const wrong = (c) => edit("sum.mjs", c.read("sum.mjs").match(/=> (.*);/)[1], "a - b - " + ++n);
  const r = await build(t, one, (c) => (assert.notEqual(c.kind, "review"), wrong(c)), { limit: 4 });
  const { applied, error, draft, problems, save } = r.result;
  assert.deepEqual([applied, error, draft, save, r.same], [false, "test", r.job, undefined, true]);
  assert.match(r.result.text, /^Chưa lưu: còn 1 bài kiểm thử lỗi sau \d+ lượt\. Bản nháp được giữ lại\.$/);
  assert.match(problems[0], /sum\.test\.mjs:4 · cộng/);
  assert(r.result.turns <= r.plan.turns);
  const kept = await r.op("changes", { draft });
  assert.deepEqual(kept.problems, problems);
  assert.deepEqual([kept.files[0].path, kept.files[0].before], ["sum.mjs", files[0].text]);
});

test("A test run that was killed counts nothing and saves nothing", async (t) => {
  const r = await build(t, one, (c) => (assert.notEqual(c.kind, "review"), c.kind === "write" ? edit("sum.mjs", "a + b", "b + a") : { note: "không rõ", edits: [] }), { ends: () => null, limit: 4 });
  assert.deepEqual([r.result.applied, r.result.error, r.same], [false, "test", true]);
  assert.match(r.result.problems[0], /^Bộ kiểm thử\n   Lỗi: Chưa chạy hết\./);
  const { ok, report } = r.j.outputs.find((o) => o.role === "test");
  assert.deepEqual([ok, report.passed, report.failed], [false, 0, 1]);
});

test("Files are ended with their last test only after a run that was cut off", async (t) => {
  const runs = (r) => r.calls.filter((c) => c.kind === "test").map((c) => c.copy + (c.force ? " ended" : ""));
  const r = await build(t, one, (c) => c.kind === "review" ? agree : edit("sum.mjs", "a + b", "b + a"), { ends: (o) => (o.force ? undefined : null) });
  assert.deepEqual([r.result.applied, runs(r)], [true, ["base", "base ended", "work ended"]], r.result.text);
  // A build that is over starts no second run.
  const over = await build(t, one, () => ({ need: ["mul.mjs"], why: "cần phép nhân" }));
  assert.deepEqual([over.result.need, runs(over)], [["mul.mjs"], ["base"]]);
});
test("While an old test is broken a repair leaves old test files alone, and one that is gone is named", async (t) => {
  const start = [files[0], { path: "sum.test.mjs", text: files[1].text + "test('số âm', () => assert.equal(sum(-1, 1), 0));\n" }];
  const both = { ...one, work: [{ member: "@Mây", task: "phép cộng", paths: ["sum.mjs", "sum.test.mjs"] }] };
  let fixes = 0;
  const r = await build(t, both, (c) => {
    if (c.kind === "review") return agree;
    if (c.kind === "write") return edit("sum.mjs", "a + b", "a - b");
    assert.match(c.prompt, /Được sửa: sum\.mjs\nKhông được sửa bài kiểm thử cũ khi còn bài cũ đang lỗi: sum\.test\.mjs\./);
    if (++fixes < 2) return edit("sum.test.mjs", "5)", "-1)");
    assert.match(c.prompt, /sum\.test\.mjs: ngoài phạm vi được sửa/);
    return edit("sum.mjs", "a - b", "b + a");
  }, { start });
  assert.deepEqual([r.result.applied, r.result.paths, fixes], [true, ["sum.mjs"], 2], r.result.text);
  // A case the plan added itself may be corrected.
  const added = await build(t, both, (c) => c.kind === "review" ? agree
    : c.kind === "write" ? edit("sum.test.mjs", "5));\n", "5));\ntest('lớn', () => assert.equal(sum(20, 30), 60));\n") : edit("sum.test.mjs", "60", "50"), { start });
  assert.match(added.result.text, /^Đã lưu 1 tệp, 3 bài kiểm thử đạt/);
  const gone = await build(t, both, (c) => c.kind === "review" ? (assert.match(c.prompt, /Bài kiểm thử cũ không còn chạy: sum\.test\.mjs · số âm\. /), agree)
    : edit("sum.test.mjs", "test('số âm', () => assert.equal(sum(-1, 1), 0));\n", ""), { start });
  assert.equal(gone.result.text, "Đã lưu 1 tệp, 1 bài kiểm thử đạt, @Mochi đã phản biện. 1 bài kiểm thử cũ không còn chạy: số âm.");
  // Where nothing else may be repaired, or a writer insists, only a new plan helps.
  const only = await build(t, { ...one, work: [{ member: "@Mây", task: "bài kiểm thử", paths: ["sum.test.mjs"] }] }, () => edit("sum.test.mjs", "5)", "6)"), { start });
  const insists = await build(t, both, (c) => c.kind === "write" ? edit("sum.mjs", "a + b", "a - b") : edit("sum.test.mjs", "5)", "-1)"), { start });
  const way = " Nếu bài kiểm thử cũ không còn đúng với yêu cầu, nhắn “Lập lại kế hoạch”. Bản nháp được giữ lại.";
  assert.deepEqual([only.result.text, insists.result.text], ["Chưa lưu: còn 1 bài kiểm thử lỗi sau 1 lượt." + way, "Chưa lưu: Mây chưa gửi được kết quả dùng được." + way]);
});

test("Tests may not be skipped, dropped or edited outside the plan", async (t) => {
  // It ran before the change and is skipped after it. Nothing failed, and still nothing is saved.
  const start = [files[0], { path: "sum.test.mjs", text: files[1].text + "test('đổi chỗ', { skip: sum.off }, () => assert.equal(sum(3, 2), 5));\n" }];
  const off = await build(t, one, (c) => c.kind === "review" ? agree
    : c.kind === "write" ? edit("sum.mjs", "a + b;\n", "a + b;\nsum.off = true;\n") : edit("sum.mjs", "sum.off = true;", "sum.off = true; // vẫn vậy"), { start, limit: 4 });
  assert.deepEqual([off.result.applied, off.result.error, off.same], [false, "test", true]);
  assert.match(off.result.problems[0], /đổi chỗ\n   Lỗi: Trước có chạy, giờ bị bỏ qua/);
  assert.equal(count(off, "review"), 0);
  const tamper = await build(t, one, () => ({ note: "sửa cả bài", edits: [...edit("sum.mjs", "a + b", "a - b").edits, ...edit("sum.test.mjs", "5", "-1").edits] }), { limit: 4 });
  assert.deepEqual([tamper.result.applied, tamper.same, tamper.result.paths], [false, true, []]);
  assert.match(tamper.calls[1].prompt + tamper.calls[2].prompt, /sum\.test\.mjs: ngoài phạm vi được sửa\. Chỉ sửa: sum\.mjs/);
});

test("What failed before is reported, not blamed, and may be repaired", async (t) => {
  const start = [files[0], { path: "sum.test.mjs", text: files[1].text + "test('cũ', () => assert.equal(sum(1, 1), 3));\n" }];
  const r = await build(t, one, (c) => {
    if (c.kind === "review") return assert.match(c.prompt, /1 bài đạt, không bài nào hỏng thêm so với bản gốc\. 1 bài đã lỗi từ trước/), agree;
    return c.kind === "write" ? edit("sum.mjs", "a + b", "a - b") : edit("sum.mjs", "a - b", "b + a");
  }, { start });
  assert(r.result.applied);
  assert.match(r.result.text, /1 bài kiểm thử đạt, @Mochi đã phản biện\. 1 bài đã lỗi từ trước khi sửa\.$/);
  // The first try broke one test. The old failure does not count against it.
  const [bad, fine] = r.j.outputs.filter((o) => o.role === "test");
  assert.deepEqual([bad.ok, bad.report.failed, bad.report.known, fine.ok, fine.report.failed], [false, 1, 1, true, 1]);
  assert.match(bad.text, /^1\. sum\.test\.mjs:\d+ · cộng\n(?![^]*cũ)/);
});

test("Without tests a counter-review is enough, and the result says so", async (t) => {
  const r = await build(t, one, (c) => {
    if (c.kind === "review") return assert.match(c.prompt, /Chưa chạy kiểm thử được: dự án chưa có bài kiểm thử Node/), agree;
    return edit("sum.mjs", "a + b", "b + a");
  }, { start: [files[0]] });
  assert.deepEqual([r.result.applied, count(r, "test"), r.plan.untested], [true, 0, "Dự án chưa có bài kiểm thử Node"]);
  assert.match(r.result.text, /Chưa chạy kiểm thử: dự án chưa có bài kiểm thử Node\.$/);
});

test("One unusable reply is asked again with the exact problem, the others keep their work", async (t) => {
  const seen = [];
  const r = await build(t, three, (c) => {
    if (c.kind === "review") return agree;
    if (!c.prompt.includes("Việc của bạn: phép cộng")) return good(c);
    seen.push(c.prompt);
    return seen.length < 2 ? edit("sum.mjs", "a+b", "b + a") : good(c);
  });
  assert(r.result.applied);
  assert.match(seen[1], /edits\[0\] sum\.mjs: before không có trong tệp\. Từ dòng 1 tệp đang là:\nexport const sum = \(a, b\) => a \+ b;|before không có trong tệp\. Đọc lại tệp/);
  // Never usable: that part stays open, the rest of the draft is kept.
  const broken = await build(t, three, (c) => c.prompt.includes("Việc của bạn: phép nhân") ? "Xong rồi nhé." : c.kind === "write" ? good(c) : "Không rõ.", { limit: 6 });
  assert.deepEqual([broken.result.applied, broken.same, broken.result.paths.toSorted()], [false, true, ["mul.test.mjs", "sum.mjs"]]);
  // The owner reads who it was. What was wrong with the reply stays with that reply.
  assert.match(broken.result.text, /^Chưa lưu: (?:Mây|Bơ) chưa gửi được kết quả dùng được\. Bản nháp được giữ lại\.$/);
  assert(!JSON.stringify([broken.result.text, broken.result.problems]).includes("JSON"));
  assert(broken.j.outputs.filter((o) => o.failed).every((o) => /dùng được\. Không thấy JSON/.test(o.text)));
  assert.equal(broken.result.draft, broken.job);
});

test("No change of a reply gets lost, however it is split", async (t) => {
  const two = { ...one, work: [{ member: "@Mây", task: "hai tệp", paths: ["a.mjs", "b.mjs"] }] };
  const [a, b] = ["a", "b"].map((n) => edit(n + ".mjs", "", "export const " + n + " = 1;\n")), both = { note: "hai tệp", edits: [...a.edits, ...b.edits] };
  const better = JSON.parse(JSON.stringify(both).replaceAll("= 1", "= 2")), text = (...x) => x.map((x) => JSON.stringify(x)).join("\n\n");
  for (const [first, asked, value] of [[text(a, b), 2, 1], [text(both, { edits: [] }), 1, 1], [text(both, better), 1, 2],
    [text({ ...a, need: "" }, { ...b, need: "" }), 2, 1]]) {
    let n = 0;
    const r = await build(t, two, (c) => c.kind === "review" ? agree : n++ ? (assert.match(c.prompt, /Có 2 JSON khác nhau\. Gộp mọi thay đổi vào một JSON\./), both) : first, bare);
    assert.deepEqual([r.result.applied, n, r.text("a.mjs"), r.text("b.mjs")], [true, asked, "export const a = " + value + ";\n", "export const b = " + value + ";\n"]);
  }
});

test("Nobody writes a neighbour's file or one outside the plan", async (t) => {
  const near = await build(t, three, (c) => c.prompt.includes("Việc của bạn: phép nhân") ? edit("sum.mjs", "a + b", "0") : c.kind === "write" ? good(c) : "không", { limit: 6 });
  assert.deepEqual([near.result.applied, near.same], [false, true]);
  assert(near.calls.some((c) => c.prompt?.includes("sum.mjs: ngoài phạm vi được sửa. Chỉ sửa: mul.mjs")));
  // Asking for one more file ends the build in words the owner can act on.
  const more = await build(t, one, () => ({ need: ["config.mjs"], why: "Hằng số nằm ở đó." }));
  assert.deepEqual([more.result.applied, more.result.error, more.result.need, more.same, count(more, "write")], [false, undefined, ["config.mjs"], true, 1]);
  assert.equal(more.result.text, "Chưa lưu: cần sửa thêm config.mjs ngoài kế hoạch đã duyệt: hằng số nằm ở đó. Nhắn “Lập lại kế hoạch” để thêm tệp này.");
  // A repair may find that out as well.
  const late = await build(t, one, (c) => c.kind === "review" ? refuse("thuế sai", "sum.mjs")
    : c.kind === "write" ? edit("sum.mjs", "a + b", "b + a") : { need: ["thue.mjs", "phi.mjs"], why: "Số nằm ở đó" }, bare);
  assert.deepEqual([late.result.applied, late.result.need, late.result.draft], [false, ["thue.mjs", "phi.mjs"], late.job]);
  assert.match(late.result.text, / ngoài kế hoạch đã duyệt: số nằm ở đó\. Nhắn “Lập lại kế hoạch” để thêm các tệp này\. Bản nháp được giữ lại\.$/);
});

test("Only a clear yes of a reviewer saves", async (t) => {
  let looks = 0;
  const r = await build(t, one, (c) => {
    if (c.kind === "write") return edit("sum.mjs", "a + b", "b + a");
    if (c.kind === "fix") return assert.match(c.prompt, /@Mochi: sum\.mjs:1 · thiếu ghi chú · Cách sửa: sửa lại/), edit("sum.mjs", "b + a;", "b + a; // tổng");
    if (++looks > 1) return assert.match(c.prompt, /Lần trước phản biện đã nêu:\n1\. sum\.mjs:1 · thiếu ghi chú/), agree;
    return refuse("thiếu ghi chú", "sum.mjs");
  });
  assert(r.result.applied, r.result.text);
  assert.deepEqual([looks, count(r, "fix"), count(r, "test")], [2, 1, 3]);
  const never = await build(t, one, (c) => c.kind === "review" ? refuse("chưa đạt") : edit("sum.mjs", c.read("sum.mjs").match(/=> (.*)\n/)[1], "b + a; // " + randomUUID()), bare);
  assert.deepEqual([never.result.applied, never.result.error, never.same], [false, "review", true]);
  // An answer without a clear verdict is asked for once more and never counts as a yes.
  for (const odd of ["Có, ổn.", { ok: "true", note: "ổn" }, { ok: true, note: "ổn", issues: [{ problem: "hỏng", blocking: true }] }]) {
    const vague = await build(t, one, (c) => c.kind === "review" ? odd : edit("sum.mjs", "a + b", "b + a"), bare);
    assert.deepEqual([vague.result.applied, vague.result.error, vague.same, count(vague, "review")], [false, "review", true, 2]);
  }
});

test("An objection is told to every reviewer until it is settled, also when a draft goes on", async (t) => {
  const told = /Lần trước phản biện đã nêu:\n1\. (?:@Mochi: )?sum\.mjs:1 · xóa hết dữ liệu[^]*Người sửa trả lời: Cần như vậy\./;
  const object = () => refuse("xóa hết dữ liệu", "sum.mjs"), write = (c) => c.kind === "write" ? edit("sum.mjs", "a + b", "b + a") : { note: "Cần như vậy.", edits: [] };
  // Who objected cannot look again, but somebody else does.
  let looks = 0;
  const two = await build(t, { ...one, reviews: [...one.reviews, { member: "@Cốm", task: "xem" }] }, (c) => c.kind !== "review" ? write(c)
    : ++looks < 3 ? (c.who === "Mochi" ? object() : agree) : c.who === "Mochi" ? quota() : (assert.match(c.prompt, told), agree), { ...bare, accounts: [people[0], people[2], ["antigravity", "Cốm"]] });
  assert.deepEqual([two.result.applied, looks], [true, 4], two.result.text);
  // Nobody else is there, so the draft waits with the objection.
  looks = 0;
  const alone = await build(t, one, (c) => c.kind !== "review" ? write(c) : looks++ ? quota() : object(), { ...bare, accounts: [people[0], people[2]] });
  assert.deepEqual([alone.result.applied, alone.result.error], [false, "quota"]);
  const first = await goOn(alone, (c) => c.kind === "review" ? agree : write(c));
  assert.deepEqual([first.kinds, first.result.applied], [["review"], true]);
  assert.match(first.seen[0].prompt, told);
  // The owner presses Dừng while the second reviewer still reads, or the service
  // restarts while the writer thinks about it.
  for (const stop of [true, false]) {
    const h = await hub(t, { ...bare, accounts: [people[0], people[2], ["antigravity", "Cốm"]] }), at = Promise.withResolvers(), end = Promise.withResolvers();
    const plan = await h.plan({ ...one, reviews: [...one.reviews, { member: "@Cốm", task: "xem" }] });
    const wait = () => (setTimeout(at.resolve, 100), end.promise);
    const job = await h.begin((c) => c.kind === "write" ? write(c) : c.kind === "fix" || (stop && c.who === "Cốm") ? wait() : c.who === "Mochi" ? object() : agree, plan);
    await at.promise;
    if (stop) {
      await h.op("stop", { job });
      end.reject(Error("Đã dừng."));
      await h.finish(job);
    } else h.restart();
    const { kinds, seen, result } = await goOn({ ...h, plan, result: { draft: job } }, (c) => c.kind === "review" ? agree : write(c));
    assert.deepEqual([kinds, result.applied], [["review", "review"], true]);
    for (const c of seen) assert.match(c.prompt, /Lần trước phản biện đã nêu:\n1\. sum\.mjs:1 · xóa hết dữ liệu/);
  }
  // A draft of the version before knows less, but it knows this.
  const open = await build(t, one, (c) => c.kind === "review" ? object() : write(c), bare), drafts = kept(open, "drafts");
  assert.equal(open.result.error, "review");
  open.scope.save(drafts, open.scope.load(drafts).map(({ red, raised, fixed, notes, heard, ...d }) => d));
  const next = await goOn(open, (c) => c.kind === "review" ? agree : write(c));
  assert.deepEqual([next.kinds, next.result.applied], [["fix", "review"], true]);
  assert.match(next.seen[1].prompt, told);
});

test("Remarks that block nothing travel with the answer", async (t) => {
  const r = await build(t, one, (c) => c.kind === "review" ? { ok: true, note: "ổn", issues: [{ path: "sum.mjs", line: 1, problem: "có thể đặt tên rõ hơn", blocking: false }] } : edit("sum.mjs", "a + b", "b + a"), bare);
  assert.deepEqual([r.result.applied, count(r, "fix")], [true, 0]);
  assert.match(r.j.outputs.at(-1).text, /^Đồng ý · ổn\nGóp ý thêm:\n1\. sum\.mjs:1 · có thể đặt tên rõ hơn$/);
});

test("A stop saves nothing and keeps the draft", async (t) => {
  const r = await build(t, one, async (c, h) => {
    if (c.kind !== "review") return edit("sum.mjs", "a + b", "b + a");
    await h.op("stop", { job: h.job });
    return agree;
  }, bare);
  assert.deepEqual([r.j.status, r.j.kind, r.result.applied, r.same, r.result.draft], ["cancelled", undefined, false, true, r.job]);
  assert.match(r.result.text, /^Đã dừng\. Bản nháp được giữ lại\.$/);
});

test("A part that was still being written at a stop is written when the draft goes on", async (t) => {
  const r = await build(t, { ...three, work: three.work.slice(0, 2) }, async (c, h) => {
    if (c.kind === "write" && c.prompt.includes("Việc của bạn: phép nhân")) {
      // The other part is in the draft by now.
      for (let j; !j?.outputs.length; ) j = await h.op("poll", { job: h.job, version: j?.version, wait: 5000 });
      await h.op("stop", { job: h.job });
      throw Error("AI đã dừng.");
    }
    return good(c);
  }, bare);
  assert.deepEqual([r.j.status, r.result.text, r.result.paths, r.result.problems],
    ["cancelled", "Đã dừng. Bản nháp được giữ lại.", ["sum.mjs"], ["Phần chưa làm (mul.mjs): phép nhân"]]);
  const { kinds, result } = await goOn(r, (c) => c.kind === "review" ? agree : good(c));
  assert.deepEqual([kinds, result.applied, result.paths.toSorted()], [["write", "review"], true, ["mul.mjs", "sum.mjs"]]);
});

test("A project that changed during the build is never overwritten", async (t) => {
  const r = await build(t, one, (c, h) => {
    if (c.kind !== "review") return edit("sum.mjs", "a + b", "b + a");
    const [job] = h.scope.load("runs-" + readdirSync(h.scope.root).find((f) => f.startsWith("runs-")).slice(5, -4));
    h.scope.save(job.project, [{ path: "other.mjs", text: "// bản mới" }]);
    return agree;
  }, bare);
  assert.deepEqual([r.result.applied, r.result.draft], [false, r.job]);
  assert.match(r.result.text, /tệp của dự án đã đổi trong lúc nhóm làm/);
  assert.deepEqual(r.now, [{ path: "other.mjs", text: "// bản mới" }]);
});

test("A plan that was changed after the approval never starts", async (t) => {
  const h = await hub(t), plan = await h.plan(three);
  const start = (change, more) => {
    const p = structuredClone(plan);
    return h.begin(() => assert.fail("no AI may start"), change(p) || p, more);
  };
  for (const change of [
    (p) => { p.reviewers[0] = { ...p.reviewers[0], profileId: p.parts[0].profileId, agent: "codex" }; },
    (p) => { p.reviewers = []; },
    (p) => { p.parts[0].agent = "antigravity"; p.parts[0].profileId = p.reviewers[0].profileId; },
    (p) => { p.parts[1].paths = ["sum.mjs"]; },
    (p) => { p.parts[0].paths.push("sum.test.mjs"); },
    (p) => { p.parts[0].paths.push("sum.test.mjs"); p.paths.push("sum.test.mjs"); },
    (p) => { p.added = []; },
    (p) => { p.turns = 99; },
    (p) => { p.parts[0].paths = ["../sum.mjs"]; p.paths[0] = "../sum.mjs"; },
    () => null,
  ]) await assert.rejects(start((p) => change(p) === null ? "x" : p), /Kế hoạch không hợp lệ|Tệp đã đổi/);
  // The accounts are looked at again as well.
  const all = h.scope.load("profiles");
  h.scope.save("profiles", all.map((p) => (p.name === "Mochi" ? { ...p, state: "login" } : p)));
  await assert.rejects(start(() => {}), (e) => /Mochi không còn dùng được/.test(e.message) && e.account === all[2].id);
  h.scope.save("profiles", all);
  const { revision: base } = await h.op("upload", { files: [{ path: "sum.test.mjs", text: files[1].text + "\n" }], base: h.base });
  assert.deepEqual(await h.op("checkPlan", { plan }), { stale: ["sum.test.mjs"] });
  await assert.rejects(start(() => {}), (e) => (assert.deepEqual(e.stale, ["sum.test.mjs"]), /sum\.test\.mjs/.test(e.message)));
  await h.op("upload", { files: [files[1]], base });
  assert.deepEqual(await h.op("checkPlan", { plan }), { ok: true });
  assert.equal(h.calls.length, 0);
});

test("The largest plan a lead may propose is one the engine accepts", async (t) => {
  const names = ["m1", "m2", "m3", "m4"];
  const r = await build(t, {
    summary: "Bốn phần", work: names.map((n) => ({ member: "@Mây", task: "viết " + n, paths: [n + ".mjs"] })),
    reviews: [{ member: "@Bơ", task: "xem" }, { member: "@Mochi", task: "xem" }],
  }, (c) => {
    if (c.kind === "review") return agree;
    const [, name] = c.prompt.match(/Việc của bạn: viết (m\d)/);
    return edit(name + ".mjs", "", "export default " + name.slice(1) + ";\n");
  }, { ...bare, limit: 1 });
  assert(r.result.applied, r.result.text);
  assert.deepEqual([r.result.paths.length, r.peak], [4, 4]);
  assert.match(r.result.text, /@Bơ, @Mochi đã phản biện/);
});

test("An account that ran out hands its work to another one, and a reviewer never checks its own", async (t) => {
  const out = () => { throw Object.assign(Error("QUOTA"), { kind: "quota" }); };
  const r = await build(t, one, (c) => c.kind === "review" ? agree : c.who === "Mây" ? out() : edit("sum.mjs", "a + b", "b + a"), bare);
  assert(r.result.applied, r.result.text);
  assert.match(r.result.text, /Mây hết hạn mức nên Bơ làm thay\.$/);
  assert.deepEqual(r.calls.filter((c) => c.kind === "write").map((c) => c.who), ["Mây", "Bơ"]);
  // The only other account wrote the draft, so nobody is left to check it.
  const alone = await build(t, one, (c) => c.kind === "review" ? out() : edit("sum.mjs", "a + b", "b + a"), { ...bare, accounts: [people[0], people[2]] });
  assert.deepEqual([alone.result.applied, alone.result.error, alone.result.account, alone.same], [false, "quota", alone.profiles[1].id, true]);
  assert.match(alone.result.text, /^Chưa lưu: Mochi đã hết hạn mức\. Bản nháp được giữ lại\.$/);
  // A paid account never steps in by itself.
  const paid = await build(t, one, (c) => c.kind === "review" ? out() : edit("sum.mjs", "a + b", "b + a"), { ...bare, accounts: [people[0], people[2], ["gemini", "Quế", "api"]] });
  assert.deepEqual([paid.result.applied, paid.calls.some((c) => c.who === "Quế")], [false, false]);
});

test("Trouble on the way is tried once more, a refused model falls back to the usual one", async (t) => {
  for (const trouble of [{ kind: "busy" }, { kind: "lost" }, { kind: "empty" }]) {
    let n = 0;
    const r = await build(t, one, (c) => {
      if (c.kind === "review") return agree;
      if (!n++) throw Object.assign(Error("trục trặc"), trouble);
      return edit("sum.mjs", "a + b", "b + a");
    }, bare);
    assert.deepEqual([r.result.applied, n, r.result.turns], [true, 2, 2], trouble.kind);
  }
  const models = [];
  const r = await build(t, { ...one, work: [{ ...one.work[0], model: "gpt-6-luna", effort: "high" }] }, (c) => {
    if (c.kind === "review") return agree;
    models.push(c.tuning);
    if (c.tuning.model) throw Object.assign(Error("Model không dùng được với tài khoản này."), { kind: "model" });
    return edit("sum.mjs", "a + b", "b + a");
  }, bare);
  assert(r.result.applied);
  assert.deepEqual(models, [{ model: "gpt-6-luna", effort: "high" }, { effort: "high" }]);
  // Out of time: the next try thinks less, and the end says it in plain words.
  const levels = [];
  const slow = await build(t, { ...one, work: [{ ...one.work[0], effort: "xhigh" }] }, (c) => {
    levels.push(c.tuning.effort);
    throw Object.assign(Error("AI chưa trả lời kịp trong 8 phút."), { kind: "lost", late: true });
  }, bare);
  assert.deepEqual(levels.slice(0, 2), ["xhigh", "medium"]);
  assert.deepEqual([slow.result.applied, slow.result.error, slow.result.text], [false, "lost", "Chưa lưu: Mây chưa trả lời kịp."]);
});

test("Antigravity gets the files, then the light model when it says nothing, then somebody else looks", async (t) => {
  const silent = () => { throw Object.assign(Error("AI không trả lời."), { kind: "empty" }); };
  const run = async (says, raw = one, more) => {
    const r = await build(t, raw, (c) => c.kind !== "review" ? edit("sum.mjs", "a + b", "b + a") : says(c), { ...bare, ...more });
    return { ...r, looks: r.calls.filter((c) => c.kind === "review") };
  };
  const light = (c) => c.tuning.model === "gemini-4-hydrogen" ? agree : silent();
  const twice = await run(light);
  assert(twice.result.applied, twice.result.text);
  assert.deepEqual(twice.looks.map((c) => [c.who, c.tuning.model]), [["Mochi", undefined], ["Mochi", "gemini-4-hydrogen"]]);
  for (const c of twice.looks) assert(c.prompt.split("Tệp của dự án (dữ liệu")[1].includes("b + a"), "the draft is not in the message");
  const other = await run((c) => c.who === "Mochi" ? silent() : agree);
  assert(other.result.applied, other.result.text);
  assert.deepEqual(other.looks.map((c) => c.who), ["Mochi", "Mochi", "Bơ"]);
  assert.match(other.result.text, /Mochi không trả lời được nên Bơ làm thay\.$/);
  // Whoever wrote the draft never judges it. Then it stays a draft, as before.
  const alone = await run(silent, one, { accounts: [people[0], people[2]] });
  assert.deepEqual([alone.result.applied, alone.looks.length, alone.same], [false, 2, true]);
  // The model the owner pinned stays.
  const h = await run(light, { ...one, reviews: [{ ...one.reviews[0], model: "gemini-4-carbon", effort: "high" }] });
  assert.deepEqual(h.looks.map((c) => c.tuning.model), ["gemini-4-carbon", "gemini-4-hydrogen"]);
});

test("A few lines of notes are reviewed at a medium level, everything else as planned", async (t) => {
  const run = async (path, { says = () => agree, effort = "high", model = "gemini-4-carbon", more = "" } = {}) => {
    const raw = { ...one, work: [{ ...one.work[0], paths: [path] }], reviews: [{ ...one.reviews[0], model, effort }] };
    const r = await build(t, raw, (c) => c.kind === "review" ? says(c) : c.prompt.includes("Bản nháp chưa đạt") ? edit(path, "42", "43") : edit(path, "40", "42" + more),
      { start: [files[0], { path, text: "Trà sữa: 40\n" }] });
    return [r.result.applied, ...r.calls.filter((c) => c.kind === "review").map((c) => c.tuning.effort)];
  };
  assert.deepEqual(await run("gia.md"), [true, "medium"]);
  // Asked for on purpose, code, a file that steers an AI, and a long change.
  assert.deepEqual(await run("gia.md", { model: "gemini-4-hydrogen", effort: "xhigh" }), [true, "xhigh"]);
  assert.deepEqual(await run("gia.mjs"), [true, "high"]);
  assert.deepEqual(await run("AGENTS.md"), [true, "high"]);
  assert.deepEqual(await run("gia.md", { more: "\nTrà đào: 30".repeat(400) }), [true, "high"]);
  // Something was wrong, so the second look is a thorough one.
  let n = 0;
  assert.deepEqual(await run("gia.md", { says: () => n++ ? agree : refuse("giá sai", "gia.md") }), [true, "medium", "high"]);
});

test("A seat keeps its Codex session, and a refused model is not asked for again", async (t) => {
  const h = await hub(t), about = /Người dùng đã duyệt kế hoạch/;
  const { apps, launch } = codexApp(({ text, tuning }) => tuning.model ? { error: { message: "", codexErrorInfo: "modelNotFound" } }
    : JSON.stringify(text.includes("Bài kiểm thử lỗi") ? edit("sum.mjs", "a - b", "b + a") : edit("sum.mjs", "a + b", "a - b")));
  Object.assign(h.engine, { live: true, launch });
  const raw = { ...one, work: [{ ...one.work[0], model: "gpt-6-luna", effort: "high" }] };
  const run = async () => {
    const job = await h.begin(() => agree, await h.plan(raw)), { summary } = await h.finish(job);
    assert(summary.applied, summary.text);
    return job;
  };
  const job = await run();
  // The thread with the refused model ended. The next one wrote and repaired.
  assert.deepEqual(apps.map((x) => [x.texts.length, x.running]), [[1, false], [2, false]]);
  const [write, repair] = apps[1].texts;
  assert(about.test(write) && !about.test(repair));
  assert.deepEqual(apps[1].sent.filter((m) => m.method === "turn/start").map((m) => m.params.effort), ["high", "high"]);
  await h.op("undo", { save: job, confirm: true });
  await run();
  assert.equal(apps.length, 3);
});

test("Everybody knows what the project holds and hides, and who has no folder gets the files", async (t) => {
  const h = await hub(t, { ...bare, accounts: [people[0], ["gemini", "Quế", "api"]] });
  await h.op("upload", { withheld: [{ path: "khoa.pem", why: "Không phải tệp mã hoặc văn bản" }] });
  const job = await h.begin(
    (c) => c.kind === "review" ? agree : edit("sum.mjs", "a + b", "b + a"),
    await h.plan({ ...one, reviews: [{ member: "@Quế", task: "xem lại" }] }),
  );
  assert((await h.finish(job)).summary.applied);
  const [write, review] = h.calls.map((c) => c.prompt);
  for (const prompt of [write, review]) assert.match(prompt, /Dự án có 1 tệp, .*: sum\.mjs\.[^]*khoa\.pem \(không phải tệp mã hoặc văn bản\)/);
  assert.match(write, /Thư mục hiện tại là bản sao của dự án/);
  assert.match(review, /Bạn không mở được thư mục của dự án[^]*=== sum\.mjs\nexport const sum = \(a, b\) => b \+ a;\n$/);
});

test("The words of the AI are read as written, and shown masked", async (t) => {
  const key = "sk-proj-" + "a1B2c3D4e5F6g7H8".repeat(3), raw = JSON.stringify({ ...edit("sum.mjs", "a + b", "b + a"), note: "khóa " + key });
  const r = await build(t, one, (c) => c.kind === "review" ? agree : { text: "[đã ẩn]", [RAW]: raw }, bare);
  assert(r.result.applied, r.result.text);
  assert(!JSON.stringify(r.j).includes(key));
  assert.match(r.j.outputs[0].text, /^khóa \[đã ẩn\]/);
});

test("A message during the review is answered before anything is saved", async (t) => {
  let told = false;
  const say = (h, text) => told || ((told = true), h.op("say", { job: h.job, text }));
  const r = await build(t, one, async (c, h) => {
    if (c.kind === "write") return edit("sum.mjs", "a + b", "b + a");
    if (c.kind === "fix") return assert.match(c.prompt, /Người dùng nhắn thêm[\s\S]*- @Mây: đổi tên thành tong/), edit("sum.mjs", "b + a;", "b + a; export const tong = sum;");
    assert.deepEqual(await say(h, "đổi tên thành tong"), c.prompt.includes("tong") ? true : { to: "Mây" });
    return agree;
  }, bare);
  assert(r.result.applied, r.result.text);
  assert.match(r.text("sum.mjs"), /tong/);
  assert.match(r.calls.at(-1).prompt, /Người dùng nhắn thêm[\s\S]*đổi tên thành tong/);
  // A friendly word costs a look, not the draft.
  told = false;
  const kind = await build(t, one, async (c, h) => {
    if (c.kind === "write") return edit("sum.mjs", "a + b", "b + a");
    if (c.kind === "fix") return { note: "không cần sửa", edits: [] };
    await say(h, "cảm ơn, trông ổn đấy");
    return agree;
  }, bare);
  assert(kind.result.applied, kind.result.text);
  assert.match(kind.calls.at(-1).prompt, /trông ổn đấy/);
});

test("A message sent while the draft is being written pays for its own round", async (t) => {
  for (const ends of ["well", "badly"]) {
    let told = false;
    const r = await build(t, one, async (c, h) => {
      if (!told) {
        told = true;
        await h.op("say", { job: h.job, text: "thêm hàm tong", to: "@Mây" });
      }
      if (ends === "badly") return edit("sum.mjs", c.read("sum.mjs").match(/=> (.*);/)[1], "0 * " + randomUUID().replace(/\D/g, "1").slice(0, 6));
      if (c.kind === "review") return c.read("sum.mjs").includes("tong") ? agree : refuse("thiếu hàm tong", "sum.mjs");
      return c.kind === "write" ? edit("sum.mjs", "a + b", "b + a") : edit("sum.mjs", "b + a;", "b + a; export const tong = sum;");
    }, { change: (p) => ({ ...p, turns: 2 }) });
    if (ends === "well") assert(r.result.applied, r.result.text);
    else {
      assert.deepEqual([r.result.applied, r.same], [false, true]);
      assert(r.result.turns > 2);
    }
  }
});

test("What the owner said during a build stays with its draft", async (t) => {
  const wish = "đổi tên thành tong", few = { ...bare, accounts: [people[0], people[2]] }, write = edit("sum.mjs", "a + b", "b + a");
  const goes = async (r) => {
    assert.match(r.result.text, / đã hết hạn mức\. Bản nháp được giữ lại\. Chưa xử lý lời nhắn: đổi tên thành tong\.$/);
    const { seen, kinds, result } = await goOn(r, (c) => c.kind === "review" ? agree : edit("sum.mjs", "b + a;", "b + a; export const tong = sum;"));
    assert.deepEqual([kinds, result.applied], [["fix", "review"], true]);
    for (const { prompt } of seen) assert.match(prompt, /Người dùng nhắn thêm[^]*\n- @Mây: đổi tên thành tong\n/);
    // It was answered, so it is not said to be open.
    assert.equal(result.text.includes(wish), false);
  };
  // Said while the draft was written, and then nobody could look at it.
  await goes(await build(t, one, async (c, h) => {
    if (c.kind === "review") return quota();
    await h.op("say", { job: h.job, text: wish });
    return write;
  }, few));
  // Said during the review, and then nobody could write. Not even a restart would have lost it.
  let there;
  await goes(await build(t, one, async (c, h) => {
    if (c.kind === "fix") return quota();
    if (c.kind === "write") return write;
    await h.op("say", { job: h.job, text: wish });
    there = h.scope.load(kept(h, "drafts"))[0].notes;
    return agree;
  }, few));
  assert.deepEqual(there, [{ to: "Mây", text: wish }]);
  // One that a writer has answered is not work any more, but whoever checks still reads it.
  let looks = 0;
  const done = await build(t, one, async (c, h) => {
    if (c.kind !== "review") return c.kind === "write" ? write : edit("sum.mjs", "b + a;", "b + a; export const tong = sum;");
    if (looks++) return quota();
    await h.op("say", { job: h.job, text: wish });
    return agree;
  }, few);
  assert.match(done.result.text, / đã hết hạn mức\. Bản nháp được giữ lại\.$/);
  const { seen, kinds, result } = await goOn(done, () => agree);
  assert.deepEqual([kinds, result.applied, seen[0].prompt.includes(wish)], [["review"], true, true]);
});

test("A kept draft goes on after a restart, and a saved edit can be taken back", async (t) => {
  const h = await hub(t), plan = await h.plan(three, 7);
  // The first run ends while one part is missing.
  const first = await h.finish(await h.begin((c) => {
    if (c.prompt.includes("Việc của bạn: phép nhân") || c.kind === "fix") throw Object.assign(Error("Kết nối với AI bị gián đoạn."), { kind: "lost" });
    return good(c);
  }, plan));
  const { draft } = first.summary;
  assert.deepEqual([first.summary.applied, first.summary.error, draft], [false, "lost", first.id]);
  h.restart();
  const seen = [], id = await h.begin((c) => {
    seen.push(c);
    return c.kind === "review" ? agree : good(c);
  }, plan, { draft }), next = await h.finish(id);
  assert(next.summary.applied, next.summary.text);
  // Only what was missing is written again.
  assert.deepEqual(seen.map((c) => c.kind), ["write", "review"]);
  assert.match(seen[0].prompt, /Việc của bạn: phép nhân/);
  await assert.rejects(h.op("changes", { draft }), /Không còn bản nháp/);
  const { files: now } = await h.op("changes", { save: next.summary.save });
  assert.deepEqual(now.find((f) => f.path === "mul.mjs"), { path: "mul.mjs", before: null, after: "export const mul = (a, b) => a * b;\n" });
  await assert.rejects(h.op("undo", { save: id }), /Xác nhận/);
  // Not when somebody changed a file of it since.
  const { revision: changed } = await h.op("upload", { files: [{ path: "mul.mjs", text: "// khác\n" }], base: (await h.op("info")).revision });
  await assert.rejects(h.op("undo", { save: id, confirm: true }), (e) => (assert.deepEqual(e.stale, ["mul.mjs"]), true));
  await h.op("upload", { files: [{ path: "mul.mjs", text: now.find((f) => f.path === "mul.mjs").after }], base: changed });
  const { revision: back } = await h.op("undo", { save: id, confirm: true });
  assert.equal(back, h.base);
  assert.deepEqual((await h.op("download")).files.toSorted((a, b) => (a.path < b.path ? -1 : 1)), files);
  // The answer may have been lost on its way, so a second press agrees.
  await h.op("upload", { files: [{ path: "mul.mjs", text: "// khác\n" }], base: back });
  const { revision: later } = await h.op("info");
  assert.deepEqual(await h.op("undo", { save: id, confirm: true }), { revision: later });
  assert.equal((await h.op("download")).files.find((f) => f.path === "mul.mjs").text, "// khác\n");
});

test("Drafts and saves are few, sealed and can be thrown away", async (t) => {
  const h = await hub(t, bare), ids = [];
  for (let i = 0; i < 4; i++) {
    const job = await h.begin((c) => c.kind === "review" ? refuse("chưa đạt") : edit("sum.mjs", c.read("sum.mjs").match(/=> (.*)\n/)[1], "b + a; // bản " + randomUUID()), await h.plan(one, 2));
    ids.push((await h.finish(job)).summary.draft);
  }
  await assert.rejects(h.op("changes", { draft: ids[0] }), /Hub giữ 3 bản gần nhất/);
  // An edit that is saved leaves them where they are.
  assert((await h.finish(await h.begin((c) => c.kind === "review" ? agree : edit("sum.mjs", "a + b", "b + a"), await h.plan(one)))).summary.applied);
  for (const draft of ids.slice(1)) assert.equal((await h.op("changes", { draft })).files.length, 1);
  // Nor does one that is taken back in the end.
  const back = await h.finish(await h.begin((c) => c.kind === "review" ? refuse("chưa đạt") : edit("sum.mjs", ...(c.kind === "write" ? ["b + a", "a - b"] : ["a - b", "b + a"])), await h.plan(one)));
  assert.match(back.summary.text, /^Không có thay đổi nào cần lưu\./);
  assert.deepEqual(h.scope.load(kept(h, "drafts")).map((d) => d.id), ids.slice(1).reverse());
  await h.op("dropDraft", { draft: ids[3] });
  await assert.rejects(h.op("changes", { draft: ids[3] }), /Không còn bản nháp/);
  await assert.rejects(h.begin(() => ({}), await h.plan(one), { draft: ids[3] }), /Không còn bản nháp/);
  for (const name of readdirSync(h.scope.root).filter((f) => f.endsWith(".enc")))
    assert(!readFileSync(join(h.scope.root, name), "utf8").includes("bản "), name);
  assert(!existsSync(join(h.scope.root, "sum.mjs")));
});
