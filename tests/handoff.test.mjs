import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
} from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { Hub } from "../agent/hub.mjs";
import { Connector } from "../agent/hybrid.mjs";
import { seal } from "../agent/log.mjs";
import { Accounts } from "../server/accounts.mjs";
import { Bridge } from "../server/bridge.mjs";
import { Ledger } from "../server/ledger.mjs";
import { Engine } from "../server/engine.mjs";

const project = "Dự án mẫu";
const run = {
  op: "run",
  project,
  flow: ["test"],
  text: "Kiểm tra mẫu",
  approved: true,
  base: 0,
};
async function until(check) {
  for (let i = 0; i < 300; i++) {
    if (check()) return;
    await delay(20);
  }
  assert.fail("Timeout: " + check);
}
async function pair(t) {
  const dir = mkdtempSync(join(tmpdir(), "hub-handoff-"));
  const key = randomBytes(32).toString("hex"),
    actor = randomUUID();
  const accounts = new Accounts(dir),
    bridge = new Bridge(accounts, key);
  const engine = new Engine(dir, key),
    ledger = new Ledger(dir);
  const call = async (path, body) => {
    const a = JSON.parse(body);
    if (path === "/api/sync") return Response.json(ledger.sync(a));
    assert.equal(path, "/api/hybrid");
    if (["info", "download", "upload"].includes(a.op))
      return Response.json(await engine.handle(actor, a));
    return Response.json(bridge.peers(actor, a));
  };
  const devices = [];
  t.after(async () => {
    for (const h of devices) {
      clearInterval(h.poll);
      clearInterval(h.heartbeat);
      for (const r of h.runs.values()) r.controller.abort();
      await until(() => !h.runs.size && !h.log.saving && !h.log.syncing);
      clearTimeout(h.timer);
      h.log.db.close();
    }
    ledger.db.close();
    accounts.db.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  });
  for (const name of ["PC", "Laptop"]) {
    const base = join(dir, name),
      folder = join(dir, "repo-" + name);
    mkdirSync(base);
    mkdirSync(folder);
    writeFileSync(join(base, "vault.key"), key);
    writeFileSync(join(folder, "package.json"), "{}");
    writeFileSync(
      join(folder, "smoke.test.mjs"),
      'import test from "node:test"; test("sample ' + name + '",()=>{});',
    );
    const hub = new Hub(base, call);
    devices.push(hub);
    await hub.sync();
    await hub.dispatch({ op: "bind", project, folder });
    await hub.connector.act(project, {
      action: "configure",
      name,
      allow: true,
      folder,
    });
    await until(() => !hub.connector.busy);
  }
  const [a, b] = devices;
  for (const [src, dst] of [
    [a, b],
    [b, a],
  ])
    await src.connector.act(project, {
      action: "configure",
      target: dst.log.device,
    });
  const queue = bridge.users.get(actor).requests;
  return { a, b, queue, call, actor, engine, key, dir, bridge };
}

test(
  "two Windows profiles run real Node Test in both directions only after approval at each end",
  { skip: process.platform !== "win32" },
  async (t) => {
    const { a, b, queue } = await pair(t);
    for (const [src, dst] of [
      [a, b],
      [b, a],
    ]) {
      execFileSync("git", ["init", "-q", dst.connector.binding(project)], {
        windowsHide: true,
      });
      await assert.rejects(
        src.dispatch({ ...run, approved: false }),
        /Xác nhận/,
      );
      const sent = src.dispatch({ ...run });
      await until(() => [...queue.values()].some((x) => !x.result));
      await dst.connector.pulse();
      const { task } = await sent;
      assert(
        src.log
          .rows(task)
          .some((x) => x.type === "user" && x.from === src.log.device),
      );
      await until(() => dst.runs.get(task)?.approval);
      const approval = dst.runs.get(task).approval;
      assert(approval.test && !approval.write);
      assert.equal(approval.folder, dst.connector.binding(project));
      assert(!dst.log.rows(task).some((x) => x.type === "start"));
      const grant = {
        op: "grant",
        project,
        task,
        id: approval.id,
        confirmed: true,
      };
      await assert.rejects(src.dispatch(grant));
      await assert.rejects(dst.dispatch({ ...grant, id: randomUUID() }));
      await dst.dispatch(grant);
      await until(() => !dst.runs.size);
      await dst.connector.syncHandoff();
      await src.connector.syncHandoff();
      const tests = src.log.rows(task).filter((x) => x.type === "test");
      assert.equal(
        tests.length,
        1,
        JSON.stringify(src.log.rows(task).map((e) => e.text)),
      );
      assert(tests[0].ok, tests[0].text);
      assert(tests[0].text.includes("sample " + dst.connector.cfg.name));
      assert.equal(src.log.pending + dst.log.pending, 0);
    }
  },
);

test("lost publish, lost poll and redelivery after receiver restart never dispatch a second time", async (t) => {
  const { a, b, queue, call } = await pair(t);
  let count = 0,
    fail = true,
    first = true;
  const task = randomUUID();
  b.dispatch = async (v, cli, peer) => {
    count++;
    b.log.add(
      task,
      { type: "user", text: v.text, project, from: peer.from },
      { id: peer.request },
    );
    return { task };
  };
  const sync = b.sync.bind(b);
  b.sync = async () => {
    if (first) {
      first = false;
      throw Error("offline");
    }
    if (count && fail) throw Error("offline");
    await sync();
  };
  let lost = true;
  a.call = async (path, body) => {
    const reply = await call(path, body);
    if (JSON.parse(body).op === "reply" && lost) {
      lost = false;
      throw Error("offline");
    }
    return reply;
  };
  const reply = a.dispatch({ ...run });
  await until(() => queue.size);
  await assert.rejects(b.connector.pulse(), /offline/);
  const request = [...queue.values()][0];
  assert.equal(count, 0);
  assert(!request.result);
  await assert.rejects(b.connector.pulse(), /offline/);
  assert.equal(count, 1);
  assert(!request.result);
  await assert.rejects(b.connector.pulse(), /offline/);
  assert(!request.result);
  fail = false;
  b.connector = new Connector(b);
  await b.connector.pulse();
  assert.equal((await reply).task, task);
  assert.equal(count, 1);
  assert.equal(a.log.events.get(request.id).task, task);
});

test(
  "revocation stops pending write approval, survives offline and prevents stale folder grants",
  { skip: process.platform !== "win32" },
  async (t) => {
    const { a, b, queue, dir } = await pair(t);
    const folder = b.connector.binding(project);
    execFileSync("git", ["init", "-q", folder], { windowsHide: true });
    const sent = a.dispatch({ ...run, flow: ["codex"], write: true });
    await until(() => queue.size);
    await b.connector.pulse();
    const { task } = await sent;
    await until(() => b.runs.get(task)?.approval);
    const approval = b.runs.get(task).approval;
    assert(approval.write);
    b.call = async () => {
      throw Error("offline");
    };
    assert((await b.connector.act(project, { action: "state" })).offline);
    await b.connector.act(project, { action: "configure", allow: false });
    await until(() => !b.runs.size);
    assert(!b.log.rows(task).some((x) => x.type === "start"));
    await assert.rejects(
      b.dispatch({
        op: "grant",
        task,
        project,
        id: approval.id,
        confirmed: true,
      }),
    );
    const other = join(dir, "other");
    mkdirSync(other);
    await b.dispatch({ op: "bind", project, folder: other });
    await assert.rejects(
      b.connector.act(project, { action: "configure", allow: true, folder }),
    );
    assert(!new Connector(b).describe(project).allow);
  },
);

test("withdrawal during sync prevents dispatch, completed replies do not consume pending slots", async (t) => {
  const { a, b, bridge, actor, queue } = await pair(t);
  const enqueue = () => {
    const id = randomUUID();
    const to = b.log.device,
      device = a.log.device;
    const body = seal(
      a.log.key,
      { id, kind: "transfer", task: device, device: to },
      { ...run, to, at: Date.now() },
    );
    bridge.peers(actor, {
      op: "enqueue",
      device,
      to,
      id,
      projectId: a.connector.describe(project).id,
      body,
    });
    return id;
  };
  for (let i = 0; i < 14; i++) {
    const id = enqueue();
    bridge.peers(actor, {
      op: "respond",
      device: b.log.device,
      id,
      body: "ok",
    });
  }
  const id = enqueue();
  b.sync = async () =>
    bridge.peers(actor, { op: "withdraw", device: a.log.device, id });
  await b.connector.pulse();
  assert(!queue.has(id));
  assert(!b.connector.done.has(id));
  assert.equal(b.runs.size, 0);
});

test("a message for another machine keeps its id, goes once and can be taken back before it starts", async (t) => {
  const { a, b, queue, call } = await pair(t), seen = [];
  b.dispatch = async (v, _cli, peer) => {
    seen.push(v);
    const task = v.task || randomUUID();
    b.log.add(task, { type: "user", text: v.text, project, from: peer.from }, { id: peer.request });
    return { task };
  };
  const ask = (more) => ({ op: "run", project, task: randomUUID(), id: randomUUID(), new: true, text: "Xem giúp mình", members: [], ...more });
  const first = ask(), sent = [a.dispatch(first), a.dispatch(first)];
  await until(() => queue.size);
  await b.connector.pulse();
  const [{ task, id, remote }, again] = await Promise.all(sent);
  assert.deepEqual([id, remote, again.task, (await a.dispatch(first)).task], [first.id, true, task, task]);
  // Without a name the machine uses its default, and it only reads.
  assert.deepEqual(seen.map((v) => [v.flow, v.modes, v.write, v.approved]), [[["codex"], ["do"], false, false]]);

  for (const next of [ask(), ask({ task, new: undefined, members: ["antigravity", "codex"] })]) {
    const pending = assert.rejects(a.dispatch(next), /Đã rút lại/);
    await until(() => queue.has(next.id));
    await assert.rejects(a.dispatch({ ...next, id: randomUUID() }), /Tin trước còn đang được gửi/);
    await a.dispatch({ op: "stop", project, task: next.task });
    await pending;
    await b.connector.pulse();
  }
  assert.equal(seen.length, 1);

  // The first try was given up without a word from here, so it is still there.
  const late = ask({ text: "Lần nữa" });
  a.call = async (path, body) => {
    const reply = await call(path, body);
    if (JSON.parse(body).op !== "enqueue") return reply;
    a.call = call;
    throw new TypeError("offline");
  };
  await assert.rejects(a.dispatch(late), /không bị làm hai lần/);
  const second = a.dispatch(late);
  await delay(300);
  await b.connector.pulse();
  assert.equal((await second).remote, true);
  assert.deepEqual(seen.map((v) => v.text), ["Xem giúp mình", "Lần nữa"]);
});

test("auto push is restricted to selected files and stale downloads cannot write after unbind", async (t) => {
  const { a, call } = await pair(t);
  const c = a.connector,
    root = c.binding(project);
  const path = "package.json",
    file = join(root, path);
  const { ticket } = await c.compare(project);
  await c.transfer(project, {
    ticket,
    action: "pushFiles",
    confirm: true,
    paths: [path],
    auto: true,
  });
  writeFileSync(file, '{"version":"1"}');
  await c.prepare(project);
  assert.deepEqual((await c.rpc("download", { project })).files, [
    { path, text: '{"version":"1"}' },
  ]);
  const base = (await c.rpc("info", { project })).revision;
  await c.rpc("upload", { project, base, files: [{ path, text: "{}" }] });
  await assert.rejects(c.prepare(project, true), /So sánh/);
  // A question reads what the VPS has and overwrites nothing.
  await c.prepare(project);
  assert.deepEqual((await c.rpc("download", { project })).files, [{ path, text: "{}" }]);
  const view = await c.compare(project);
  a.call = async (path, body) => {
    const r = await call(path, body);
    if (JSON.parse(body).op === "download")
      await a.dispatch({ op: "bind", project, folder: "" });
    return r;
  };
  await assert.rejects(
    c.transfer(project, {
      ticket: view.ticket,
      action: "pullFiles",
      paths: [path],
      confirm: true,
    }),
    /so sánh lại/,
  );
  assert.equal(readFileSync(file, "utf8"), '{"version":"1"}');
  assert(!c.describe(project).allow && !c.describe(project).auto.length);
});

test("lost VPS start reply never resends, a restarted connector discovers the result from history", async (t) => {
  const { a, engine, actor, dir, key } = await pair(t);
  let starts = 0,
    remote = engine;
  a.call = async (_, body) => {
    const request = JSON.parse(body);
    if (request.op === "devices") return Response.json({ devices: [] });
    const result = await remote.handle(actor, request);
    if (request.op === "start") {
      starts++;
      throw new TypeError("offline");
    }
    return Response.json(result);
  };
  engine.step = async () => ({ text: "Đã chạy trên bản mẫu", used: "fixture" });
  const { revision: base } = await a.connector.prepare(project), job = randomUUID();
  const follow = { signal: new AbortController().signal, onState() {}, onStage() {} };
  const order = { agent: "test", prompt: "sample", task: randomUUID(), write: false, base };
  const result = await a.connector.run(project, job, order, follow);
  assert.equal(starts, 1);
  assert.equal(result.outputs[0].text, "Đã chạy trên bản mẫu");
  remote = new Engine(dir, key);
  const restored = new Connector(a);
  const { jobs } = await restored.act(project, { action: "state" });
  assert.deepEqual(jobs.map((j) => j.id), [job]);
  const state = await restored.act(project, { action: "poll", job });
  assert.equal(state.outputs[0].text, result.outputs[0].text);
  // Without an order it only asks for the result.
  assert.deepEqual((await restored.run(project, job, undefined, follow)).outputs, result.outputs);
  assert.equal(starts, 1);
});

test("a disconnected sender can recover the VPS sequence after engine restart, scoped to owner and project", async (t) => {
  const { engine, actor, dir, key } = await pair(t);
  let calls = 0;
  engine.step = async () => ({
    text: "Kết quả mẫu " + ++calls,
    used: "fixture",
  });
  const job = randomUUID(),
    task = randomUUID();
  const base = (await engine.handle(actor, { op: "info", project })).revision;
  const step = { agent: "test", write: false, prompt: "sample" };
  const start = {
    op: "start",
    ...step,
    sequence: [step, step],
    task,
    job,
    base,
    project,
  };
  await engine.handle(actor, start);
  await engine.handle(actor, start);
  await until(() => engine.jobs.get(actor + job).status === "done");
  const next = new Engine(dir, key),
    poll = { op: "poll", project, job };
  await next.handle(actor, start);
  assert.equal(calls, 2);
  assert.equal(
    (await next.handle(actor, poll)).outputs[1].text,
    "Kết quả mẫu 2",
  );
  await assert.rejects(next.handle(randomUUID(), poll));
  await assert.rejects(next.handle(actor, { ...poll, project: "Khác" }));
});
