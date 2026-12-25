// The built installer on a Windows account of its own: no Node.js on the path,
// no way to the web, and nothing of this account is touched.
// Build first: ops/Package-Windows.ps1 and ops/Build-Setup.ps1. Then
// node tests/setup-exe.mjs [Cai-Hub-Windows.exe] [Hub.zip]
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { generateKeyPairSync, randomBytes, randomUUID, sign } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { leads, saveSession } from "../agent/keep.mjs";
import { seal, sha } from "../agent/update.mjs";
import { windows } from "./windows-fixture.mjs";

const exe = resolve(process.argv[2] || ".local/Cai-Hub-Windows.exe"), zip = resolve(process.argv[3] || ".local/AI-Memory-Hub-Windows.zip"),
  run = promisify(execFile), system = join(process.env.SystemRoot, "System32"), tar = join(system, "tar.exe");
const bytes = readFileSync(exe);
assert.equal(bytes.readUInt16LE(bytes.readUInt32LE(60) + 24 + 68), 2, "a program with a window, not a console");
// A link holds the long name of a folder, and the one of this account can be short.
process.env.TEMP = process.env.TMP = realpathSync.native(tmpdir());
const w = await windows();
let hub = join(w.dir, "Programs", "Hub Windows");
const dir = w.dir, home = join(dir, "AI-Memory-Hub", "finora"), program = join(hub, "Hub Windows.exe"),
  desktop = join(dir, "Màn hình chính"), menu = join(dir, "Microsoft/Windows/Start Menu/Programs"),
  env = { ...w.env, HUB_DESKTOP: desktop, Path: system, PATH: undefined };
delete env.PATH;
mkdirSync(desktop);
const start = (file, ...args) => run(file, args, { env, cwd: dir, windowsHide: true, timeout: 90000 }).then(() => 0, (e) => (assert.equal(typeof e.code, "number", e.message), e.code));
const until = async (what, found, tries = 150) => {
  for (let i = 0; ; i++) {
    const v = await found();
    if (v) return v;
    assert.ok(i < tries, "never: " + what);
    await delay(200);
  }
};
const opened = () => (existsSync(join(dir, "opened.txt")) ? readFileSync(join(dir, "opened.txt"), "utf8").trim().split("\n") : []);
// The Hubs of this test that run now: number and program.
const running = async () => {
  const { stdout } = await run("powershell.exe", ["-NoProfile", "-Command", "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($env:HUB,'OrdinalIgnoreCase') -and $_.CommandLine -match 'finora\\.mjs' } | ForEach-Object { $_.ProcessId }"], { env: { ...process.env, HUB: hub }, windowsHide: true });
  return stdout.trim().split(/\s+/).filter(Boolean).map(Number);
};
const entries = async () => (await run(join(system, "reg.exe"), ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall", "/s", "/f", hub, "/d"], { windowsHide: true, encoding: "buffer" }).then((r) => r.stdout.toString("latin1"), () => ""));
const at = (from = hub) => JSON.parse(readFileSync(join(from, "agent", "release.json"), "utf8")).at;
const wide = (file) => leads(file, program);

try {
  // 1. A new machine: one file, and the page to connect it opens.
  const began = Date.now();
  assert.equal(await start(exe, "--quiet"), 0);
  console.log("installed in", ((Date.now() - began) / 1000).toFixed(1), "s");
  const page = await until("the first page", () => opened()[0]);
  assert.match(page, /^http:\/\/127\.0\.0\.1:\d+\/#/);
  assert.match(await (await fetch(page.split("#")[0])).text(), /Kết nối máy này/);
  const [first, ...more] = await running();
  assert.ok(first && !more.length, "one Hub, with the Node.js of its own folder");
  for (const link of [join(menu, "Hub Windows.lnk"), join(desktop, "Hub Windows.lnk")]) assert.ok(wide(link), link);
  assert.ok(leads(join(desktop, "Hub Windows.lnk"), join(hub, "windows", "hub.ico")));
  assert.match(await entries(), /HubWindows-[0-9a-f]{8}[\s\S]*--uninstall/);
  assert.ok(existsSync(join(hub, "node", "node_modules", "npm", "bin", "npm-cli.js")));
  assert.match((await run(join(hub, "node", "node.exe"), [join(hub, "node", "node_modules", "npm", "bin", "npm-cli.js"), "--version"], { windowsHide: true })).stdout, /^\d+\.\d+/);
  // The icon, and the installer once more: the same Hub shows its page again.
  assert.equal(await start(program), 0);
  await until("the page again", () => opened().length === 2);
  assert.equal(await start(exe, "--quiet"), 0);
  await until("the page a third time", () => opened().length === 3);
  assert.deepEqual([await running(), new Set(opened()).size], [[first], 1]);
  console.log("PASS · new machine: one file, icons, entry in Windows, opened again without a second Hub");

  // 2. Not connected yet, so it goes at once and nothing is left.
  assert.equal(await start(program, "--uninstall", "--quiet"), 0);
  await until("everything gone", () => !existsSync(hub));
  assert.deepEqual([await running(), existsSync(join(menu, "Hub Windows.lnk")), readdirSync(desktop), await entries().then((x) => /HubWindows/.test(x))], [[], false, [], false]);
  console.log("PASS · removed: program, icons and entry");

  // 3. A machine that has the Hub from the ZIP, connected, in a folder of its own.
  const id = () => randomBytes(32).toString("hex"), key = generateKeyPairSync("rsa", { modulusLength: 2048 }), now = Date.now();
  const card = (at) => JSON.stringify({ at, key: key.publicKey.export({ type: "spki", format: "pem" }) });
  let release = null, data;
  w.site.answer = (a) => (a.op === "windowsRelease" ? [200, release || {}] : a.op === "windowsPackage" ? [200, data] : [200, { items: [], rows: [], cursor: 0 }]);
  mkdirSync(home, { recursive: true });
  saveSession(home, { id: randomUUID(), sid: randomUUID(), email: "chu@example.test", access: id(), vault: id() });
  const before = readFileSync(w.session), older = join(dir, "Hub cũ");
  mkdirSync(older);
  await run(tar, ["-xf", zip], { cwd: older });
  w.root = pathToFileURL(older + "/");
  const old = w.boot();
  await old.next();
  await until("it opens with Windows", () => existsSync(w.atSignIn));
  assert.equal(await start(exe, "--quiet"), 0);
  assert.equal((await old.gone)[0], 0);
  const [second] = await until("the installed Hub", async () => ((await running()).length === 1 ? running() : null));
  assert.deepEqual(readFileSync(w.session), before);
  await until("it opens with Windows from its new folder", () => {
    const script = readFileSync(w.atSignIn, "utf16le");
    return script.includes(join(hub, "node", "node.exe")) && !script.includes(older);
  });
  assert.ok(wide(join(menu, "Hub Windows.lnk")));
  assert.ok(existsSync(join(older, "package.json")), "the older folder is its owner's");
  console.log("PASS · over a Hub from the ZIP: taken over, still connected");

  // 4. It updates itself with the small package and keeps its Node.js.
  const next = join(dir, "next");
  mkdirSync(next);
  await run(tar, ["-xf", zip], { cwd: next });
  writeFileSync(join(next, "agent", "release.json"), card(now + 1000));
  await run(tar, ["-a", "-cf", join(dir, "next.zip"), "*"], { cwd: next });
  data = readFileSync(join(dir, "next.zip"));
  const r = { at: now + 1000, size: data.length, hash: sha(data) };
  release = { ...r, sign: sign("sha512", seal(r), key.privateKey).toString("base64") };
  process.kill(second);
  await until("the end of it", async () => !(await running()).length);
  writeFileSync(join(hub, "agent", "release.json"), card(now));
  assert.equal(await start(program), 0);
  await until("the update", () => at() === now + 1000, 300);
  await until("the word that it works", () => existsSync(join(home, "update", "up")), 300);
  const [third, ...rest] = await until("one Hub", async () => ((await running()).length === 1 ? running() : null));
  assert.ok(third && !rest.length && existsSync(program));
  // An installer from before that update leaves the newer files alone.
  assert.equal(await start(exe, "--quiet"), 0);
  assert.equal(at(), now + 1000);
  assert.deepEqual(await running(), [third]);
  console.log("PASS · updates itself, and an older installer does not undo it");

  // 5. While an AI works, the Hub stays. Afterwards it goes, and what is the owner's stays.
  process.kill(third);
  await until("the end of it", async () => !(await running()).length);
  const { pipe } = await import("../agent/keep.mjs");
  const mine = process.env.LOCALAPPDATA;
  process.env.LOCALAPPDATA = dir;
  const busy = createServer((c) => c.on("data", () => c.end("1")).on("error", () => {})).listen(pipe());
  process.env.LOCALAPPDATA = mine;
  assert.equal(await start(program, "--uninstall", "--quiet"), 3);
  assert.ok(existsSync(join(hub, "agent", "finora.mjs")) && existsSync(join(menu, "Hub Windows.lnk")));
  await new Promise((ok) => busy.close(ok));
  assert.equal(await start(program), 0);
  await until("the Hub", async () => (await running()).length === 1);
  writeFileSync(join(hub, "của tôi.txt"), "x");
  assert.equal(await start(program, "--uninstall", "--quiet"), 0);
  await until("the program gone", () => !existsSync(program) && !existsSync(join(hub, "node")));
  assert.deepEqual([await running(), readdirSync(hub), existsSync(w.atSignIn)], [[], ["của tôi.txt"], false]);
  assert.deepEqual(readFileSync(w.session), before);
  console.log("PASS · waits for an AI at work, then goes; sign-in and own files stay");

  // 6. The owner moved the Hub before. The installer follows, and C stays empty.
  const chosen = join(dir, "Ổ khác", "Hub Windows", "Chương trình");
  mkdirSync(join(chosen, ".."), { recursive: true });
  writeFileSync(join(home, "place.json"), JSON.stringify({ program: chosen }));
  hub = chosen;
  assert.equal(await start(exe, "--quiet"), 0);
  await until("the Hub in the chosen folder", async () => (await running()).length === 1);
  assert.deepEqual(readdirSync(join(dir, "Programs", "Hub Windows")), ["của tôi.txt"]);
  assert.ok(leads(join(menu, "Hub Windows.lnk"), join(chosen, "Hub Windows.exe")));
  assert.equal(await start(join(chosen, "Hub Windows.exe"), "--uninstall", "--quiet"), 0);
  await until("the program gone", () => !existsSync(chosen));
  console.log("PASS · installs where the owner moved the Hub to");
} finally {
  for (const p of await running().catch(() => [])) try { process.kill(p); } catch {}
  await delay(300);
  const key = /HKEY_CURRENT_USER\\[^\r\n]*HubWindows-[0-9a-f]{8}/.exec(await entries())?.[0];
  if (key) await run(join(system, "reg.exe"), ["delete", key, "/f"], { windowsHide: true });
  await w.end();
}
