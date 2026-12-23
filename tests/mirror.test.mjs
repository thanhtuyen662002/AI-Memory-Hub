// Two machines, one VPS copy. Real Connector, Engine and folders on disk.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import fs, {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { Connector } from "../agent/hybrid.mjs";
import { decide } from "../agent/mirror.mjs";
import { Hub } from "../agent/hub.mjs";
import { Log, stable } from "../agent/log.mjs";
import { Engine } from "../server/engine.mjs";
import { Bridge } from "../server/bridge.mjs";
import { Ledger } from "../server/ledger.mjs";

const project = "Mẫu",
  id = stable("workspace:" + project);
function world(t) {
  const dir = mkdtempSync(join(tmpdir(), "hub-mirror-")),
    actor = randomUUID(),
    key = randomBytes(32);
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 4 }));
  const engine = new Engine(dir, key.toString("hex"));
  const net = { down: false, lose: "", calls: [] };
  const vps = (op, a = {}) => engine.handle(actor, { op, project, ...a });
  const machine = (name) => {
    const base = join(dir, name),
      root = join(dir, "repo-" + name);
    mkdirSync(base);
    mkdirSync(root);
    const hub = {
      dir: base,
      bindings: { [id]: { folder: root } },
      log: { device: randomUUID(), key, events: new Map() },
      runs: new Map(),
      online: true,
      ping() {},
      async call(_, body) {
        const a = JSON.parse(body);
        net.calls.push(name + ":" + a.op);
        if (net.down) throw new TypeError("fetch failed");
        let v;
        try {
          v = await engine.handle(actor, a);
        } catch (e) {
          return Response.json({ error: e.message }, { status: 400 });
        }
        if (net.lose === a.op) {
          net.lose = "";
          throw new TypeError("lost reply");
        }
        return Response.json(v);
      },
    };
    const connector = new Connector(hub);
    const file = (p) => join(root, p);
    return {
      hub,
      root,
      connector,
      mirror: connector.mirror,
      // Written long enough ago that no editor is still saving it.
      put(p, text) {
        mkdirSync(join(file(p), ".."), { recursive: true });
        writeFileSync(file(p), text);
        const at = new Date(Date.now() - 60000);
        utimesSync(file(p), at, at);
      },
      get: (p) => (existsSync(file(p)) ? readFileSync(file(p), "utf8") : null),
      drop: (p) => unlinkSync(file(p)),
      async on(paths, fresh = false) {
        const { ticket } = await connector.act(project, { action: "compare" });
        await connector.act(project, {
          action: "mirrorOn",
          ticket,
          paths,
          fresh,
          confirm: true,
        });
      },
      sync: () => connector.mirror.pass(project),
      state: () => connector.mirror.describe(project),
      pick(keep, i = 0) {
        const c = this.state().conflicts[i];
        return connector.act(project, {
          action: "mirrorPick",
          path: c.path,
          local: c.local,
          cloud: c.cloud,
          keep,
          confirm: true,
        });
      },
    };
  };
  const cloud = async (p) =>
    (await vps("download")).files.find((f) => f.path === p)?.text ?? null;
  const edit = async (p, text) =>
    vps("upload", {
      base: (await vps("info")).revision,
      files: [{ path: p, text }],
    });
  return { dir, engine, actor, net, machine, cloud, edit, vps };
}

test("Sync writes only when one side changed", () => {
  for (const [local, base, cloud, expected] of [
    ["a", "a", "a", "same"],
    ["b", "a", "b", "same"],
    [null, "a", null, "forget"],
    ["a", "a", "b", "pull"],
    ["b", "a", "a", "push"],
    [null, null, "a", "pull"],
    ["a", null, null, "push"],
    ["b", "a", "c", "both"],
    ["a", null, "b", "both"],
    [null, "a", "a", "localGone"],
    [null, "a", "b", "localGone"],
    ["a", "a", null, "cloudGone"],
    ["b", "a", null, "cloudGone"],
  ])
    assert.equal(decide(local, base, cloud), expected);
});

test("PC and laptop exchange edits both ways through the VPS", async (t) => {
  const w = world(t),
    pc = w.machine("pc"),
    laptop = w.machine("laptop");
  pc.put("src/a.js", "one");
  await pc.on(["src/a.js"]);
  assert.equal(await w.cloud("src/a.js"), "one");
  await laptop.on(["src/a.js"]);
  assert.equal(laptop.get("src/a.js"), "one");
  laptop.put("src/a.js", "two");
  await laptop.sync();
  await pc.sync();
  assert.equal(pc.get("src/a.js"), "two");
  await w.edit("src/a.js", "three from an agent");
  await Promise.all([pc.sync(), laptop.sync()]);
  assert.equal(pc.get("src/a.js"), "three from an agent");
  assert.equal(laptop.get("src/a.js"), "three from an agent");
  // Settled machines stay quiet.
  w.net.calls.length = 0;
  await pc.sync();
  await laptop.sync();
  assert.deepEqual(w.net.calls, ["pc:info", "laptop:info"]);
  // What was replaced can be brought back, then travels like any other edit.
  const { items } = await pc.connector.act(project, { action: "mirrorHistory" });
  assert.deepEqual(items.map((x) => x.paths), [["src/a.js"], ["src/a.js"]]);
  await assert.rejects(
    pc.connector.act(project, { action: "mirrorRestore", id: items[0].id, path: "src/a.js" }),
  );
  await pc.connector.act(project, {
    action: "mirrorRestore",
    id: items[0].id,
    path: "src/a.js",
    confirm: true,
  });
  assert.equal(pc.get("src/a.js"), "two");
});

test("Edits on both machines never overwrite each other", async (t) => {
  const w = world(t),
    pc = w.machine("pc"),
    laptop = w.machine("laptop");
  pc.put("a.js", "base");
  await pc.on(["a.js"]);
  await laptop.on(["a.js"]);
  pc.put("a.js", "from pc");
  laptop.put("a.js", "from laptop");
  await pc.sync();
  await laptop.sync();
  await laptop.sync();
  assert.equal(laptop.get("a.js"), "from laptop");
  assert.equal(await w.cloud("a.js"), "from pc");
  assert.equal(laptop.state().conflicts[0].kind, "both");
  const seen = await laptop.connector.act(project, { action: "mirrorView", path: "a.js" });
  assert.deepEqual([seen.local, seen.cloud], ["from laptop", "from pc"]);
  await assert.rejects(laptop.connector.prepare(project, true), /cần bạn chọn bản/);
  // A question changes no file, so it does not have to wait for the choice.
  assert.equal((await laptop.connector.prepare(project)).files.length, 1);
  // The choice is refused when either side moved after it was shown.
  const old = laptop.state().conflicts[0];
  laptop.put("a.js", "laptop again");
  await assert.rejects(laptop.pick("cloud"), /vừa thay đổi/);
  assert.equal(laptop.get("a.js"), "laptop again");
  await laptop.sync();
  assert.notEqual(laptop.state().conflicts[0].local, old.local);
  await laptop.pick("local");
  assert.equal(await w.cloud("a.js"), "laptop again");
  assert.equal(laptop.state().conflicts.length, 0);
  // The version replaced on the VPS is kept here.
  const { items } = laptop.mirror.history(project);
  assert.equal(laptop.mirror.load(join(laptop.hub.dir, "backups", items[0].id + ".snapshot")).items[0].text, "from pc");
  await pc.sync();
  assert.equal(pc.get("a.js"), "laptop again");
});

test("An older copy stays on offer after many newer ones", async (t) => {
  const pc = world(t).machine("pc"),
    ask = (action, a) => pc.connector.act(project, { action, ...a });
  pc.mirror.backup(project, [{ path: "old.js", text: "old" }], "Trước khi xóa theo máy khác");
  for (let i = 0; i < 40; i++) pc.mirror.backup(project, [{ path: "a.js", text: "a" + i }], "Trước khi nhận bản mới từ VPS");
  const { items } = await ask("mirrorHistory"),
    { id } = items.find((x) => x.paths.includes("old.js")) || {};
  assert.equal(items.length, 41);
  // The next look opens none of them again.
  t.mock.method(pc.mirror, "load", () => assert.fail(), { times: 1 });
  assert.deepEqual((await ask("mirrorHistory")).items, items);
  t.mock.restoreAll();
  await ask("mirrorRestore", { id, path: "old.js", confirm: true });
  assert.equal(pc.get("old.js"), "old");
});

test("First use never guesses between two different files", async (t) => {
  const w = world(t),
    pc = w.machine("pc");
  await w.edit("a.js", "vps");
  pc.put("a.js", "pc");
  await pc.on(["a.js"]);
  assert.equal(pc.get("a.js"), "pc");
  assert.equal(await w.cloud("a.js"), "vps");
  await pc.pick("cloud");
  assert.equal(pc.get("a.js"), "vps");
});

test("What was saved a moment before a message reaches the AIs, and an old state waits for nothing", async (t) => {
  const w = world(t),
    pc = w.machine("pc");
  pc.put("a.js", "1");
  pc.mirror.adopt(project, pc.root);
  await pc.sync();
  writeFileSync(join(pc.root, "a.js"), "2");
  const at = Date.now() / 1000 - 1.7;
  utimesSync(join(pc.root, "a.js"), at, at);
  await pc.connector.prepare(project);
  assert.equal(await w.cloud("a.js"), "2");
  w.net.calls.length = 0;
  await pc.connector.prepare(project);
  assert.deepEqual(w.net.calls, ["pc:info", "pc:info"]);
});

test("Deleting a file asks first and never deletes from a disk", async (t) => {
  const w = world(t),
    pc = w.machine("pc"),
    laptop = w.machine("laptop");
  pc.put("a.js", "keep me");
  await pc.on(["a.js"]);
  await laptop.on(["a.js"]);
  pc.drop("a.js");
  await pc.sync();
  assert.equal(await w.cloud("a.js"), "keep me");
  assert.equal(pc.state().conflicts[0].kind, "localGone");
  await pc.pick("cloud");
  assert.equal(pc.get("a.js"), "keep me");
  pc.drop("a.js");
  await pc.sync();
  await pc.pick("local");
  assert.equal(await w.cloud("a.js"), null);
  await laptop.sync();
  assert.equal(laptop.get("a.js"), "keep me");
  assert.equal(laptop.state().conflicts[0].kind, "cloudGone");
  await laptop.pick("cloud");
  assert.equal(laptop.get("a.js"), "keep me");
  await laptop.sync();
  assert.equal(await w.cloud("a.js"), null);
  assert.equal(laptop.state().conflicts.length, 0);
});

test("Lost connections and lost replies settle without a duplicate or a conflict", async (t) => {
  const w = world(t),
    pc = w.machine("pc");
  pc.put("a.js", "one");
  await pc.on(["a.js"]);
  w.net.down = true;
  pc.put("a.js", "offline edit");
  await pc.sync();
  assert.match(pc.state().issue, /Mất kết nối/);
  assert.equal(await w.cloud("a.js"), "one");
  w.net.down = false;
  w.net.lose = "upload";
  await pc.sync();
  assert.equal(await w.cloud("a.js"), "offline edit");
  await pc.sync();
  assert.equal(pc.state().issue, "");
  assert.deepEqual(pc.state().conflicts, []);
  // A new process continues from what was saved.
  const again = new Connector(pc.hub);
  assert.equal(again.mirror.describe(project).count, 1);
  pc.put("a.js", "after restart");
  await again.mirror.pass(project);
  assert.equal(await w.cloud("a.js"), "after restart");
});

test("New files, secrets, half-saved files and mass changes wait for consent", async (t) => {
  const w = world(t),
    pc = w.machine("pc");
  pc.put("a.js", "a");
  pc.put("private.js", "not chosen");
  await pc.on(["a.js"], false);
  await w.edit("agent.js", "from VPS");
  pc.put("later.js", "new");
  await pc.sync();
  assert.equal(await w.cloud("later.js"), null);
  assert.equal(await w.cloud("private.js"), null);
  assert.equal(pc.get("agent.js"), null);
  await pc.connector.act(project, { action: "mirrorOff" });
  assert.equal(pc.state(), null);
  rmSync(join(pc.root, "later.js"));
  await pc.on(["a.js", "agent.js"], true);
  pc.put("later.js", "new");
  await w.edit("agent2.js", "from VPS");
  await pc.sync();
  assert.equal(await w.cloud("later.js"), "new");
  assert.equal(pc.get("agent2.js"), "from VPS");
  assert.equal(await w.cloud("private.js"), null);
  pc.put("a.js", 'const password = "' + randomUUID() + '"');
  await pc.sync();
  assert.equal(await w.cloud("a.js"), "a");
  assert.deepEqual(pc.state().blocked, ["a.js"]);
  pc.put("a.js", "a");
  writeFileSync(join(pc.root, "a.js"), "half sav");
  await pc.sync();
  assert.equal(await w.cloud("a.js"), "a");
  const names = Array.from({ length: 30 }, (_, i) => "m" + i + ".js");
  pc.put("a.js", "a");
  for (const n of names) pc.put(n, "1");
  await pc.sync();
  assert.equal(await w.cloud("m29.js"), "1");
  for (const n of names) pc.put(n, "2");
  await pc.sync();
  assert.equal(await w.cloud("m0.js"), "1");
  assert.equal(pc.state().held, 30);
  await pc.connector.act(project, { action: "mirrorNow" });
  assert.equal(await w.cloud("m0.js"), "1");
  await pc.connector.act(project, { action: "mirrorNow", confirm: true });
  assert.equal(await w.cloud("m0.js"), "2");
  assert.equal(pc.state().held, 0);
});

// A PC with one folder for all projects, and changes of many files on the VPS.
async function pile(t, count) {
  const w = world(t),
    pc = w.machine("pc"),
    names = Array.from({ length: count }, (_, i) => "m" + i + ".js");
  for (const n of names) pc.put(n, "1");
  pc.mirror.adopt(project, pc.root);
  await pc.sync();
  const change = async (paths, remove = []) => {
    const files = paths.map((path) => ({ path, text: "2" }));
    await w.vps("upload", { base: (await w.vps("info")).revision, files, remove });
    await pc.sync();
    return pc.state();
  };
  return { ...w, pc, names, change };
}
test("A question about many files names the deletions first and counts all of them", async (t) => {
  const { names, change } = await pile(t, 222);
  const { held, heldList, heldCount } = await change(names.slice(0, 210), names.slice(210));
  assert.deepEqual([held, heldList.length, heldList.filter((f) => f.gone).length], [222, 200, 12]);
  assert.deepEqual(heldCount, { here: { change: 210, gone: 12 }, vps: { change: 0, gone: 0 } });
});
test("An answer about many files is only for the list on the screen", async (t) => {
  const { pc, names, change } = await pile(t, 40);
  const apply = (seen) => pc.connector.act(project, { action: "mirrorHeld", choice: "apply", confirm: true, seen });
  const seen = await change(names.slice(0, 30));
  // Other files are deleted while the page still asks about the first ones.
  const now = await change([], names.slice(30));
  assert.deepEqual([seen.held, now.held], [30, 40]);
  await assert.rejects(apply(seen.heldId), /^Error: Danh sách vừa thay đổi\. Xem lại rồi chọn\.$/);
  assert.deepEqual([pc.get("m0.js"), pc.get("m39.js")], ["1", "1"]);
  await apply(now.heldId);
  assert.deepEqual([pc.get("m0.js"), pc.get("m39.js"), pc.state().held], ["2", null, 0]);
});

test("A folder with too many files to look at is not called equal", async (t) => {
  const { pc, cloud } = await pile(t, 1),
    real = fs.readdirSync,
    says = "Thư mục có quá nhiều tệp nên Hub chưa xem hết. Chuyển bớt tệp không cần đồng bộ, như ảnh, ra ngoài thư mục này.";
  // To make that many files on the disk takes too long.
  const some = Array(12001).fill({ name: ".x", isFile: () => true, isDirectory() {}, isSymbolicLink() {} });
  const { mock } = t.mock.method(fs, "readdirSync", (dir, o) => (dir === join(pc.root, "anh") ? some : real(dir, o)));
  const back = () => (mock.restore(), syncBuiltinESMExports());
  t.after(back);
  syncBuiltinESMExports();
  mkdirSync(join(pc.root, "anh"));
  pc.put("note.js", "new");
  await pc.sync();
  assert.deepEqual([pc.state().state, pc.state().issue, await cloud("note.js")], ["error", says, null]);
  // The other machines read it too, in at most 120 signs.
  assert.deepEqual([pc.mirror.report()[0].issue, says.length < 121], [says, true]);
  back();
  // More than a project may hold is something else. The list of files says it.
  for (let i = 0; i < 8; i++) pc.put("big" + i + ".txt", "x".repeat(399000));
  await pc.sync();
  const { state, issue, skippedList } = pc.state();
  assert.deepEqual([state, issue, skippedList.map((f) => f.why), await cloud("note.js")], ["ok", "", ["Dự án đã đủ 3 MB"], "new"]);
  assert.equal(pc.state().unsent, 1);
  assert.equal(pc.mirror.report()[0].issue, "Còn 1 tệp chưa đồng bộ được.");
  assert.equal(pc.mirror.outcome(Object.values(pc.mirror.cfg)).done, false);
});

test("Sync stops for a changed folder, a locked session and a local run", async (t) => {
  const w = world(t),
    pc = w.machine("pc");
  pc.put("a.js", "a");
  await pc.on(["a.js"]);
  await w.edit("a.js", "b");
  // Only a run that works in this folder. Another project, or the VPS, does not count.
  pc.hub.runs.set("x", { folder: pc.root });
  await pc.sync();
  assert.equal(pc.get("a.js"), "a");
  assert.equal(pc.state().state, "wait");
  pc.hub.runs.set("x", { folder: w.dir, cloud: null });
  pc.hub.runs.set("y", { folder: "", cloud: project });
  await pc.sync();
  assert.equal(pc.get("a.js"), "b");
  assert.equal(pc.state().state, "ok");
  pc.hub.runs.clear();
  await w.edit("a.js", "a");
  await pc.sync();
  await w.edit("a.js", "b");
  pc.hub.suspended = true;
  await pc.sync();
  assert.equal(pc.get("a.js"), "a");
  pc.hub.suspended = false;
  // Permission disappears while the download is on its way.
  const call = pc.hub.call;
  pc.hub.call = async (p, body) => {
    const r = await call(p, body);
    if (JSON.parse(body).op === "download") pc.hub.bindings[id].folder = "";
    return r;
  };
  await pc.sync();
  assert.equal(pc.get("a.js"), "a");
  pc.hub.bindings[id].folder = pc.root;
  pc.hub.call = call;
  pc.connector.revoke(project);
  assert.equal(pc.state(), null);
});

test("Other devices see counts, never paths", (t) => {
  const db = new DatabaseSync(":memory:"),
    bridge = new Bridge({ db }, "k");
  t.after(() => db.close());
  const device = randomUUID(),
    actor = randomUUID();
  const row = { project: id, files: 2, waiting: 1, at: 5 },
    bad = { ...row, project: randomUUID(), state: "error", issue: "x".repeat(300) };
  bridge.peers(actor, {
    op: "pulse",
    device,
    name: "PC",
    projects: [],
    mirror: [{ ...row, path: "secret.js", state: "<b>" }, bad, { project: "x" }, null],
  });
  const { devices } = bridge.peers(actor, { op: "devices", device });
  assert.deepEqual(devices[0].mirror, [row, { ...bad, issue: "x".repeat(120) }]);
  // Older Windows packages send no summary.
  bridge.peers(actor, { op: "pulse", device, name: "PC", projects: [] });
  assert.deepEqual(bridge.peers(actor, { op: "devices", device }).devices[0].mirror, []);
});

test("The list knows which release each machine runs, also after a restart", (t) => {
  const db = new DatabaseSync(":memory:"), actor = randomUUID(), [old, now, source] = [1, 2, 3].map(() => randomUUID());
  t.after(() => db.close());
  // A service from before made the table of machines, and may come back.
  db.exec("CREATE TABLE computers(actor TEXT,id TEXT,name TEXT,at INTEGER,mirror TEXT,PRIMARY KEY(actor,id))");
  let bridge = new Bridge({ db }, "k");
  const pulse = (device, name, build) => bridge.peers(actor, { op: "pulse", device, name, projects: [], build });
  const list = () => bridge.peers(actor, { op: "devices", device: now }).devices.map((d) => [d.name, d.build]);
  pulse(old, "A");
  pulse(now, "B", 1700000000000);
  pulse(source, "C", 0);
  assert.deepEqual(list(), [["A", undefined], ["B", 1700000000000], ["C", 0]]);
  // It updates itself within the minute in which nothing else is written down.
  pulse(now, "B", 1800000000000);
  pulse(old, "A", "<b>");
  bridge = new Bridge({ db }, "k");
  assert.deepEqual(list(), [["A", undefined], ["B", 1800000000000], ["C", 0]]);
  // Somebody went back to an older package that says nothing.
  pulse(now, "B");
  bridge = new Bridge({ db }, "k");
  assert.deepEqual(list()[1], ["B", undefined]);
  db.exec("INSERT OR REPLACE INTO computers VALUES('a','b','c',1,'[]')");
});

test("Machines with wrong clocks keep the lease, the order and a way to reconcile", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hub-clock-"));
  const ledger = new Ledger(dir),
    key = randomBytes(32),
    real = Date.now;
  let shift = 0;
  t.mock.method(Date, "now", () => real() + shift);
  const hubs = ["pc", "laptop"].map((name) => {
    mkdirSync(join(dir, name));
    return new Hub(
      join(dir, name),
      async (_, body) => Response.json(ledger.sync(JSON.parse(body))),
      key,
      true,
    );
  });
  t.after(async () => {
    for (const h of hubs) {
      clearInterval(h.poll);
      clearInterval(h.heartbeat);
      clearTimeout(h.timer);
      clearTimeout(h.debounce);
      await h.log.syncing?.catch(() => {});
      while (h.log.saving) await delay(20);
      h.log.db.close();
    }
    ledger.db.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  });
  const [pc, laptop] = hubs,
    task = randomUUID();
  const claim = async (hub) => {
    await hub.sync();
    const id = randomUUID();
    const x = hub.log.make(task, { project, type: "lease" }, { kind: "claim", id });
    const { ack } = await hub.send({ cursor: hub.log.cursor, batch: [x] });
    assert(ack[0].seq);
    hub.log.record(x, ack[0].seq);
    return id;
  };
  shift = 300000;
  pc.log.add(task, { project, type: "user", text: "1" });
  const first = await claim(pc);
  pc.log.add(task, { project, type: "answer", text: "2" });
  pc.log.add(
    task,
    { project, type: "unlease" },
    { kind: "release", id: first.slice(0, 24) + randomUUID().slice(24) },
  );
  await pc.sync();
  shift = 0;
  const held = await claim(laptop);
  laptop.log.add(task, { project, type: "user", text: "3" });
  assert.equal(laptop.log.lease(task).id, held);
  assert.equal(laptop.summary(project)[0].lock, held);
  await laptop.sync();
  await pc.sync();
  assert.equal(pc.log.lease(task).id, held);
  for (const h of hubs)
    assert.deepEqual(
      h.log.rows(task).filter((e) => e.text).map((e) => e.text),
      ["1", "2", "3"],
    );
  // The same order after a restart, then the stuck task can be released.
  const reopened = new Log(laptop.dir, () => {}, key);
  assert.equal(reopened.lease(task).id, held);
  reopened.db.close();
  await laptop.dispatch({ op: "release", project, task });
  assert.equal(laptop.log.lease(task), null);
  assert.equal(ledger.db.prepare("SELECT count(*) n FROM claims").get().n, 0);
});

test("A VPS result survives a dropped connection, and a stop counts once the VPS has heard it", async (t) => {
  const w = world(t),
    pc = w.machine("pc"),
    stages = [],
    { call } = pc.hub;
  // Short waits, so that the line drops between two polls.
  pc.hub.call = (path, body) => {
    const a = JSON.parse(body);
    return call(path, JSON.stringify(a.wait ? { ...a, wait: 200 } : a));
  };
  let finish;
  const done = new Promise((r) => (finish = r));
  w.engine.step = async () => {
    await done;
    return { text: "kết quả", used: "mẫu" };
  };
  const run = async (signal) => {
    const { revision: base } = await pc.connector.rpc("info", { project });
    const order = { agent: "test", prompt: "mẫu", task: randomUUID(), write: false, base };
    return pc.connector.run(project, randomUUID(), order, { signal, onState() {}, onStage: (s) => stages.push(s) });
  };
  const first = run(new AbortController().signal);
  await delay(1300);
  w.net.down = true;
  await delay(2600);
  finish();
  w.net.down = false;
  assert.equal((await first).result.text, "kết quả");
  assert(stages.some((s) => s.startsWith("Mất kết nối")));
  assert.equal(w.net.calls.filter((c) => c === "pc:start").length, 1);
  const controller = new AbortController();
  w.engine.step = async (_s, _a, j) => {
    while (!j.cancelled) await delay(20);
    throw Error("Đã dừng.");
  };
  const second = run(controller.signal);
  await delay(600);
  w.net.down = true;
  controller.abort();
  // The AIs may still be at work, so the run is not over yet.
  assert.equal(await Promise.race([second, delay(1500, "waits")]), "waits");
  assert(stages.at(-1).startsWith("Đang dừng"));
  w.net.down = false;
  assert.equal((await second).status, "cancelled");
});
test("A choice waits its turn, and a changed list or a new run cancels it", async (t) => {
  const w = world(t),
    pc = w.machine("pc"),
    lap = w.machine("lap");
  pc.put("a.js", "pc");
  await pc.on(["a.js"]);
  lap.put("a.js", "lap");
  await lap.on(["a.js"]);
  assert.equal(lap.state().conflicts.length, 1);
  const rpc = lap.connector.rpc.bind(lap.connector);
  // A tick that arrives during the choice must not bring the conflict back.
  let running = 0;
  lap.connector.rpc = async (op, a) => {
    assert.equal(++running, 1, "two jobs at once");
    if (op === "download") void lap.sync();
    await delay(20);
    return rpc(op, a).finally(() => running--);
  };
  await lap.pick("local");
  assert.deepEqual(lap.state().conflicts, []);
  assert.equal(await w.cloud("a.js"), "lap");
  lap.put("a.js", "lap 2");
  await w.edit("a.js", "vps 2");
  await lap.sync();
  lap.connector.rpc = async (op, a) => {
    const v = await rpc(op, a);
    if (op === "download") lap.hub.runs.set("run", { folder: lap.root });
    return v;
  };
  await assert.rejects(lap.pick("cloud"), /Đợi lượt chạy/);
  assert.equal(lap.get("a.js"), "lap 2");
  lap.hub.runs.clear();
  lap.connector.rpc = async (op, a) => {
    const v = await rpc(op, a);
    if (op === "upload") lap.mirror.off(id);
    return v;
  };
  await lap.pick("local");
  assert.equal(lap.state(), null);
});
test("A late release cannot unlock a newer run", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hub-late-"));
  const log = new Log(dir, () => {}, randomBytes(32));
  t.after(() => {
    log.db.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
  });
  const task = randomUUID(),
    first = randomUUID(),
    second = randomUUID();
  const release = (ticket) => ticket.slice(0, 24) + randomUUID().slice(24);
  log.record(log.make(task, {}, { kind: "claim", id: first }), 1);
  assert.equal(log.lease(task).id, first);
  log.record(log.make(task, {}, { kind: "release", id: release(first) }), 2);
  assert.equal(log.lease(task), null);
  log.record(log.make(task, {}, { kind: "claim", id: second }), 3);
  // This device finished the first run while offline. The relay refuses it.
  log.record(log.make(task, {}, { kind: "release", id: release(first) }));
  assert.equal(log.lease(task).id, second);
});
test("Stopping right after the VPS saved reports the saved result", async (t) => {
  const w = world(t),
    { connector } = w.machine("pc"),
    summary = { applied: true, revision: "r2", text: "Đã lưu" },
    seen = [];
  let asked = [];
  const run = (last) => {
    const controller = new AbortController();
    asked = [];
    connector.rpc = async (op) => {
      asked.push(op);
      if (op === "start") return controller.abort();
      return last;
    };
    return connector.run(project, randomUUID(), {}, {
      signal: controller.signal,
      onStage() {},
      onState: (state) => seen.push(state.outputs?.[0].text),
    });
  };
  const done = { status: "done", summary, outputs: [{ text: "Đồng ý" }] };
  assert.equal((await run(done)).summary, summary);
  assert.deepEqual([asked, seen], [["start", "stop"], ["Đồng ý"]]);
  // A VPS that never lets go of the job is asked a few times, not for ever.
  assert.equal((await run({ status: "running" })).status, "running");
  assert.deepEqual(asked, ["start", "stop", "poll", "poll", "poll"]);
});
