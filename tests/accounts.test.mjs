import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Accounts } from "../server/accounts.mjs";
import { authenticate } from "../agent/member.mjs";
import { Gate } from "../agent/gate.mjs";
import { Readable } from "node:stream";
import { randomUUID, randomBytes } from "node:crypto";
const password = "fixture-" + randomUUID();
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), "aimh-test-"));
  const acc = new Accounts(dir);
  t.after(() => {
    for (const s of acc.ledgers.values()) s.db.close();
    acc.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const rpc = (admin, id) => async (path, body) => {
    assert.equal(path, "/api/account");
    try {
      const data = JSON.parse(body);
      return Response.json(acc.act(admin ? data : { ...data, id }, admin));
    } catch (e) {
      return Response.json({ error: e.message }, { status: 403 });
    }
  };
  return { acc, rpc, dir };
}
test("owner bootstrap, one-time invitations, member key recovery, isolation and immediate revocation", async (t) => {
  const { acc, rpc, dir } = setup(t);
  const creds = { op: "register", email: "owner@example.test", password };
  await authenticate(rpc(true), creds);
  await assert.rejects(authenticate(rpc(true), creds));
  assert.throws(() => acc.act({ op: "list" }, false));
  const a = acc.act({ op: "invite", email: "a@example.test" }, true);
  const b = acc.act({ op: "invite", email: "b@example.test" }, true);
  const use = (v, op = "register", pw = password) =>
    authenticate(
      rpc(false, v.id),
      { op, email: v.email, password: pw },
      v.id,
      v.ticket,
    );
  const results = await Promise.allSettled([use(a), use(a)]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const user = results.find((r) => r.status === "fulfilled").value;
  const other = await use(b);
  assert.notEqual(user.vault, other.vault);
  await assert.rejects(use(a, "login", password + "!"));
  const next = await use(a, "login");
  assert.equal(next.vault, user.vault);
  assert.notEqual(next.access, user.access);
  assert.equal(acc.device(user.access), a.id);
  const x = {
    task: randomUUID(),
    device: randomUUID(),
    id: randomUUID(),
    kind: "entry",
    base: 0,
    blob: "YXNk",
  };
  acc.store(a.id).push(x);
  assert.equal(acc.store(b.id).sync({ cursor: 0, batch: [] }).items.length, 0);
  acc.store(b.id).push({ ...x, blob: "aGk=" });
  assert.equal(
    acc.store(a.id).sync({ cursor: 0, batch: [] }).items[0].blob,
    x.blob,
  );
  assert.throws(() => acc.store("../../owner"));
  assert.throws(() => acc.act({ op: "disable", id: b.id }, false));
  acc.act({ op: "disable", id: a.id }, true);
  assert(!acc.device(next.access) && !acc.device(user.access));
  assert.equal(acc.device(other.access), b.id);
  await assert.rejects(use(a, "login"));
  acc.act({ op: "enable", id: a.id }, true);
  assert(!acc.device(user.access));
  assert.equal((await use(a, "login")).vault, user.vault);
  acc.act({ op: "logout" }, false, other.access);
  assert(!acc.device(other.access));
  acc.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  const db = readFileSync(join(dir, "accounts.db"));
  for (const s of [password, user.vault, user.access, a.ticket])
    assert(!db.includes(s));
});
test("expired, cancelled and wrong tickets rejected, challenge replay and throttling", async (t) => {
  const { acc, rpc } = setup(t);
  const owner = { email: "owner@example.test", password };
  await authenticate(rpc(true), { ...owner, op: "register" });
  const invite = acc.act({ op: "invite", email: "worker@example.test" }, true);
  const reg = {
    ...invite,
    op: "register",
    wrapped: "X".repeat(100),
    proof: "a".repeat(64),
  };
  assert.throws(() => acc.act({ ...reg, ticket: "b".repeat(64) }, false));
  acc.db.prepare("UPDATE people SET expires=0 WHERE id=?").run(invite.id);
  assert.throws(() => acc.act(reg, false));
  acc.act({ op: "cancel", id: invite.id }, true);
  assert.throws(() => acc.act(reg, false));
  let replay;
  await authenticate(
    async (p, b) => {
      replay = JSON.parse(b);
      return rpc(true)(p, b);
    },
    { ...owner, op: "login" },
  );
  assert.throws(() => acc.act(replay, true));
  for (let i = 0; i < 5; i++) assert.throws(() => acc.act(replay, true));
  assert.throws(() => acc.act(replay, true), /5 phút/);
});
test("web gate validates browser & origin, invalidates sessions, requires login after restart", async (t) => {
  const { rpc, dir, acc } = setup(t);
  const hub = {
    dir,
    log: { key: randomBytes(32) },
    token: randomBytes(32).toString("hex"),
    peers: new Set(),
    runs: new Map(),
    sync: async () => {},
  };
  const gate = new Gate(hub, {}, rpc(true));
  const origin = "http://127.0.0.1:47830";
  const api = async (data, cookie = "", site = origin) => {
    const req = Readable.from([JSON.stringify(data)]);
    req.method = "POST";
    req.headers = { origin: site, "x-hub-session": hub.token, cookie };
    const res = {
      setHeader(_, v) {
        this.cookie = v;
      },
      writeHead(n) {
        this.status = n;
      },
      end(body) {
        this.data = JSON.parse(body);
      },
    };
    await gate.api(req, res);
    return res;
  };
  const auth = { email: "owner@example.test", password };
  assert.equal(
    (await api({ op: "register", ...auth }, "", "https://example.test")).status,
    403,
  );
  // An old page names the file that is really in the package.
  for (const [companion, file] of [[true, "Finora-Windows.cmd"], [false, "Open-Hub.vbs"]]) {
    hub.companion = companion;
    const { data } = await api({ op: "list" }, "", "https://example.test");
    assert.equal(data.error, "Trang này đã cũ. Mở lại " + file + " trên máy này.");
  }
  delete hub.companion;
  const r = await api({ op: "register", ...auth });
  assert.equal(r.status, 200);
  assert.match(r.cookie, /HttpOnly/);
  assert.equal((await api({ op: "list" })).status, 403);
  for (const op of ["recoveryStatus", "recoverySave", "recoveryRemove"]) {
    assert.equal((await api({ op })).status, 403);
    assert.equal(
      (await api({ op }, r.cookie, "https://example.test")).status,
      403,
    );
  }
  assert.equal((await api({ op: "list" }, r.cookie)).status, 200);
  assert.equal((await api({ op: "prepareDirect", password })).status, 403);
  const prepared = await api({ op: "prepareDirect", password }, r.cookie);
  assert.equal(prepared.status, 200);
  assert.deepEqual(Object.keys(prepared.data), ["device"]);
  const [pending] = acc.act({ op: "list" }, true).members;
  assert.equal(pending.email, "may-" + prepared.data.device + "@device.local");
  const login = await authenticate(
    rpc(false, pending.id),
    { op: "login", email: pending.email, password },
    pending.id,
  );
  assert.equal(login.vault, hub.log.key.toString("hex"));
  const member = new Gate(
    { ...hub },
    { member: pending.id, email: pending.email },
    rpc(false, pending.id),
    async () => {
      throw Error("Unexpected SSH");
    },
  );
  member.sessions.set("a".repeat(64), Date.now() + 60000);
  for (const op of ["recoveryStatus", "recoverySave", "recoveryRemove"]) {
    const request = Readable.from([JSON.stringify({ op })]);
    request.method = "POST";
    request.headers = {
      origin,
      "x-hub-session": hub.token,
      cookie: "aimh=" + "a".repeat(64),
    };
    let status;
    await member.api(request, {
      writeHead(n) {
        status = n;
      },
      end() {},
    });
    assert.equal(status, 403);
  }
  assert(hub.canReceive());
  const controller = new AbortController();
  hub.runs.set("sample", { from: "PC", controller });
  assert.equal((await api({ op: "logout" }, r.cookie)).status, 200);
  assert(controller.signal.aborted);
  assert(!hub.canReceive());
  assert.equal((await api({ op: "list" }, r.cookie)).status, 403);
  assert.equal((await api({ op: "state" })).data.locked, true);
  assert.equal((await api({ op: "login", ...auth })).status, 200);
  const fresh = new Gate(hub, {}, rpc(true));
  assert(!hub.canReceive());
  assert.equal(fresh.email, auth.email);
  assert(!fresh.valid({ headers: { cookie: r.cookie } }));
});
