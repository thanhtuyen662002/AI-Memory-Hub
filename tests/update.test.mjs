// Hub Windows updates itself: which package it takes, when, and the way back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { createServer, request } from "node:http";
import { generateKeyPairSync, sign } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { awake, genuine, seal, sha, Update } from "../agent/update.mjs";

const pem = (k) => k.export({ type: "spki", format: "pem" });
const keys = { rsa: generateKeyPairSync("rsa", { modulusLength: 2048 }), ed25519: generateKeyPairSync("ed25519") };
const signed = (r, { privateKey }) => ({ ...r, sign: sign(privateKey.asymmetricKeyType === "rsa" ? "sha512" : null, seal(r), privateKey).toString("base64") });

test("only a package signed with the key of the installed one is genuine", () => {
  for (const pair of Object.values(keys)) {
    const r = signed({ at: 2, size: 10, hash: sha("a") }, pair), key = pem(pair.publicKey);
    assert.ok(genuine(r, key));
    for (const change of [{ at: 3 }, { size: 11 }, { hash: sha("b") }, { sign: "" }, { sign: undefined }, { size: 4e7 }, { at: "2" }])
      assert.equal(genuine({ ...r, ...change }, key), false, JSON.stringify(change));
  }
  assert.equal(genuine(signed({ at: 2, size: 10, hash: sha("a") }, keys.rsa), pem(keys.ed25519.publicKey)), false);
  assert.equal(genuine({}, "no key"), false);
});

// A small program in the place of the Hub. It ends well when all is there.
function place(t, { by = keys.rsa, check = "process.exit(0)" } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "hub-update-")), root = join(dir, "Hub của tôi"), next = join(dir, "next"), key = pem(keys.rsa.publicKey);
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  const write = (at, files) => {
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(join(at, name, ".."), { recursive: true });
      writeFileSync(join(at, name), text);
    }
  };
  write(root, { "agent/release.json": JSON.stringify({ at: 1, key }), "agent/finora.mjs": "old", "mine.txt": "của tôi" });
  write(next, { "agent/release.json": JSON.stringify({ at: 2, key }), "agent/finora.mjs": check, "agent/more.mjs": "new" });
  execFileSync(join(process.env.SystemRoot, "System32", "tar.exe"), ["-a", "-cf", join(dir, "next.zip"), "agent"], { cwd: next });
  const data = readFileSync(join(dir, "next.zip")), w = { data, loads: 0, asks: 0, starts: 0, killed: 0, busy: false, comes: true, held: [] };
  w.offer = signed({ at: 2, size: data.length, hash: sha(data) }, by);
  const make = () => {
    const u = new Update(root, join(dir, "home"), {
      ask: async () => (w.asks++, w.offer), load: async () => (w.loads++, w.data), busy: () => w.busy, hold: (on) => w.held.push(on),
      start: () => (w.starts++, w.comes && setTimeout(() => w.comes(u) ?? u.give(), 50), {}), end: async (child) => void (child && w.killed++), wait: 800,
    });
    return u;
  };
  w.comes = () => {};
  return Object.assign(w, { root, dir, write, home: join(dir, "home", "update"), make, has: (name) => (existsSync(join(root, name)) ? readFileSync(join(root, name), "utf8") : null) });
}
const skip = process.platform !== "win32";

test("it takes the new release when nobody works, and keeps what is not its own", { skip }, async (t) => {
  const w = place(t), u = w.make();
  assert.equal(u.describe().at,1);assert.equal(u.describe().phase,"idle");assert.equal(u.describe().issue,"");
  w.busy = true;
  await u.tick(0);
  assert.deepEqual([w.loads, w.starts, w.has("agent/finora.mjs")], [1, 0, "old"]);
  // Not asked again at once, and not loaded twice.
  w.busy = false;
  await u.tick(30000);
  assert.equal(w.starts, 0);
  await u.tick(60000);
  assert.deepEqual([w.loads, w.starts, w.killed], [1, 1, 0]);
  assert.deepEqual([w.has("agent/finora.mjs"), w.has("agent/more.mjs"), w.has("mine.txt"), u.issue], ["process.exit(0)", "new", "của tôi", ""]);
  // The Hub that runs now is this release already.
  const after = w.make();
  await after.tick();
  assert.deepEqual([after.describe().at, w.loads, w.starts], [2, 1, 1]);
});

test("a new Hub that does not come, does not load or is not signed leaves the old one as it was", { skip }, async (t) => {
  const same = (w) => assert.deepEqual([w.has("agent/finora.mjs"), w.has("agent/more.mjs"), w.has("mine.txt"), JSON.parse(w.has("agent/release.json")).at], ["old", null, "của tôi", 1]);
  for (const [options, change, starts, words] of [
    [{}, { comes: null }, 1, /giữ bản đang dùng/],
    [{ check: "process.exit(1)" }, {}, 0, /giữ bản đang dùng/],
    [{ by: keys.ed25519 }, {}, 0, /chữ ký/],
    // Cut on its way: explain the mismatch and retry later.
    [{}, { data: Buffer.from("half") }, 0, /không khớp chữ ký/],
  ]) {
    const w = Object.assign(place(t, options), change), u = w.make();
    await u.tick(0);
    assert.deepEqual([w.starts, w.killed], [starts, starts]);
    assert.match(u.issue, words);
    same(w);
    assert.notEqual(w.held.at(-1), true);
    // A release that failed is not tried for ever, also not after a restart.
    const { loads } = w;
    await u.tick(9e6);
    const again = w.make();
    await again.tick();
    assert.equal(w.loads, loads + (change.data ? 2 : 0));
    if (!options.by) assert.match(again.issue, words);
  }
});

test("a folder with the source, an older release and no network change nothing", { skip }, async (t) => {
  const w = place(t);
  w.offer = signed({ at: 1, size: w.data.length, hash: sha(w.data) }, keys.rsa);
  await w.make().tick();
  assert.deepEqual([w.asks, w.loads], [1, 0]);
  const lost = w.make();
  lost.ask = async () => { throw Error("offline"); };
  await lost.tick();
  assert.match(lost.issue,/Chưa kiểm tra/);
  rmSync(join(w.root, "agent", "release.json"));
  const source = w.make();
  await source.tick();
  assert.deepEqual([w.asks, source.describe()], [1, null]);
});

test("a line that breaks is tried again soon, then less often, and the owner sees why", { skip }, async (t) => {
  const w = place(t), u = w.make(), { ask, load } = u, minute = 60000, lost = async () => { throw Error("offline"); };
  // The website does not answer: after 1, 2, 4 minutes and so on, at most five minutes.
  u.ask = async () => (w.asks++, lost());
  let now = 0;
  for (const wait of [1, 2, 4, 5, 5, 5, 5, 5]) {
    await u.tick(now);
    assert.deepEqual([u.next - now, u.issue], [wait * minute, "Chưa kiểm tra được bản cập nhật. Hub sẽ tự thử lại."]);
    await u.tick(u.next - 1);
    now = u.next;
  }
  assert.equal(w.asks, 8);
  // There is a newer one, but it does not arrive.
  u.ask = ask;
  u.load = lost;
  for (let i = 0; i < 2; i++) {
    await u.tick(now);
    assert.match(u.issue, /mạng chập chờn/);
    assert.deepEqual([w.starts, existsSync(join(w.home, "failed.json")), u.next <= now + 5 * minute], [0, false, true]);
    now = u.next;
  }
  u.load = load;
  await u.tick(now);
  assert.deepEqual([u.issue, u.misses, w.starts, w.has("agent/more.mjs")], ["", 0, 1, "new"]);
});

test("an answer that falls silent in the middle is given up, a slow one is not", async (t) => {
  let silent = true;
  const server = createServer(async (req, res) => {
    res.writeHead(200, { "Content-Length": 6 });
    for (const part of ["a", "b", "c", "d", "e", "f"]) {
      res.write(part);
      if (silent) return;
      await delay(100);
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => (server.closeAllConnections(), server.close()));
  const get = () => new Promise((ok, no) => {
    const req = request({ host: "127.0.0.1", port: server.address().port }, (res) => {
      let text = "";
      res.on("data", (d) => (text += d)).on("error", no).on("end", () => ok(text));
    });
    awake(req.on("error", no), 300);
    req.end();
  });
  await assert.rejects(get());
  silent = false;
  assert.equal(await get(), "abcdef");
});

test("somebody who begins to work at the last moment is not disturbed, and it comes a minute later", { skip }, async (t) => {
  const w = place(t), u = w.make();
  w.comes = () => void (w.busy = true);
  await u.tick(0);
  assert.deepEqual([w.starts, w.killed, u.issue, w.held], [1, 1, "", [true, false]]);
  assert.equal(w.has("agent/finora.mjs"), "old");
  w.busy = false;
  w.comes = () => {};
  await u.tick(60000);
  assert.deepEqual([w.loads, w.starts, w.has("agent/finora.mjs")], [1, 2, "process.exit(0)"]);
  // Outside of the wait nobody takes the place of a Hub that is changing its files.
  const v = place(t).make();
  assert.equal(v.give(), true);
  v.working = true;
  assert.equal(v.give(), false);
});

test("a file that another program holds is no reason to give the release up", { skip, timeout: 30000 }, async (t) => {
  const w = place(t), u = w.make(), file = join(w.root, "agent", "finora.mjs");
  // PowerShell opens it so that nobody may write it or take it away.
  const holder = spawn("powershell.exe", ["-NoProfile", "-Command", "$f=[IO.File]::Open($env:HELD,'Open','Read','Read');'held';$null=[Console]::In.ReadLine()"], { env: { ...process.env, HELD: file }, windowsHide: true });
  await once(holder.stdout, "data");
  await u.tick(0);
  assert.match(u.issue, /Hub tự thử lại/);
  assert.deepEqual([w.starts, w.has("agent/finora.mjs"), w.has("agent/more.mjs"), w.has("agent/finora.mjs.new"), w.held.at(-1)], [0, "old", null, null, false]);
  holder.stdin.end("\n");
  await once(holder, "exit");
  await u.tick(3600000);
  assert.deepEqual([w.starts, w.has("agent/finora.mjs")], [1, "process.exit(0)"]);
});

test("a new Hub that takes over and then breaks is replaced by the old one", { skip, timeout: 30000 }, async (t) => {
  for (const [name, code, back] of [
    ["breaks", `writeFileSync(home + "/given", ""); process.exit(1);`, true],
    ["hangs", `writeFileSync(home + "/given", ""); setInterval(() => {}, 1000);`, true],
    ["works", `writeFileSync(home + "/given", ""); writeFileSync(home + "/up", ""); setTimeout(() => {}, 300);`, false],
    // It never took over, so the old Hub is there and cleans up.
    ["refused", `process.exit(0);`, false],
  ]) {
    const w = place(t), { home, root } = w, start = `import { writeFileSync } from "node:fs"; const home = ${JSON.stringify(home)}; `;
    const old = start + `writeFileSync(home + "/old-runs", "");`;
    const card = (at) => JSON.stringify({ at, key: "k" });
    w.write(join(home, "old"), { "agent/finora.mjs": old, "agent/release.json": card(1) });
    for (const file of ["relay.mjs", "update.mjs"]) cpSync(join("agent", file), join(home, "old", "agent", file));
    for (const at of [join(home, "new"), root]) w.write(at, { "agent/finora.mjs": start + code, "agent/more.mjs": "new", "agent/release.json": card(2) });
    const watch = spawn(process.execPath, [join(home, "old", "agent", "relay.mjs"), root, "2000"], { windowsHide: true, stdio: "inherit" });
    await once(watch, "exit");
    assert.deepEqual([w.has("agent/finora.mjs") === old, w.has("agent/more.mjs") === null, JSON.parse(w.has("agent/release.json")).at], [back, back, back ? 1 : 2], name);
    for (let i = 0; back && !existsSync(join(home, "old-runs")); i++) {
      assert.ok(i < 100, name);
      await new Promise((ok) => setTimeout(ok, 50));
    }
    assert.equal(existsSync(join(home, "failed.json")), back, name);
  }
});
test("5-minute checks, manual bypass, concurrent clicks and busy deferral", {skip}, async t=>{
  const w=place(t);
  w.write(w.root,{"package.json":JSON.stringify({version:"2.2.0"})});
  const u=w.make(),next=w.offer;
  w.offer={at:1};
  await u.tick(0);
  assert.equal(u.describe().version,"2.2.0");
  assert.equal(u.next,300000);
  await u.tick(299999);assert.equal(w.asks,1);
  await u.tick(300000);assert.equal(w.asks,2);
  w.offer=next;w.busy=true;
  assert.ok(u.checkNow());
  assert.equal(u.checkNow(),false);
  await u.tick(Date.now()+600000);
  for(let i=0;u.working&&i<200;i++)await delay(25);
  assert.equal(u.describe().phase,"waiting");
  assert.equal(u.describe().latestAt,2);
  assert.equal(w.loads,1);
  assert.equal(w.starts,0);
  w.busy=false;
  await u.tick(u.next);
  assert.equal(w.loads,1);assert.equal(w.starts,1);
});
