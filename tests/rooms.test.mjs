import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { TOTP } from "otpauth";
import { createPortal, digest } from "../enterprise/service.mjs";
import { rooms } from "../enterprise/rooms.mjs";
import { Log } from "../agent/log.mjs";
import { hasActiveRun } from "../ops/web/check-idle.mjs";
import { preferences, modelArgs, reportedModel } from "../agent/models.mjs";

test("Only provider-specific model options can reach the runtime", () => {
  const config = preferences({
    codex: { model:"gpt-6.3-astra", effort:"low", speed:"fast" },
    antigravity: { model:"gemini-4-neon", effort:"low" },
    claudecode: { model:"sonnet", effort:"high" },
  });
  assert.deepEqual(modelArgs("codex",config),["--model","gpt-6.3-astra","-c",'model_reasoning_effort="low"',"-c",'service_tier="fast"']);
  assert.deepEqual(modelArgs("antigravity",config),["--model","gemini-4-neon-low"]);
  assert.deepEqual(modelArgs("claudecode",config),["--model","sonnet","--effort","high"]);
  assert.deepEqual(modelArgs("test",config),[]);
  assert.equal(reportedModel("claudecode",{message:{model:"sonnet"}}),"sonnet");
  assert.equal(reportedModel("codex",{model:"untrusted value"}),undefined);
  for (const invalid of [
    {codex:{model:"--help"}},{codex:{speed:"sudo"}},{test:{}},
    {gemini:{effort:"high"}},{antigravity:{speed:"fast"}},{codex:{args:[]}},
    {claudecode:{model:"haiku",effort:"high"}},
  ]) assert.throws(()=>preferences(invalid));
});

test("Web Hub runs an ordered agent workflow, isolates users, syncs Windows and revokes sessions", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "rooms-"));
  const token = () => randomBytes(32).toString("hex");
  const jobs = [];
  let service, updating = false;
  const portal = createPortal(
    dir,
    randomBytes(32),
    (d, k, db) =>
      (service = rooms(d, k, db, async (actor, a) => {
        if (a.op === "info")
          return Response.json({
            revision: "1",
            files: [],
            routes: { codex: {}, antigravity: {} },
          });
        if (a.op === "start") {
          jobs.push({ actor, ...a });
          return Response.json({ id: a.job });
        }
        if (a.op === "poll") {
          const j = jobs.find((j) => j.job === a.job && j.actor === actor);
          return Response.json({
            task: j.task,
            steps: [],
            status: "done",
            outputs: j.sequence.map(({ agent }) => ({
              agent,
              used: "fixture",
              text: "Reply " + agent,
            })),
          });
        }
        throw Error("Unexpected call " + a.op);
      }, undefined, () => updating)),
  );
  const email = "one@example.test",
    ticket = token();
  portal.bootstrap(email, digest(ticket));
  t.after(async () => {
    await delay(400);
    portal.close();
    rmSync(dir, { force: true, recursive: true, maxRetries: 5 });
  });
  async function activate(email, ticket) {
    const ctx = {
      ip: "127.0.0.1",
      setCookie(value) {
        this.cookie = value;
      },
    };
    const act = (op, args) => portal.act({ op, ...args }, ctx);
    ctx.sid = (
      await act("activate", {
        ticket,
        email,
        proof: token(),
        wrapped: randomBytes(100).toString("base64"),
        pub: randomBytes(65).toString("base64"),
      })
    ).sid;
    return {
      act,
      hub: (data) => act("hub", { data: { project: "Sample", ...data } }),
    };
  }
  const { act, hub } = await activate(email, ticket);
  const r = service.room(email);
  const run = {
    op: "run",
    text: "@Codex đọc bản mẫu @Antigravity phản biện",
    tagged: true,
    flow: [],
    modes: [],
    write: false,
    approved: false,
    target: "cloud",
  };
  for (const data of [
    { op: "bind" },
    { op: "settings" },
    { op: "hybrid", action: "configure", target: "local" },
    { op: "hybrid", action: "start" },
    { op: "hybrid", action: "codexBrowser" },
    { op: "hybrid", action: "codexToken" },
    { op: "codexToken", consent:true, action:"commit" },
    { op: "codexToken", consent:false },
    { op: "codexBrowser", action: "commit" },
    { op: "hybrid", action: "upgrade" },
    {
      op: "hybrid",
      action: "upload",
      files: [{ path: ".env", text: "demo" }],
      confirm: true,
      remove: [],
    },
    { ...run, write: true },
    { ...run, text: "@Test" },
  ])
    await assert.rejects(hub(data), { status: 400 });
  const { task } = await hub(run);
  for (let i = 0; i < 100 && r.hub.runs.size; i++) await delay(80);
  const rows = r.hub.log.rows(task);
  assert.deepEqual(
    rows.filter((x) => x.type === "answer").map((x) => x.source),
    ["codex", "antigravity"],
    rows.find((x) => x.type === "finish")?.text,
  );
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].actor, r.id);
  assert.deepEqual(
    jobs[0].sequence.map((x) => x.write),
    [false, false],
  );
  const { secret } = await act("setup");
  await act("confirm", { code: new TOTP({ secret }).generate() });
  const second = "two@example.test";
  const member = await activate(
    second,
    (await act("invite", { email: second, team: "Finora" })).ticket,
  );
  assert.notEqual(service.room(second).id, r.id);
  await assert.rejects(member.hub({ op: "hybrid", action: "upgrade" }));
  await assert.rejects(member.hub({ op: "rename", task, text: "other" }));
  const { id } = await hub({ op: "note", text: "A private note" });
  assert.equal(service.room(second).hub.log.all.length, 0);
  await hub({ op: "hybrid", action: "teamSend", ref: id, email: second });
  const { items } = await member.hub({ op: "hybrid", action: "teamList" });
  assert.equal(items[0].text, "A private note");
  const pair = async () => {
    const { code } = await member.hub({ op: "pairWindows", challenge: digest("1".repeat(64)) });
    const enroll = () =>
      portal.device({ op: "enroll", code, verifier: "1".repeat(64) }, { ip: "127.0.0.1" });
    const s = await enroll();
    await assert.rejects(enroll(), { status: 403 });
    await assert.rejects(
      portal.act(
        { op: "hub", data: { op: "view" } },
        { cookie: s.access, sid: s.sid },
      ),
      { status: 401 },
    );
    return s;
  };
  const s = await pair();
  const local = join(dir, "windows");
  mkdirSync(local);
  const log = new Log(local, () => {}, Buffer.from(s.vault, "hex"));
  try {
    const sync = () =>
      log.sync((data) => portal.device({ op: "sync", data }, s));
    const task = randomUUID();
    log.add(task, {
      project: "Sample",
      type: "note",
      text: "From Windows",
      status: "accepted",
    });
    await sync();
    assert.equal(
      service.room(second).hub.log.rows(task)[0].text,
      "From Windows",
    );
    const note = await member.hub({ op: "note", text: "From browser" });
    await member.hub({ op: "sync" });
    await sync();
    await sync();
    assert.equal(log.rows(note.task).length, 1);
    assert.equal(log.rows(note.task)[0].text, "From browser");
    assert.equal(
      log.all.some((x) => x.text === "A private note"),
      false,
    );
    await assert.rejects(
      portal.device({ op: "hybrid", data: { op: "upload", files: [] } }, s),
    );
    await assert.rejects(
      portal.device({ op: "hybrid", data: { op: "codexBrowser", action:"begin" } }, s),
    );
    await assert.rejects(
      portal.device({ op: "hybrid", data: { op: "codexToken", action:"commit" } }, s),
    );
    await member.act("revoke", { id: s.sid });
    await assert.rejects(sync(), { status: 401 });
    const other = await pair();
    await act("block", { email: second });
    await assert.rejects(portal.device({ op: "status" }, other), {
      status: 401,
    });
    await assert.rejects(member.hub({ op: "view" }), { status: 401 });
  } finally {
    log.db.close();
  }
  const direct = {
    ...run,
    text: "@Antigravity bạn nhận được tin nhắn không?",
  };
  const root = join(dir, "rooms");
  const models = { antigravity: { model:"gemini-4-neon", effort:"low" } };
  const saved = await hub({op:"models",previous:{},models});
  assert.deepEqual((await hub({op:"view"})).models,saved.models);
  await assert.rejects(hub({op:"models",previous:{},models:{}}));
  await assert.rejects(hub({...direct,models:{}}));
  await hub({ op: "sync" });
  assert.equal(hasActiveRun(root), false);
  updating = true;
  await assert.rejects(hub(direct), /đang cập nhật/);
  updating = false;
  const short = await hub(direct);
  for (let i = 0; i < 50 && jobs.length < 2; i++) await delay(5);
  assert.equal(hasActiveRun(root), true);
  const drain = service.drain();
  await assert.rejects(hub(direct), /đang cập nhật/);
  await drain;
  assert.equal(hasActiveRun(root), false);
  assert.equal(jobs.length, 2);
  assert.equal(jobs[1].models.antigravity.effort, "low");
  assert.deepEqual(jobs[1].sequence.map(x => x.agent), ["antigravity"]);
  const reply = r.hub.log.rows(short.task);
  assert.equal(reply.filter(x => x.type === "answer").length, 1);
  assert.equal(reply.some(x => x.type === "plan"), false);
  assert.equal(reply.at(-1).kind, "release");
});
