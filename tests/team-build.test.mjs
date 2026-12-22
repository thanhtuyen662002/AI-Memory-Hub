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
