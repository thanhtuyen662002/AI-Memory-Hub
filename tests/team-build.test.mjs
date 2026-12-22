import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Engine } from "../server/engine.mjs";
import { testReport } from "../server/sandbox.mjs";
import { teamPlan } from "../agent/team-plan.mjs";
import { teamWork } from "../agent/team-work.mjs";
import { revision } from "../server/files.mjs";

const members = [
  { source: "antigravity", profileId: randomUUID(), alias: "Mochi" },
  { source: "codex", profileId: randomUUID(), alias: "Mây" },
];
const plan = {
  writer: "a2",
  paths: ["sum.mjs"],
  task: "Sửa tổng",
  reviews: [{ member: "a1", task: "Kiểm tra tổng" }],
};
const files = [
  { path: "sum.mjs", text: "export const sum=(a,b)=>a-b;" },
  {
    path: "sum.test.mjs",
    text: "import {sum} from './sum.mjs'; import test from 'node:test'; import assert from 'node:assert/strict'; test('add',()=>assert.equal(sum(2,3),5));",
  },
];

test("Team plans bind exact roles, scope and turn budget", () => {
  const parse = (changes, limit = 3) =>
    teamPlan(
      { members, limit },
      files,
      JSON.stringify({ ...plan, ...changes }),
    );
  assert.equal(parse({}).repair, false);
  assert.equal(parse({}, 4).repair, true);
  for (const changes of [
    { writer: "a1" },
    { reviews: [] },
    { reviews: [...plan.reviews, ...plan.reviews] },
    { reviews: [{ member: "a3", task: "outside" }] },
    ...[
      "sum.test.mjs",
      "Sum.mjs",
      "../sum.mjs",
      "package.json",
      "abc\u202E.mjs",
    ].map((path) => ({ paths: [path] })),
  ])
    assert.throws(() => parse(changes));
  assert.throws(() => teamPlan({ members, limit: 4 }, files, "not json"));
});

async function scenario(t, mode) {
  const dir = mkdtempSync(join(tmpdir(), "team-build-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const actor = randomUUID(),
    project = "QA",
    calls = [];
  const engine = new Engine(
    dir,
    randomBytes(32).toString("hex"),
    async (opts, j) => {
      const file = (p) => join(opts.work, p);
      calls.push(opts.id);
      if (opts.id === "test") {
        assert.equal(opts.write, false);
        const { NODE_TEST_CONTEXT, ...env } = process.env;
        const r = spawnSync(
          process.execPath,
          ["--test", "--test-reporter=tap"],
          { cwd: opts.work, encoding: "utf8", env },
        );
        return testReport(r.stdout, r.status);
      }
      assert.equal(opts.write, false);
      if (opts.id === "codex") {
        const op =
          mode === "fail" && calls.length > 1
            ? "/"
            : (mode === "repair" && calls.length === 1) || mode === "fail"
              ? "*"
              : "+";
        const edits = [
          {
            path: "sum.mjs",
            before: calls.length === 1 ? "a-b" : "a*b",
            after: "a" + op + "b",
          },
        ];
        if (mode === "extra")
          edits.push({ path: "other.mjs", before: "", after: "// extra" });
        if (mode === "mismatch") edits[0].before = "absent";
        if (mode === "tamper")
          edits.push({ path: "sum.test.mjs", before: "add", after: "changed" });
        return { text: JSON.stringify({ note: "draft", edits }) };
      }
      assert.match(readFileSync(file("sum.mjs"), "utf8"), /a\+b/);
      assert.equal(revision(s.load(j.project)), a.base);
      if (mode === "stale")
        s.save(j.project, [{ path: "other.mjs", text: "// new version" }]);
      if (mode === "stop") await op("stop", { job: a.job });
      return {
        text:
          mode === "invalid"
            ? "yes"
            : JSON.stringify({ ok: mode !== "reject", note: "reviewed" }),
      };
    },
  );
  const s = engine.scope(actor);
  s.save(
    "profiles",
    members.map((m) => ({
      id: m.profileId,
      name: m.alias,
      agent: m.source,
      state: "ready",
      method: "browser",
    })),
  );
  const op = (op, params) => engine.handle(actor, { op, project, ...params });
  const initial = structuredClone(files);
  if (mode === "skip") initial[1].text += " test.skip('skipped',()=>{});";
  if (mode === "empty") initial.pop();
  const { revision: base } = await op("upload", {
    files: initial,
    base: revision([]),
  });
  const a = {
    task: randomUUID(),
    job: randomUUID(),
    base,
    write: true,
    profileId: members[1].profileId,
    agent: "codex",
    prompt: "write",
    teamBuild: {
      repair: ["repair", "fail"].includes(mode),
      paths: ["sum.mjs"],
    },
    sequence: [
      {
        agent: "codex",
        write: true,
        profileId: members[1].profileId,
        prompt: "write",
      },
      { agent: "test", write: false, prompt: "node --test" },
      {
        agent: "antigravity",
        write: false,
        profileId: members[0].profileId,
        prompt: "review",
      },
    ],
  };
  if (mode === "forged") {
    a.sequence[2] = { ...a.sequence[0] };
    await assert.rejects(op("start", a));
    assert.equal(calls.length, 0);
    return;
  }
  await op("start", a);
  let j;
  do {
    j = await op("poll", { job: a.job });
  } while (j.status === "running");
  const d = await op("download");
  if (mode === "repair") {
    assert.deepEqual(calls, ["codex", "test", "codex", "test", "antigravity"]);
    assert(j.summary?.applied, j.error);
    assert.equal(d.revision, j.outputs[3].report.revision);
    assert.notEqual(base, d.revision);
  } else {
    assert(!j.summary?.applied);
    if (mode === "stale") assert.equal(d.files[0].path, "other.mjs");
    else assert.deepEqual(d.files, initial);
    if (mode === "fail") assert.equal(calls.length, 4);
    if (["extra", "tamper", "mismatch"].includes(mode))
      assert.equal(calls.length, 1);
    if (["stop", "reject", "invalid", "stale"].includes(mode))
      assert.equal(calls.at(-1), "antigravity");
  }
}
for (const mode of [
  "repair",
  "fail",
  "skip",
  "empty",
  "tamper",
  "mismatch",
  "extra",
  "reject",
  "invalid",
  "stop",
  "stale",
  "forged",
])
  test("Staged team job · " + mode, (t) => scenario(t, mode));

for (const mode of [
  "cancel",
  "revision",
  "profile",
  "renamed",
  "model",
  "signedOut",
  "offline",
  "late",
  "lease",
  "approved",
])
  test("Team consent · " + mode, async (t) => {
    if (mode === "late") t.mock.timers.enable({ apis: ["setTimeout"] });
    const r = { controller: new AbortController() };
    const server = {
      teamBuildVersion: 1,
      revision: revision(files),
      files,
      profiles: members.map((m) => ({
        id: m.profileId,
        name: m.alias,
        enabled: true,
      })),
    };
    const fresh = structuredClone(server);
    const calls = [];
    const hub = {
      ping() {},
      async sync() {},
      connector: {
        rpc: async () => {
          if (mode === "offline") throw new TypeError("fetch failed");
          return fresh;
        },
      },
      log: {
        deleted: new Set(),
        rows: () => [],
        lease: () => ({ kind: "claim", id: mode === "lease" ? "other" : "ticket" }),
      },
    };
    const job = teamWork({
      hub,
      team: { members, lead: members[0], limit: 4 },
      r,
      server,
      project: "QA",
      task: "task",
      version: 0,
      ticket: "ticket",
      text: "sum",
      add() {},
      invoke: async (o) => {
        calls.push(o);
        return { text: JSON.stringify(plan) };
      },
    });
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(
      calls.map((c) => c.write),
      [false],
    );
    assert.deepEqual(r.approval.paths, plan.paths);
    if (mode === "revision") fresh.revision = "changed";
    if (mode === "profile") fresh.profiles[1].enabled = false;
    if (mode === "renamed") fresh.profiles[1].name = "Tên mới";
    if (mode === "model") fresh.profiles[1].model = "khác";
    if (mode === "signedOut") fresh.profiles[0].state = "error";
    if (mode === "cancel") r.controller.abort();
    else if (mode === "late") {
      // A click after five minutes finds nothing left to approve.
      t.mock.timers.tick(300000);
      assert.equal(r.confirm, undefined);
    } else r.confirm(true);
    if (mode === "approved") {
      await job;
      assert.deepEqual(
        calls[1].sequence.map((c) => [c.agent, c.write]),
        [
          ["codex", true],
          ["test", false],
          ["antigravity", false],
        ],
      );
    } else {
      await assert.rejects(job);
      assert.equal(calls.length, 1);
    }
    assert.equal(r.approval, undefined);
  });

const crowd = [
  { source: "codex", profileId: randomUUID(), alias: "Mây", tag: "Mây" },
  { source: "codex", profileId: randomUUID(), alias: "Bơ", tag: "Bơ" },
  { source: "antigravity", profileId: randomUUID(), alias: "Mochi", tag: "Mochi" },
];
const split = {
  work: [
    { member: "a1", task: "phép cộng", paths: ["sum.mjs"], model: "gpt-6-luna", effort: "low" },
    { member: "a1", task: "phép nhân", paths: ["mul.mjs"], model: "gpt-6.3-astra", effort: "high" },
    { member: "a2", task: "kiểm thử", paths: ["mul.test.mjs"], model: "sai" },
  ],
  reviews: [{ member: "a3", task: "xem lại", effort: "high" }],
};
test("A split plan carries models, keeps files apart and needs an outside reviewer", () => {
  const parse = (change = {}, team = {}) => teamPlan({ members: crowd, limit: 8, ...team }, files, JSON.stringify({ ...split, ...change }));
  const plan = parse();
  assert.deepEqual(plan.steps.map((s) => s.tuning), [
    { model: "gpt-6-luna", effort: "low" }, { model: "gpt-6.3-astra", effort: "high" }, undefined, undefined, { effort: "high" },
  ]);
  assert.deepEqual([plan.repair, plan.turns, plan.steps[1].seat], [true, 7, "Mây_2"]);
  assert.equal(parse({}, { auto: false }).steps[0].tuning, undefined);
  assert.equal(parse({}, { limit: 5 }).repair, false);
  for (const change of [
    { work: [...split.work, { member: "a2", task: "trùng", paths: ["sum.mjs"] }] },
    { work: [{ ...split.work[0], member: "a3" }] },
    { work: [{ ...split.work[0], paths: [] }] },
    { reviews: [] },
    { reviews: [{ member: "a1", task: "tự duyệt" }, ...split.reviews] },
  ]) assert.throws(() => parse(change));
  assert.throws(() => parse({}, { limit: 4 }), /nhiều lượt hơn/);
});

async function draftRoom(t, answer, change = (a) => a) {
  const dir = mkdtempSync(join(tmpdir(), "team-split-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const actor = randomUUID(), calls = [];
  let open = 0, peak = 0;
  const engine = new Engine(dir, randomBytes(32).toString("hex"), async (opts, j, prompt) => {
    if (opts.id === "test") {
      const { NODE_TEST_CONTEXT, ...env } = process.env;
      const r = spawnSync(process.execPath, ["--test", "--test-reporter=tap"], { cwd: opts.work, encoding: "utf8", env });
      calls.push({ id: "test" });
      return testReport(r.stdout, r.status);
    }
    const call = { id: opts.id, prompt, models: opts.models, work: prompt.includes("WRITE") };
    calls.push(call);
    peak = Math.max(peak, ++open);
    await new Promise((ok) => setTimeout(ok, 10));
    open--;
    return { text: JSON.stringify(await answer(call, calls, op)) };
  });
  engine.scope(actor).save("profiles", crowd.map((m) => ({ id: m.profileId, name: m.alias, agent: m.source, state: "ready", method: "browser" })));
  const op = (name, args) => engine.handle(actor, { op: name, project: "QA", ...args });
  const { revision: base } = await op("upload", { files, base: revision([]) });
  const plan = teamPlan({ members: crowd, limit: 12 }, files, JSON.stringify(split));
  const a = change({
    task: randomUUID(), job: randomUUID(), base, write: true, agent: "codex", profileId: crowd[0].profileId, prompt: "x",
    teamBuild: { paths: plan.paths, repair: true, turns: 11 },
    sequence: plan.steps.map((s) => ({ agent: s.source, profileId: s.profileId, write: !!s.write, name: s.alias, tag: s.seat, tuning: s.tuning,
      paths: s.write ? s.paths : undefined, prompt: s.source === "test" ? "test" : (s.write ? "WRITE " : "REVIEW ") + s.task })),
  });
  await op("start", a);
  let j;
  do {
    await new Promise((ok) => setTimeout(ok, 5));
    j = await op("poll", { job: a.job });
  } while (j.status === "running");
  return { j, calls, peak, files: (await op("download")).files, base, revision: (await op("info")).revision };
}
const parts = (prompt) => prompt.includes("WRITE phép cộng") ? { note: "cộng", edits: [{ path: "sum.mjs", before: "a-b", after: "a+b" }] }
  : prompt.includes("WRITE phép nhân") ? { note: "nhân", edits: [{ path: "mul.mjs", before: "", after: "export const mul=(a,b)=>a*b;" }] }
    : { note: "thử", edits: [{ path: "mul.test.mjs", before: "", after: "import {mul} from './mul.mjs'; import test from 'node:test'; import assert from 'node:assert/strict'; test('mul',()=>assert.equal(mul(2,3),6));" }] };

test("Three parts are written side by side, joined, tested and reviewed", async (t) => {
  const r = await draftRoom(t, (c) => c.work ? parts(c.prompt) : { ok: true, note: "ổn" });
  assert(r.j.summary?.applied, r.j.error);
  assert.equal(r.peak, 3);
  assert.deepEqual(r.j.summary.paths.toSorted(), ["mul.mjs", "mul.test.mjs", "sum.mjs"]);
  assert.deepEqual(r.calls.slice(0, 2).map((c) => c.models.codex.model), ["gpt-6-luna", "gpt-6.3-astra"]);
  assert.equal(r.j.crew.members.find((m) => m.tag === "Mây_2").state, "done");
});

test("A writer cannot touch a neighbour's file, and one failure saves nothing", async (t) => {
  const r = await draftRoom(t, (c) => c.prompt.includes("WRITE phép nhân") ? { note: "lấn", edits: [{ path: "sum.mjs", before: "a-b", after: "0" }] } : parts(c.prompt));
  assert.match(r.j.error, /ngoài phạm vi/);
  assert.equal(r.revision, r.base);
  await assert.rejects(draftRoom(t, () => ({}), (a) => (a.sequence[1].paths = ["sum.mjs"], a)), /Phân chia tệp/);
  await assert.rejects(draftRoom(t, () => ({}), (a) => (a.sequence.at(-1).profileId = crowd[0].profileId, a)));
});

test("A rejected draft is revised and reviewed again, never saved without agreement", async (t) => {
  let reviews = 0;
  const fix = (c) => c.prompt.includes("đề nghị sửa") ? { note: "đã thêm ghi chú", edits: [{ path: "mul.mjs", before: "a*b;", after: "a*b; // tích" }] } : parts(c.prompt);
  const r = await draftRoom(t, (c) => c.work ? fix(c) : { ok: ++reviews > 1, note: "thiếu ghi chú" });
  assert(r.j.summary?.applied, r.j.error || r.j.summary?.text);
  assert(r.calls.filter((c) => c.work).at(-1).prompt.includes("thiếu ghi chú"));
  assert.equal(r.calls.filter((c) => c.id === "test").length, 2);
  const never = await draftRoom(t, (c) => c.work ? (c.prompt.includes("đề nghị sửa") ? { note: "sửa", edits: [{ path: "mul.mjs", before: "export", after: "/* x */ export" }] } : parts(c.prompt)) : { ok: false, note: "chưa đạt" });
  assert.equal(never.j.summary.applied, false);
  assert.equal(never.revision, never.base);
});

test("A message during the review is answered before anything is saved", async (t) => {
  let told = false;
  const r = await draftRoom(t, async (c, calls, op) => {
    if (c.work) return c.prompt.includes("đề nghị sửa")
      ? (assert(c.prompt.includes("đổi tên thành nhan")), { note: "đổi", edits: [{ path: "mul.mjs", before: "a*b;", after: "a*b; export const nhan=mul;" }] }) : parts(c.prompt);
    if (!told) {
      told = true;
      const { jobs } = await op("info");
      assert.deepEqual(await op("say", { job: jobs[0].id, text: "đổi tên thành nhan" }), { to: "Mây" });
    }
    return { ok: true, note: "ổn" };
  });
  assert(r.j.summary?.applied, r.j.error || r.j.summary?.text);
  assert(r.files.find((f) => f.path === "mul.mjs").text.includes("nhan"));
  assert(r.calls.at(-1).prompt.includes("đổi tên thành nhan"));
});

test("The largest plan a lead may propose is one the engine accepts", async (t) => {
  const mul = "export const mul=(a,b)=>a*b;";
  const drafts = {
    "sum.mjs": ["a-b", "a+b"], "m2.mjs": ["", mul], "m3.mjs": ["", mul],
    "m2.test.mjs": ["", "import {mul} from './m2.mjs'; import test from 'node:test'; import assert from 'node:assert/strict'; test('mul',()=>assert.equal(mul(2,3),6));"],
  };
  const r = await draftRoom(t, (c) => {
    if (!c.work) return { ok: true, note: "ổn" };
    const path = c.prompt.match(/WRITE (\S+)/)[1], [before, after] = drafts[path];
    return { note: path, edits: [{ path, before, after }] };
  }, (a) => {
    const team = teamPlan({ members: crowd, limit: 12 }, files, JSON.stringify({
      work: Object.keys(drafts).map((p) => ({ member: "a1", task: p, paths: [p] })),
      reviews: [{ member: "a2", task: "xem" }, { member: "a3", task: "xem" }],
    }));
    assert.equal(team.steps.length, 7);
    return { ...a, teamBuild: { paths: team.paths, repair: team.repair, turns: team.turns }, sequence: team.steps.map((s) => ({
      agent: s.source, profileId: s.profileId, write: !!s.write, name: s.alias, tag: s.seat, paths: s.write ? s.paths : undefined,
      prompt: s.source === "test" ? "test" : (s.write ? "WRITE " : "REVIEW ") + s.task })) };
  });
  assert(r.j.summary?.applied, r.j.error || r.j.summary?.text);
  assert.equal(r.j.summary.paths.length, 4);
});

test("A friendly remark during the review does not throw away a good draft", async (t) => {
  let told = false;
  const r = await draftRoom(t, async (c, calls, op) => {
    if (c.work) return c.prompt.includes("đề nghị sửa") ? { note: "không cần sửa", edits: [] } : parts(c.prompt);
    if (!told) {
      told = true;
      await op("say", { job: (await op("info")).jobs[0].id, text: "cảm ơn, trông ổn đấy" });
    }
    return { ok: true, note: "ổn" };
  });
  assert(r.j.summary?.applied, r.j.error || r.j.summary?.text);
  assert(r.calls.at(-1).prompt.includes("trông ổn đấy"));
});

test("A message sent while the draft is being written pays for its own round", async (t) => {
  let told = false;
  const tight = (a) => (a.teamBuild.turns = 4, a);
  const r = await draftRoom(t, async (c, calls, op) => {
    if (c.work && !told) {
      told = true;
      await op("say", { job: (await op("info")).jobs[0].id, text: "thêm hàm nhan" });
    }
    if (c.work) return c.prompt.includes("đề nghị sửa") ? { note: "thêm", edits: [{ path: "mul.mjs", before: "a*b;", after: "a*b; export const nhan=mul;" }] } : parts(c.prompt);
    return { ok: c.prompt.includes("nhan=mul"), note: "xem hàm nhan" };
  }, tight);
  assert(r.j.summary?.applied, r.j.error || r.j.summary?.text);
  told = false;
  const failed = await draftRoom(t, async (c, calls, op) => {
    if (c.work && !told) {
      told = true;
      await op("say", { job: (await op("info")).jobs[0].id, text: "thêm hàm nhan" });
    }
    const p = parts(c.prompt);
    if (c.prompt.includes("WRITE phép nhân")) p.edits[0].after = "export const mul=()=>0;";
    return p;
  }, tight);
  assert.equal(failed.j.summary?.applied, false);
  assert.match(failed.j.summary.text, /Chưa xử lý lời nhắn: thêm hàm nhan/);
});
