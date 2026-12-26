import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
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
  keepOnDevice,
  openOnDevice,
} from "../enterprise/crypto.mjs";
function fixture(t) {
  // The people whose open AI sessions were told to end.
  const rested = [];
  const dir = mkdtempSync(join(tmpdir(), "web-test-")),
    db = createPortal(dir, randomBytes(32), () => ({ rest: (who) => rested.push(who), stop() {}, close() {} }));
  const ticket = randomBytes(32).toString("hex"),
    email = "admin@example.test";
  db.bootstrap(email, digest(ticket));
  const ctx = {
    ip: "127.0.0.1",
    setCookie(v, seconds) {
      this.cookie = v;
      this.seconds = seconds;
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
    rested,
    act: (op, a = {}) => db.act({ op, ...a }, ctx),
  };
}
test("invitation activated once, MFA replay, roles, encrypted versions, isolation, revocation", async (t) => {
  const { ctx, db, dir, email, ticket, act, rested } = fixture(t);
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
  // Who knows the password hears why. Everyone else hears what a wrong password gets.
  const enter = (proof) => db.act({ op: "login", email: target, proof }, { ...other, sid: "" });
  await assert.rejects(enter(args.proof), /đang bị khóa/);
  await assert.rejects(enter("0".repeat(64)), { message: "Email hoặc mật khẩu chưa đúng." });
  await act("unblock", { email: target });
  await assert.rejects(db.act({ op: "sessions" }, other), { status: 401 });
  assert.deepEqual(rested.splice(0), [target]);
  await assert.rejects(act("login", { email, proof, code: "0".repeat(32) }), { status: 403, message: /^Mã khôi phục/ });
  const recovered = await act("login", { email, proof, code: rescue });
  assert.equal(recovered.mfa, false);
  assert.deepEqual(rested.splice(0), [email]);
  ctx.sid = recovered.sid;
  const update = await changePassword(
    "test-only password",
    "new test only password",
    recovered,
    salt,
  );
  await act("password", update);
  assert.deepEqual(rested.splice(0), [email]);
  await assert.rejects(act("sessions"), { status: 401 });
  await assert.rejects(act("login", { email, proof }), { status: 403 });
  const next = await derive("new test only password", update.salt, email);
  const login = await act("login", { email, proof: next.proof });
  const opened = await unlock(next.wrap, login);
  assert.equal(await read(opened.vault, ["record", email, id, 1], body), text);
  // Signing in is no reason.
  assert.deepEqual(rested, []);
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
test("a remembered device reopens while it is used and ends after 30 idle days, sign-out, revocation or a new password", async (t) => {
  const { ctx, db, dir, email, ticket, act } = fixture(t);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const day = 86400000,
    password = "test-only password";
  const { salt } = await act("invitation", { ticket });
  const { proof, wrap } = await derive(password, salt, email);
  const first = await act("activate", { ticket, email, proof, ...(await createVault(wrap, email)) });
  ctx.sid = first.sid;
  assert.equal(first.device, undefined);
  assert.equal(ctx.seconds, undefined);
  await assert.rejects(act("resume"), { status: 401 });
  const login = async (remember = true) => {
    const c = { ip: "127.0.0.1", setCookie: ctx.setCookie };
    const user = await db.act({ op: "login", email, proof, remember }, c);
    c.sid = user.sid;
    return { c, user, act: (op, a) => db.act({ op, ...a }, c) };
  };
  const pc = await login(),
    laptop = await login();
  assert.equal(pc.c.seconds, 30 * 86400);
  const body = await keepOnDevice(wrap, pc.user);
  const note = await seal((await unlock(wrap, pc.user)).vault, ["x"], "ghi chú");
  // Another device's key, and the database alone, cannot open the saved copy.
  await assert.rejects(openOnDevice(body, { ...pc.user, device: laptop.user.device }));
  await db.snapshot();
  const file = readFileSync(join(dir, readdirSync(dir).find((x) => x.endsWith(".sqlite"))));
  assert(!file.includes(pc.user.device) && !file.includes(body));
  // Idle for days, well past the usual 30 minutes and 12 hours.
  t.mock.timers.tick(20 * day);
  await assert.rejects(act("sessions"), { status: 401 });
  const { cookie } = pc.c;
  pc.c.seconds = 0;
  const again = await pc.act("resume");
  // The 30 days start again, on the server and in the browser.
  assert.deepEqual([pc.c.cookie, pc.c.seconds], [cookie, 30 * 86400]);
  const { vault } = await openOnDevice(body, again);
  assert.equal(await read(vault, ["x"], note), "ghi chú");
  // Sensitive actions still need the password again.
  await assert.rejects(pc.act("setup"), { status: 403, more: { confirm: true, needCode: false } });
  // A plain sign-in elsewhere clears old sessions but not remembered ones.
  const plain = await login(false);
  const { items } = await pc.act("sessions");
  assert.deepEqual(items.map((x) => !!x.until).sort(), [false, true, true]);
  assert(!JSON.stringify(items).includes(again.device));
  // The cookie alone or the session id alone opens nothing.
  await assert.rejects(db.act({ op: "resume" }, { ...pc.c, sid: laptop.c.sid }), { status: 401 });
  await assert.rejects(db.act({ op: "resume" }, { ...pc.c, cookie: "" }), { status: 401 });
  await pc.act("revoke", { id: laptop.c.sid });
  await assert.rejects(laptop.act("resume"), { status: 401 });
  await plain.act("logout");
  t.mock.timers.tick(29 * day);
  await pc.act("resume");
  t.mock.timers.tick(30 * day + 1000);
  await assert.rejects(pc.act("resume"), { status: 401 });
  const next = await login(),
    other = await login();
  await next.act("logout");
  await assert.rejects(next.act("resume"), { status: 401 });
  await other.act("password", await changePassword(password, "new test only password", other.user, salt));
  await assert.rejects(other.act("resume"), { status: 401 });
});
test("the password is given again in place, with a code when two-step is on", async (t) => {
  const { ctx, email, ticket, act } = fixture(t);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const later = () => t.mock.timers.tick(16 * 60000);
  const { salt } = await act("invitation", { ticket });
  const { proof, wrap } = await derive("test-only password", salt, email);
  ctx.sid = (await act("activate", { ticket, email, proof, ...(await createVault(wrap, email)) })).sid;
  later();
  const wrong = "0".repeat(64);
  await assert.rejects(act("setup"), { status: 403, more: { confirm: true, needCode: false } });
  await assert.rejects(act("confirm", { proof: wrong }), { status: 403 });
  await assert.rejects(act("setup"), { status: 403 });
  assert.deepEqual(await act("confirm", { proof }), {});
  const totp = new TOTP({ secret: (await act("setup")).secret });
  const { rescue } = await act("confirm", { code: totp.generate() });
  assert.equal((await act("sessions")).mfa, true);
  later();
  // Changing the recovery code or turning the second step off needs both again.
  for (const op of ["rescue", "mfaOff"])
    await assert.rejects(act(op), { status: 403, more: { confirm: true, needCode: true } });
  await assert.rejects(act("confirm", { proof }), { status: 403 });
  await assert.rejects(act("confirm", { proof, code: rescue }), { status: 403 });
  const code = totp.generate();
  await act("confirm", { proof, code });
  await assert.rejects(act("confirm", { proof, code }), { status: 403 });
  const fresh = await act("rescue");
  await assert.rejects(act("login", { email, proof, code: rescue }), { status: 403 });
  const { events } = await act("admin");
  assert.deepEqual(
    events.slice(0, 4).map((x) => x.event),
    ["Tạo mã khôi phục mới", "Xác nhận mật khẩu", "Bật xác minh hai bước", "Xác nhận mật khẩu"],
  );
  const back = await act("login", { email, proof, code: fresh.rescue });
  assert.deepEqual([back.rescued, back.mfa], [true, false]);
  ctx.sid = back.sid;
  const again = new TOTP({ secret: (await act("setup")).secret });
  await act("confirm", { code: again.generate() });
  await assert.rejects(act("setup"), { status: 409 });
  await act("mfaOff");
  assert.equal((await act("sessions")).mfa, false);
  assert.equal((await act("login", { email, proof })).rescued, false);
  // Guessing is as slow as at the sign-in page.
  ctx.sid = (await act("login", { email, proof })).sid;
  for (let i = 0; i < 10; i++) await assert.rejects(act("confirm", { proof: wrong }), { status: 403 });
  await assert.rejects(act("confirm", { proof }), { status: 429 });
});
test("one answer can go to thousands of suggestions, other operations stay small", async (t) => {
  const { dir } = fixture(t), origin = "https://memory.example.test", asked = [];
  for (const name of ["index.html", "app.css", "app.js", "theme.js", "inter.woff2", "viet.woff2"]) writeFileSync(join(dir, name), "test");
  const s = web({ authenticated() {}, act: (a) => (asked.push(a.data.op), { ok: true }) }, dir, origin);
  s.listen(0, "127.0.0.1");
  await once(s, "listening");
  t.after(() => {
    s.closeAllConnections();
    s.close();
  });
  s.prependListener("request", (r) => (r.headers.host = new URL(origin).host));
  const ids = Array.from({ length: 3000 }, () => randomUUID());
  const post = async (op) =>
    (await fetch("http://127.0.0.1:" + s.address().port + "/v1", {
      method: "POST",
      headers: { origin, "content-type": "application/json", "x-finora": "1" },
      body: JSON.stringify({ op: "hub", data: { op, project: "A", ids, use: false } }),
    })).status;
  assert.deepEqual([await post("note"), await post("rename"), asked], [200, 413, ["note"]]);
});
test("public boundary requires exact host, origin and JSON and excludes Windows APIs", async (t) => {
  const { db, dir, ctx, email, ticket, act } = fixture(t);
  for (const name of ["app.css", "app.js", "theme.js", "inter.woff2", "viet.woff2"])
    writeFileSync(join(dir, name), "test");
  writeFileSync(join(dir, "index.html"), '<meta name="build" content="abc123" /><script data-app="/app.js">let own = 1;</script>');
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
  // The page is always fresh. Its files travel compressed, and only once.
  assert.equal(res.headers.get("etag"), null);
  const file = (path, h) => fetch(url + path, { headers: h });
  const packed = await file("/app.js", { "accept-encoding": "br" }),
    tag = packed.headers.get("etag");
  assert.equal(packed.headers.get("content-encoding"), "br");
  assert.equal(await packed.text(), "test");
  assert.equal((await file("/app.js", { "accept-encoding": "gzip" })).headers.get("content-encoding"), null);
  assert.match(packed.headers.get("cache-control"), /no-cache/);
  assert.equal((await file("/app.js", { "if-none-match": tag })).status, 304);
  assert.equal((await file("/app.js", { "if-none-match": 'W/"old"' })).status, 200);
  // Asked for by its content it is kept for good. Another release or another word gets no such answer.
  const mark = tag.slice(3, -1), kept = async (query) => (await file("/app.js" + query)).headers.get("cache-control");
  assert.match(await kept("?v=" + mark), /^private, max-age=31536000, immutable$/);
  assert.match(await kept("?v=" + "0".repeat(24)), /no-cache/);
  for (const query of ["?v=1", "?x=" + mark, "?v=" + mark + "&a=1"]) assert.equal((await file("/app.js" + query)).status, 404);
  // Only the script that came with the page may run in it.
  const rule = res.headers.get("content-security-policy").match(/script-src ([^;]*);/)[1];
  assert.equal(rule, "'self' 'sha256-" + createHash("sha256").update("let own = 1;").digest("base64") + "'");
  assert.match((await file("/inter.woff2")).headers.get("cache-control"), /max-age/);
  // Every answer names the release, and none with private text is compressed.
  const answer = await post({ "accept-encoding": "br" });
  assert.deepEqual([answer.headers.get("x-build"), answer.headers.get("content-encoding")], ["abc123", null]);
  // A file to install needs a session, and says so when the release has none.
  const { salt } = await act("invitation", { ticket });
  const { proof, wrap } = await derive("test-only password", salt, email);
  const { sid } = await act("activate", { ticket, email, proof, ...(await createVault(wrap, email)) });
  const mine = { cookie: "__Host-finora=" + ctx.cookie, "x-tab": sid };
  const missing = await post(mine, "windowsPackage");
  assert.equal(missing.status, 503);
  assert.match((await missing.json()).error, /Finora-Windows\.zip/);
  writeFileSync(join(dir, "Finora-Windows.zip"), "package");
  const got = await post(mine, "windowsPackage");
  assert.deepEqual([got.status, got.headers.get("content-length"), await got.text()], [200, "7", "package"]);
  writeFileSync(join(dir, "Cai-Hub-Windows.exe"), "x".repeat(200000));
  const setup = await post(mine, "windowsInstaller");
  assert.deepEqual([setup.headers.get("content-length"), setup.headers.get("content-disposition"), (await setup.text()).length], ["200000", "attachment; filename=Cai-Hub-Windows.exe", 200000]);
  assert.equal((await post({}, "windowsInstaller")).status, 401);
  // A connected PC gets the package and its mark. Nobody else does.
  const device = (op, h = {}) => fetch(url + "/device", { method: "POST", headers: { "content-type": "application/json", "x-finora": "1", ...h }, body: JSON.stringify({ op }) });
  for (const op of ["windowsRelease", "windowsPackage", "windowsSearch"]) {
    assert.equal((await device(op)).status, 401);
    assert.equal((await device(op, { "x-tab": sid, authorization: "Device " + "0".repeat(64) })).status, 401);
  }
});
