// A paired Windows device that the user keeps: one pairing, until revoked.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";

const verifier = "1".repeat(64);
import { createPortal, digest } from "../enterprise/service.mjs";

const day = 86400000;
async function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), "keep-"));
  const vault = randomBytes(32),
    room = randomUUID();
  const portal = createPortal(dir, randomBytes(32), () => ({
    room: () => ({ id: room, hub: { log: { key: vault } } }),
    device: async () => ({ ok: true }),
    dispatch: async () => ({}),
    stop() {},
    close() {},
  }));
  t.after(() => {
    portal.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 6 });
  });
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const email = "owner@example.test",
    ticket = randomBytes(32).toString("hex"),
    proof = randomBytes(32).toString("hex");
  portal.bootstrap(email, digest(ticket));
  const enter = async (op, extra) => {
    const ctx = {
      ip: "127.0.0.1",
      setCookie(v) {
        this.cookie = v;
      },
    };
    ctx.sid = (await portal.act({ op, email, proof, ...extra }, ctx)).sid;
    return (op, a) => portal.act({ op, ...a }, ctx);
  };
  const first = await enter("activate", {
    ticket,
    wrapped: randomBytes(100).toString("base64"),
    pub: randomBytes(65).toString("base64"),
  });
  const pair = async (web, keep, name) => {
    const { code } = await web("hub", { data: { op: "pairWindows", challenge: digest(verifier) } });
    const s = await portal.device(
      { op: "enroll", code, verifier, keep, name },
      { ip: "127.0.0.1" },
    );
    return { ...s, ask: (a) => portal.device({ op: "sync", data: {}, ...a }, s) };
  };
  return { portal, first, enter, pair, proof, tick: (n) => t.mock.timers.tick(n) };
}
test("a kept device outlives 12 hours and stays while it is used", async (t) => {
  const { first, pair, enter, tick } = await setup(t);
  const kept = await pair(first, true),
    plain = await pair(first, undefined);
  tick(13 * 3600000);
  assert.deepEqual(await kept.ask(), { ok: true });
  await assert.rejects(plain.ask(), { status: 401 });
  // Used now and then for a year, it never asks again.
  for (let i = 0; i < 15; i++) {
    tick(25 * day);
    await kept.ask();
  }
  // Many sign-ins on the web must not push it out.
  let web;
  for (let i = 0; i < 14; i++) {
    tick(3600000);
    web = await enter("login");
  }
  await kept.ask();
  const { items } = await web("sessions");
  assert.ok(items.some((x) => x.id === kept.sid && x.until > Date.now()));
  tick(31 * day);
  await assert.rejects(kept.ask(), { status: 401 });
});
test("connecting a machine needs its own Hub, one use and the owner", async (t) => {
  const { portal, first, enter, tick, proof } = await setup(t);
  const ask = (web, extra) => web("hub", { data: { op: "pairWindows", challenge: digest(verifier), ...extra } });
  const enroll = (a) => portal.device({ op: "enroll", keep: true, ...a }, { ip: "127.0.0.1" });
  await assert.rejects(ask(first, { challenge: "x" }), { status: 400 });
  const { code } = await ask(first);
  // A stolen code is useless without the secret that stayed in the Hub.
  await assert.rejects(enroll({ code }), { status: 403 });
  await assert.rejects(enroll({ code, verifier: "2".repeat(64) }), { status: 403 });
  assert.ok((await enroll({ code, verifier })).access);
  await assert.rejects(enroll({ code, verifier }), { status: 403 });
  const late = await ask(first);
  tick(121000);
  await assert.rejects(enroll({ code: late.code, verifier }), { status: 403 });
  // A browser that stayed signed in for days asks for the password once.
  const web = await enter("login", { remember: true });
  tick(3 * day);
  await assert.rejects(ask(web), { status: 403, more: { confirm: true, needCode: false } });
  await assert.rejects(web("confirm", { proof: "3".repeat(64) }), { status: 403 });
  await assert.rejects(ask(web), { status: 403 });
  await web("confirm", { proof });
  const again = await ask(web);
  assert.ok((await enroll({ code: again.code, verifier })).access);
});
test("the list of sessions names every machine", async (t) => {
  const { first, enter, pair } = await setup(t);
  const a = await pair(first, true, "VĂN PHÒNG <b>"),
    old = await pair(first, true);
  const names = async (web) =>
    Object.fromEntries((await web("sessions")).items.map((x) => [x.id, x.name]));
  assert.deepEqual([(await names(first))[a.sid], (await names(first))[old.sid]], ["VĂN PHÒNG b", null]);
  // A PC that was connected before names were sent tells it with its pulse.
  await old.ask({ op: "hybrid", data: { op: "pulse", name: "LAPTOP" } });
  assert.equal((await names(first))[old.sid], "LAPTOP");
  await first("revoke", { id: old.sid });
  const web = await enter("login");
  assert.deepEqual(Object.values(await names(web)).filter(Boolean), ["VĂN PHÒNG b"]);
});
test("a kept device ends at once when revoked, signed out or after a new password", async (t) => {
  const { portal, first, pair } = await setup(t);
  const a = await pair(first, true),
    b = await pair(first, true),
    c = await pair(first, true);
  await first("revoke", { id: a.sid });
  await assert.rejects(a.ask(), { status: 401 });
  await portal.device({ op: "logout" }, b);
  await assert.rejects(b.ask(), { status: 401 });
  await c.ask();
  // Its key opens the device route only, never the website.
  await assert.rejects(
    portal.act({ op: "resume" }, { ip: "127.0.0.1", cookie: c.access, sid: c.sid }),
    { status: 401 },
  );
  await assert.rejects(
    portal.act({ op: "sessions" }, { ip: "127.0.0.1", cookie: "native:" + c.sid, sid: c.sid }),
    { status: 401 },
  );
});
test("the session on disk is encrypted by Windows, and the start-up entry outlives it", { skip: process.platform !== "win32" }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "keep-"));
  const before = process.env.APPDATA;
  process.env.APPDATA = dir;
  t.after(() => {
    process.env.APPDATA = before;
    rmSync(dir, { recursive: true, force: true });
  });
  const { dropSession, listInStart, loadSession, openAtSignIn, saveSession, stayClosed, root } =
    await import("../agent/keep.mjs");
  const s = {
    id: randomUUID(),
    sid: randomUUID(),
    email: "chủ@example.test",
    access: randomBytes(32).toString("hex"),
    vault: randomBytes(32).toString("hex"),
  };
  assert.equal(loadSession(dir), null);
  saveSession(dir, { ...s, extra: "ignored" });
  const file = join(dir, "session.dpapi"),
    raw = readFileSync(file, "utf8");
  for (const secret of [s.access, s.vault, s.sid])
    for (const text of [raw, Buffer.from(raw, "base64").toString("latin1")])
      assert.ok(!text.includes(secret));
  assert.deepEqual(loadSession(dir), s);
  openAtSignIn();
  const vbs = join(dir, "Microsoft/Windows/Start Menu/Programs/Startup/Finora Hub.vbs");
  const script = readFileSync(vbs, "utf16le");
  assert.ok(script.includes(root) && script.includes("--background"));
  assert.ok(!script.includes(s.access));
  // The entry in the Start menu, for a folder of an owner with a Vietnamese name,
  // and again after the folder has moved.
  const link = join(dir, "Microsoft/Windows/Start Menu/Programs/Hub Windows.lnk");
  for (const name of ["Võ Thanh Tuyền", "Đã chuyển đi (1)", "Đã chuyển đi", "Hub"]) {
    const from = join(realpathSync.native(dir), name), target = join(from, "Finora-Windows.cmd");
    mkdirSync(from);
    writeFileSync(target, "");
    listInStart(from);
    const at = statSync(link).mtimeMs;
    listInStart(from);
    assert.equal(statSync(link).mtimeMs, at, "written once");
    const seen = execFileSync("powershell.exe", ["-NoProfile", "-Command", "[Console]::OutputEncoding=[Text.Encoding]::UTF8; $l=(New-Object -ComObject Shell.Application).NameSpace((Split-Path $env:LINK)).ParseName((Split-Path $env:LINK -Leaf)).GetLink; $l.Path; $l.WorkingDirectory"], { env: { ...process.env, LINK: link.replaceAll("/", "\\") }, encoding: "utf8" });
    assert.deepEqual(seen.trim().split(/\r?\n/), [target, from]);
  }
  // An ended session leaves the disk. At the next sign-in the Hub still opens and asks.
  dropSession(dir);
  assert.ok(!existsSync(file) && existsSync(vbs));
  assert.equal(loadSession(dir), null);
  stayClosed();
  stayClosed();
  assert.ok(!existsSync(vbs));
});
