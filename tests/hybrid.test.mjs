import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  linkSync,
  symlinkSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Engine, chooseProfiles, withBackup } from "../server/engine.mjs";
import { Bridge } from "../server/bridge.mjs";
import { Accounts } from "../server/accounts.mjs";
import {
  checkFiles,
  materialize,
  scan,
  location,
  applyFiles,
  digest,
  validPath,
} from "../server/files.mjs";
import { authenticate } from "../agent/member.mjs";
import { Connector } from "../agent/hybrid.mjs";
import { stable } from "../agent/log.mjs";
const tmp = (t) => {
  const path = mkdtempSync(join(tmpdir(), "aimh-hybrid-"));
  t.after(() => rmSync(path, { recursive: true, force: true, maxRetries: 3 }));
  return path;
};
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), "aimh-hybrid-db-")),
    key = randomBytes(32).toString("hex");
  const db = new Accounts(dir);
  t.after(() => {
    db.db.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  });
  const engine = new Engine(dir, key),
    bridge = new Bridge(db, key);
  return { dir, db, engine, bridge };
}
test("ARM workspaces and AI profiles scoped by user and project, no keys returned, stale upload fails", async (t) => {
  const { engine } = setup(t),
    a = randomUUID(),
    b = randomUUID();
  const go = (actor, op, x = {}) =>
    engine.handle(actor, { op, project: "Alpha", ...x });
  const old = await go(a, "info");
  await go(a, "upload", {
    files: [{ path: "src/test.ts", text: "const hello=1" }],
    base: old.revision,
  });
  await assert.rejects(go(a, "upload", { files: [], base: old.revision }));
  assert.equal((await go(b, "download")).files.length, 0);
  assert.equal((await go(a, "download", { project: "Beta" })).files.length, 0);
  assert.equal((await go(a, "download")).files[0].text, "const hello=1");
  const profile = {
    id: randomUUID(),
    agent: "codex",
    name: "A",
    state: "ready",
    method: "api",
    key: randomUUID(),
  };
  engine.scope(a).save("profiles", [profile]);
  assert(!JSON.stringify(await go(a, "info")).includes(profile.key));
  assert(!(await go(b, "info")).profiles.length);
  await assert.rejects(go(b, "route", { agent: "codex", primary: profile.id }));
  await assert.rejects(go(b, "drop", { id: profile.id }));
  await assert.rejects(go(b, "upgrade", { agent: "codex", version: "9" }));
  await go(a, "route", { agent: "codex", primary: profile.id });
  assert.equal((await go(a, "info")).routes.codex.primary, profile.id);
});
test("quota failover is user-selected, excludes pooled subscriptions and does not retry unrelated errors", async () => {
  const a = { id: "1", agent: "codex", method: "device", state: "ready" },
    b = { ...a, id: "2" },
    c = { ...b, id: "3", agent: "claudecode", method: "api" };
  const pick = (backup) =>
    chooseProfiles([a, b, c], "codex", { primary: "1", backup });
  assert.equal(pick("2").length, 1);
  assert.deepEqual(pick("3"), [a, c]);
  const run = (p) => {
    if (p === a) throw Error("QUOTA");
    return { text: "ok" };
  };
  assert.equal(
    (await withBackup(pick("3"), run, () => {})).agent,
    "claudecode",
  );
  await assert.rejects(
    withBackup(
      pick("3"),
      () => {
        throw Error("denied");
      },
      () => {},
    ),
    /denied/,
  );
});
test("restricted file sync rejects secrets, escaping, links, stale writes and preserves originals", (t) => {
  const dir = tmp(t),
    root = join(dir, "folder");
  mkdirSync(root);
  for (const p of [
    "../x.ts",
    "D:/x.py",
    "foo\\bar.ts",
    "src/.ssh/test.txt",
    "x/.env",
    "CON.js",
    "file:evil.js",
    "src//main.py",
    "password.txt",
    "a/../b.js",
    "node_modules/a.js",
    "x.js.exe",
  ])
    assert(!validPath(p), p);
  assert.throws(() =>
    checkFiles([
      { path: "x.ts", text: "password=" + JSON.stringify(randomUUID()) },
    ]),
  );
  assert.throws(() =>
    checkFiles([
      { path: "a.js", text: "x" },
      { path: "A.js", text: "y" },
    ]),
  );
  materialize(root, [{ path: "src/main.ts", text: "hello" }]);
  const file = join(root, "src", "main.ts");
  const linked = join(root, "linked");
  symlinkSync(dir, linked, process.platform === "win32" ? "junction" : "dir");
  assert.throws(() => location(root, "linked/bad.ts", true));
  const old = new Map([["src/main.ts", digest("hello")]]);
  const files = [{ path: "src/main.ts", text: "hi" }];
  applyFiles(root, files, old, (prior) => assert.equal(prior[0].text, "hello"));
  assert.equal(readFileSync(file, "utf8"), "hi");
  assert.throws(() => applyFiles(root, files, old, () => {}), /thay đổi/);
  linkSync(file, join(root, "link.ts"));
  assert.throws(() => location(root, "link.ts"));
  assert.equal(scan(root).files.length, 0);
});
test("paired Windows device gets the same vault and owner scope with a separate non-admin credential", async (t) => {
  const { db } = setup(t);
  const rpc = (admin) => async (_, raw) =>
    Response.json(db.act(JSON.parse(raw), admin));
  const password = randomUUID(),
    vault = randomBytes(32).toString("hex");
  await authenticate(rpc(true), {
    op: "register",
    email: "admin@example.test",
    password,
  });
  const invite = db.act({ op: "companion" }, true);
  const email = invite.email;
  const registered = await authenticate(
    rpc(true),
    { op: "register", email, password },
    invite.id,
    invite.ticket,
    vault,
  );
  assert.equal(registered.vault, vault);
  const next = await authenticate(
    rpc(false),
    { op: "login", email, password },
    invite.id,
  );
  assert.equal(next.vault, vault);
  assert.equal(db.actor(db.device(next.access)), "owner");
  assert.throws(() => db.act({ op: "list" }, false, next.access));
  db.act({ op: "disable", id: invite.id }, true);
  assert(!db.device(next.access));
});
test("remote device handoff is private, project-scoped and publishes the chat before acknowledging", async (t) => {
  const { bridge } = setup(t);
  const actor = randomUUID(),
    other = randomUUID(),
    key = randomBytes(32),
    project = "Private",
    k = stable("workspace:" + project);
  const connector = () =>
    new Connector({
      dir: tmp(t),
      bindings: { [k]: { folder: "fixture" } },
      log: { device: randomUUID(), key, events: new Map() },
      ping() {},
      online: true,
      sync: async () => {},
      call: async (_, body) =>
        Response.json(bridge.peers(actor, JSON.parse(body))),
    });
  const x = connector(),
    y = connector();
  const basic = { project, text: "hello test", flow: ["codex"], base: 0 };
  await assert.rejects(x.send(y.me, basic));
  y.cfg.permissions[k] = true;
  await y.pulse();
  await assert.rejects(x.send(y.me, { ...basic, write: true }));
  assert.equal(
    bridge.peers(other, { op: "devices", device: randomUUID() }).devices.length,
    0,
  );
  const task = randomUUID();
  let called = 0;
  y.hub.dispatch = async (a, cli, peer) => {
    called++;
    assert.equal(a.project, project);
    assert.equal(a.text, basic.text);
    assert.equal(peer.from, x.me);
    return { task };
  };
  const order = [];
  x.hub.sync = async () => order.push("sender");
  y.hub.sync = async () => order.push(called ? "publish" : "receive");
  const pending = x.send(y.me, basic);
  await new Promise((r) => setTimeout(r, 10));
  assert(
    ![...bridge.users.get(actor).requests.values()][0].body.includes(
      "hello test",
    ),
  );
  await y.pulse();
  await y.pulse();
  assert.equal((await pending).task, task);
  assert.equal(called, 1);
  assert.deepEqual(order, ["sender", "receive", "publish", "sender"]);
});
test("a comparison names the files it leaves out, and why", async (t) => {
  const root = tmp(t), project = "Private", put = (name, data) => writeFileSync(join(root, name), data);
  const connector = new Connector({
    dir: tmp(t),
    bindings: { [stable("workspace:" + project)]: { folder: root } },
    log: { device: randomUUID() },
    call: async () => Response.json({ files: [], revision: "1" }),
  });
  put("menu.ts", "export const coffee = 25;");
  put("logo.png", "");
  put("menu.txt", Buffer.from([0, 1]));
  put(".env", "demo");
  const { rows, skipped, skippedList } = await connector.compare(project);
  assert.deepEqual([rows.map((f) => f.path), skipped], [["menu.ts"], 2]);
  assert.deepEqual(skippedList.map((f) => f.path), ["logo.png", "menu.txt", ".env"]);
  assert.deepEqual(skippedList, scan(root).withheld);
  assert(skippedList.every((f) => f.why));
  for (let i = 0; i < 120; i++) put(i + ".png", "");
  const many = await connector.compare(project);
  assert.deepEqual([many.skipped, many.skippedList.length], [122, 100]);
  connector.hub.bindings = {};
  assert.deepEqual((await connector.compare(project)).skippedList, []);
});
test("team note only readable by sender and named recipient", (t) => {
  const { db, bridge } = setup(t);
  const [a, b, c] = [randomUUID(), randomUUID(), randomUUID()];
  for (const id of [a, b, c])
    db.db
      .prepare("INSERT INTO people(id,email,proof) VALUES(?,?,?)")
      .run(id, id + "@example.test", "ok");
  const v = bridge.team(a, {
    op: "teamSend",
    project: "Worker",
    text: "one approved note",
    email: b + "@example.test",
  });
  assert.equal(bridge.team(c, { op: "teamList" }).items.length, 0);
  assert.equal(
    bridge.team(b, { op: "teamList" }).items[0].text,
    "one approved note",
  );
  bridge.team(a, { op: "teamDelete", id: v.id });
  assert.equal(bridge.team(b, { op: "teamList" }).items.length, 0);
});
