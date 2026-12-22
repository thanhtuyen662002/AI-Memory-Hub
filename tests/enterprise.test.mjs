import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import {
  mkdtempSync,
  rmSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { TOTP } from "otpauth";
import { createPortal, digest } from "../enterprise/service.mjs";
import { web } from "../enterprise/http.mjs";
import {
  derive,
  createVault,
  unlock,
  seal,
  read,
  changePassword,
} from "../enterprise/crypto.mjs";
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "web-test-")),
    db = createPortal(dir, randomBytes(32));
  const ticket = randomBytes(32).toString("hex"),
    email = "admin@example.test";
  db.bootstrap(email, digest(ticket));
  const ctx = {
    ip: "127.0.0.1",
    setCookie(v) {
      this.cookie = v;
    },
  };
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
  });
  return {
    db,
    ctx,
    dir,
    email,
    ticket,
    act: (op, a = {}) => db.act({ op, ...a }, ctx),
  };
}
test("invitation activated once, MFA replay, roles, encrypted versions, isolation, revocation", async (t) => {
  const { ctx, db, dir, email, ticket, act } = fixture(t);
  const { salt } = await act("invitation", { ticket });
  const { proof, wrap } = await derive("test-only password", salt, email);
  const args = { ticket, email, proof, ...(await createVault(wrap, email)) };
  const results = await Promise.allSettled([
    act("activate", args),
    act("activate", args),
  ]);
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  const user = results.find((x) => x.status === "fulfilled").value;
  ctx.sid = user.sid;
  await assert.rejects(act("invitation", { ticket }), { status: 403 });
  await assert.rejects(act("admin"), { status: 403 });
  const { secret } = await act("setup");
  const totp = new TOTP({ secret });
  const code = totp.generate();
  const { rescue } = await act("confirm", { code });
  await assert.rejects(act("login", { email, proof, code }), { status: 403 });
  const target = "other@example.test";
  const invite = await act("invite", { email: target, team: "Other" });
  const other = { ...ctx, cookie: "", sid: "" };
  const r = await db.act(
    { ...args, email: target, ...invite, op: "activate" },
    other,
  );
  other.sid = r.sid;
  await assert.rejects(
    db.act({ op: "invite", email: "n@example.test", team: "x" }, other),
    { status: 403 },
  );
  const id = randomUUID(),
    { vault } = await unlock(wrap, user);
  const text = "SAMPLE PRIVATE TEXT";
  const body = await seal(vault, ["record", email, id, 1], text);
  await act("write", { id, rev: 1, body });
  await act("write", { id, rev: 1, body });
  await assert.rejects(
    act("write", { id, rev: 1, body: await seal(vault, [], text) }),
    { status: 409 },
  );
  assert.equal((await act("sync", { after: 0 })).items.length, 1);
  await assert.rejects(read(vault, ["record", email, id, 2], body));
  assert.equal(
    (await db.act({ op: "sync", after: 0, email }, other)).items.length,
    0,
  );
  await assert.rejects(
    act("share", { id, email: target, pub: args.pub, body }),
    { status: 403 },
  );
  await act("block", { email: target });
  await assert.rejects(db.act({ op: "sessions" }, other), { status: 401 });
  await act("unblock", { email: target });
  await assert.rejects(db.act({ op: "sessions" }, other), { status: 401 });
  const recovered = await act("login", { email, proof, code: rescue });
  assert.equal(recovered.mfa, false);
  ctx.sid = recovered.sid;
  const update = await changePassword(
    "test-only password",
    "new test only password",
    recovered,
    salt,
  );
  await act("password", update);
  await assert.rejects(act("sessions"), { status: 401 });
  await assert.rejects(act("login", { email, proof }), { status: 403 });
  const next = await derive("new test only password", update.salt, email);
  const login = await act("login", { email, proof: next.proof });
  const opened = await unlock(next.wrap, login);
  assert.equal(await read(opened.vault, ["record", email, id, 1], body), text);
  await db.snapshot();
  const backup = readFileSync(
    join(
      dir,
      readdirSync(dir).find((x) => x.endsWith(".sqlite")),
    ),
  );
  for (const s of [text, secret, rescue, proof, ticket])
    assert.equal(backup.includes(s), false);
});
test("public boundary requires exact host, origin and JSON and excludes Windows APIs", async (t) => {
  const { db, dir } = fixture(t);
  for (const name of [
    "index.html",
    "app.css",
    "app.js",
    "inter.woff2",
    "viet.woff2",
  ])
    writeFileSync(join(dir, name), "test");
  const origin = "https://memory.finora.io.vn";
  const s = web(db, dir, origin);
  s.listen(0, "127.0.0.1");
  await once(s, "listening");
  t.after(() => {
    s.closeAllConnections();
    s.close();
  });
  const url = "http://127.0.0.1:" + s.address().port;
  s.prependListener("request", (r) => {
    if (!r.headers["x-bad"]) r.headers.host = new URL(origin).host;
  });
  const post = (h = {},op="salt") =>
    fetch(url + "/v1", {
      method: "POST",
      headers: {
        origin,
        "content-type": "application/json",
        "x-finora": "1",
        ...h,
      },
      body: JSON.stringify({ op, email: "test@example.test" }),
    });
  assert.equal((await post()).status, 200);
  assert.equal((await post({},"codexInstaller")).status,401);
  for (const bad of [
    { origin: "https://other.example.test" },
    { "content-type": "text/plain" },
    { "x-finora": "" },
    { "x-bad": "1" },
  ])
    assert.equal((await post(bad)).status, 403);
  for (const path of [
    "/api/account",
    "/api/hybrid",
    "/hub/action",
    "/server.mjs",
    "/Finora-Codex.exe",
    "/v1",
  ])
    assert.equal((await fetch(url + path)).status, 404);
  const res = await fetch(url);
  assert.match(
    res.headers.get("content-security-policy"),
    /frame-ancestors 'none'/,
  );
  assert.match(res.headers.get("cache-control"), /no-store/);
});
