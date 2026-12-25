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
import { sampleNode } from "./sample-node.mjs";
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
// It waits for programs of their own, which are slow on a busy computer.
async function until(check) {
  for (let i = 0; i < 1500; i++) {
    if (await check()) return;
    await delay(20);
  }
  assert.fail("Timeout: " + check);
}
// Does something right before the next call of this kind, once.
function once(owner, name, job, op) {
  const real = owner[name];
  owner[name] = async (...x) => {
    if (op && JSON.parse(x[1]).op !== op) return real.apply(owner, x);
    owner[name] = real;
    await job();
    return real.apply(owner, x);
  };
}
// The next answer of the other machine arrives here when somebody presses.
function unread(hub) {
  const { promise, resolve } = Promise.withResolvers();
  once(hub, "call", () => promise, "reply");
  once(hub.connector, "withdraw", resolve);
}
// A machine that stores what it is asked and runs nothing.
function quiet(hub) {
  const seen = [], { dispatch } = hub;
  hub.dispatch = async (v, cli, peer) => {
    if (v.op !== "run" || !v.text) return dispatch.call(hub, v, cli, peer);
    seen.push(v);
    const task = v.task || randomUUID();
    hub.log.add(task, { type: "user", text: v.text, project, from: peer.from }, { id: peer.request });
    return { task };
  };
  return seen;
}
// A message to the other machine, how it ends, and the press that takes it back.
function letter(hub, more) {
  const m = { ...run, id: randomUUID(), task: randomUUID(), new: true, ...more };
  return {
    ...m,
    end: hub.dispatch(m).then(() => "began", (e) => e.kind || e.message),
    back: () => hub.dispatch({ op: "stop", project, task: m.task }).then((v) => v?.withdrawn === true),
  };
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
    hub.program = sampleNode(folder,"smoke.test.mjs",
      'import test from "node:test"; test("sample ' + name + '",()=>{});');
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
      // A real machine says every few seconds that it is on. On a busy computer
      // the first round can take longer than that is believed.
      await dst.connector.pulse(true);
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
  const { a, b, queue, call } = await pair(t), seen = quiet(b);
  const ask = (more) => ({ op: "run", project, task: randomUUID(), id: randomUUID(), new: true, text: "Xem giúp mình", members: [], ...more });
  const first = ask(), sent = [a.dispatch(first), a.dispatch(first)];
  await until(() => queue.size);
  await b.connector.pulse();
  const [{ task, id }, again] = await Promise.all(sent);
  assert.deepEqual([id, again.task, (await a.dispatch(first)).task], [first.id, task, task]);
  // Without a name the machine uses its default, and it only reads.
  assert.deepEqual(seen.map((v) => [v.flow, v.modes, v.auto, v.write, v.approved]), [[["codex"], ["do"], true, false, false]]);

  for (const next of [ask(), ask({ task, new: undefined, members: ["antigravity", "codex"] })]) {
    const pending = assert.rejects(a.dispatch(next), { kind: "withdrawn", message: /Đã rút lại/ });
    await until(() => queue.has(next.id));
    await assert.rejects(a.dispatch({ ...next, id: randomUUID() }), /Tin trước còn đang được gửi/);
    assert.deepEqual(await a.dispatch({ op: "stop", project, task: next.task }), { withdrawn: true });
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
  assert.equal((await second).id, late.id);
  assert.deepEqual(seen.map((v) => v.text), ["Xem giúp mình", "Lần nữa"]);
});

test("a machine asks the program it has when nobody was named, and only the named one otherwise", async (t) => {
  const { a, b, queue } = await pair(t), did = [];
  b.installed = (id) => id === "claudecode";
  b.program = async ({ id }) => (did.push(id), { text: "Xong." });
  for (const members of [[], ["codex"]]) {
    const sent = a.dispatch({ op: "run", project, task: randomUUID(), id: randomUUID(), new: true, text: "Xem giúp mình", members });
    await until(() => [...queue.values()].some((x) => !x.result));
    await b.connector.pulse();
    await sent;
    await until(() => !b.runs.size);
  }
  assert.deepEqual(did, ["claudecode", "codex"]);
});

test("a message that was taken back never runs, and one that began is never called taken back", async (t) => {
  const { a, b, queue } = await pair(t), there = b.connector;
  quiet(b);
  const listed = (m) => queue.get(m.id)?.body, begun = (m) => b.log.events.has(m.id);
  // An empty message took its place. The machine has to say what it knows.
  const emptied = (m, first) => until(() => listed(m) && listed(m) !== first);
  const moments = [
    ["the machine did not ask yet", "withdrawn", (m, press) => press()],
    ["it asked, and catches up before it begins", "withdrawn", async (m, press) => {
      const first = listed(m);
      let pressed;
      once(there, "syncHandoff", () => {
        pressed = press();
        return emptied(m, first);
      });
      await there.pulse();
      assert(!begun(m));
      await there.pulse();
      return pressed;
    }],
    ["it asks right after the message is off the list", "withdrawn", async (m, press) => {
      const first = listed(m);
      once(a, "call", () => there.pulse(), "devices");
      const pressed = press();
      await emptied(m, first);
      await there.pulse();
      return pressed;
    }],
    ["it has begun and is about to answer", "began", async (m, press) => {
      const first = listed(m);
      let pressed;
      once(b, "call", () => {
        pressed = press();
        return emptied(m, first);
      }, "respond");
      await there.pulse();
      return pressed;
    }],
    ["it answers after the last look and before the message is off the list", "began", async (m, press) => {
      const first = listed(m);
      once(a, "call", () => there.pulse(), "withdraw");
      const pressed = press();
      await emptied(m, first);
      await there.pulse();
      return pressed;
    }],
    ["it answers when the message is off the list", "began", async (m, press) => {
      const off = Promise.withResolvers(), heard = Promise.withResolvers();
      let pressed;
      once(a, "call", () => {
        off.resolve();
        return heard.promise;
      }, "devices");
      once(b, "call", () => {
        pressed = press();
        return off.promise;
      }, "respond");
      await assert.rejects(there.pulse(), /hết hạn/);
      heard.resolve();
      await until(() => listed(m));
      await there.pulse();
      return pressed;
    }],
    ["it has answered, and nobody read that yet", "began", async (m, press) => {
      unread(a);
      await there.pulse();
      return press();
    }],
  ];
  for (const [when, end, act] of moments) {
    const m = letter(a);
    await until(() => listed(m));
    const presses = await act(m, () => Promise.all([m.back(), m.back()]));
    assert.deepEqual([await m.end, ...presses], [end, ...Array(2).fill(end === "withdrawn")], when);
    // Nothing of it comes later.
    await there.pulse();
    assert.equal(begun(m), end === "began", when);
  }
  // Pressed before it is on the list, it never gets there.
  let early;
  once(a.connector, "syncHandoff", async () => {
    await delay(1);
    early = m.back();
  });
  once(a, "call", () => assert.fail("the message was sent"), "enqueue");
  const m = letter(a);
  assert.deepEqual([await m.end, await early], ["withdrawn", true]);
});

test("without a network nothing is called taken back, and a later try asks the machine", async (t) => {
  const { a, b, queue, call } = await pair(t), there = b.connector, { now } = Date;
  quiet(b);
  let skip = 0, tries = 0;
  t.mock.method(Date, "now", () => now() + skip);
  const cut = async () => {
    tries++;
    throw new TypeError("offline");
  };
  // The line is back in time.
  const first = letter(a);
  await until(() => queue.has(first.id));
  a.call = cut;
  const back = first.back();
  await until(() => tries > 2);
  a.call = call;
  assert.deepEqual([await first.end, await back], ["withdrawn", true]);
  await there.pulse();
  assert(!b.log.events.has(first.id));

  // It is not. The message is still on the list, and nobody says otherwise.
  const second = letter(a);
  await until(() => queue.has(second.id));
  a.call = cut;
  tries = 0;
  const late = second.back();
  await until(() => tries);
  skip += 16000;
  assert.match(await second.end, /Máy kia chưa trả lời/);
  assert.equal(await late, false);
  a.call = call;
  await there.pulse();
  assert(b.log.events.has(second.id));

  // The machine began and lost its own line before it could say so.
  const third = letter(a);
  await until(() => queue.has(third.id));
  once(b, "dispatch", () => void (b.sync = cut));
  await assert.rejects(there.pulse(), /offline/);
  assert(b.log.events.has(third.id));
  skip += 30000;
  await assert.rejects(there.pulse(), /offline/);
  assert.match(await third.end, /Máy kia chưa trả lời/);
  assert(!queue.has(third.id));
  const again = letter(a, { id: third.id, task: third.task });
  await until(() => queue.has(third.id));
  const { body } = queue.get(third.id), last = again.back();
  await until(() => queue.has(third.id) && queue.get(third.id).body !== body);
  delete b.sync;
  await there.pulse();
  assert.deepEqual([await again.end, await last], ["began", false]);
});

test("the service restarts and forgets a message that began, so the machine is asked", async (t) => {
  const { a, b, bridge, actor } = await pair(t), there = b.connector;
  quiet(b);
  const user = () => bridge.users.get(actor);
  // It writes down once a minute when a machine asked. This time is one of those.
  user().devices.get(b.log.device).kept = 0;
  await there.pulse();
  const m = letter(a);
  await until(() => user().requests.has(m.id));
  once(b, "call", () => bridge.users.delete(actor), "respond");
  await assert.rejects(there.pulse(), /hết hạn/);
  assert(b.log.events.has(m.id));
  let looked;
  once(a, "call", () => (looked = true), "devices");
  const back = m.back();
  await until(() => looked);
  // Only now the machine asks again.
  await until(() => user().requests.size || there.pulse());
  await there.pulse();
  assert.deepEqual([await m.end, await back], ["began", false]);
});

test("taken back too late, a new conversation is stopped on the other machine", async (t) => {
  const { a, b, queue } = await pair(t);
  execFileSync("git", ["init", "-q", b.connector.binding(project)], { windowsHide: true });
  const m = letter(a);
  await until(() => queue.has(m.id));
  unread(a);
  await b.connector.pulse();
  const { task } = b.log.events.get(m.id);
  assert.notEqual(task, m.task);
  await until(() => b.runs.get(task)?.approval);
  const back = m.back();
  // The other machine hears of it when it syncs.
  await until(async () => {
    await b.sync();
    return !b.runs.size;
  });
  assert.deepEqual([await m.end, await back], ["began", false]);
  assert.equal(a.log.lease(task), null);
  assert.equal(a.log.rows(task).filter((e) => e.type === "finish").length, 1);
});

test("a message the other machine refused can be sent again", async (t) => {
  const { a, b, queue } = await pair(t), m = letter(a);
  quiet(b);
  await until(() => queue.has(m.id));
  once(b, "dispatch", () => {
    throw Error("Đang có 2 lượt chạy trên máy này.");
  });
  await b.connector.pulse();
  assert.equal(await m.end, "Đang có 2 lượt chạy trên máy này.");
  const again = letter(a, { id: m.id, task: m.task });
  await until(() => queue.size);
  await b.connector.pulse();
  assert.equal(await again.end, "began");
});

test("a program from before this version keeps its refusal, so the message gets another name", async (t) => {
  const { a, b, queue } = await pair(t), m = letter(a), { rpc } = b.connector, seen = quiet(b);
  b.connector.rpc = function (op, v) {
    if (op === "respond") this.done.set(v.id, v.body);
    return rpc.call(this, op, v);
  };
  await until(() => queue.has(m.id));
  once(b, "dispatch", () => {
    throw Error("Thư mục đang được sử dụng.");
  });
  await b.connector.pulse();
  assert.equal(await m.end, "Thư mục đang được sử dụng.");
  const retry = () => a.dispatch({ ...m, end: undefined, back: undefined });
  const going = retry();
  await until(() => queue.size);
  await b.connector.pulse();
  const { id, task } = await going;
  assert.notEqual(id, m.id);
  // Pressed once more, it is the same message.
  assert.deepEqual([(await retry()).id, seen.length, a.log.events.get(id)?.task], [id, 1, task]);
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
  // Deleted here since. That is no trouble with the network, and only an edit
  // needs the file.
  rmSync(file);
  assert.equal((await c.prepare(project)).files.length, 1);
  await assert.rejects(c.prepare(project, true), /Không đọc được tệp package\.json trên máy này/);
  writeFileSync(file, '{"version":"1"}');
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
