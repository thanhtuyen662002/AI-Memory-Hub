import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import { Log, secret } from "../agent/log.mjs";
import { Ledger } from "../server/ledger.mjs";
import { pack, unpack } from "../agent/transfer.mjs";
import { recover } from "../agent/recover.mjs";
import { execFileSync, spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
test("The personal server gets every file that server/ needs", () => {
  const packed = readFileSync("ops/Deploy.ps1", "utf8").match(/^tar\.exe -czf \$bundle (.+)/m)[1].trim().split(" ");
  // Grows while it is read, until no import leads to another file.
  const needed = new Set(readdirSync("server").map((name) => "server/" + name));
  for (const path of needed)
    for (const [, to] of readFileSync(path, "utf8").matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["'](\.[^"']+)["']/g))
      needed.add(posix.join(posix.dirname(path), to));
  assert(needed.has("agent/log.mjs"));
  assert.deepEqual([...needed].filter((path) => !packed.some((p) => path === p || path.startsWith(p + "/"))), []);
});

test("The website has a stand-in for everything it leaves out of the Hub", async () => {
  const out = readFileSync("enterprise/build.mjs", "utf8").match(/filter: \/\^\\\.\\\/\(([\w|]+)\)/)[1].split("|"), there = await import("../enterprise/desktop-disabled.mjs");
  const asked = ["hub", "hybrid"].flatMap((name) =>
    [...readFileSync("agent/" + name + ".mjs", "utf8").matchAll(/^import \{([^}]+)\} from "\.\/(\w+)\.mjs"/gm)]
      .filter((m) => out.includes(m[2]))
      .flatMap((m) => m[1].split(",").map((w) => w.trim().split(" as ")[0]).filter(Boolean)));
  assert(asked.includes("run") && asked.includes("replaceFile"));
  assert.deepEqual(asked.filter((name) => !(name in there)), []);
});
test("The first set-up knows the website by the title it has", () => {
  const [, title] = readFileSync("ops/web/open-admin.mjs", "utf8").match(/ title = "([^"]+)"/);
  assert(readFileSync("enterprise/index.html", "utf8").includes("<title>" + title + "</title>"));
});

// The one that comes with Git. The one of Windows itself would start Linux.
const bash = process.platform === "win32" ? join(process.env.ProgramFiles || "C:\\Program Files", "Git\\bin\\bash.exe") : "/bin/bash";
test("An update of the website waits for the AIs only when their own program changes", { skip: !existsSync(bash) }, (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hub-install-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  // The real script from the point where it looks at the running release. Every
  // program it calls only writes down what it was asked.
  const script = readFileSync("ops/web/install.sh", "utf8").replaceAll("\r\n", "\n");
  const from = script.indexOf("old=$(readlink");
  assert(from > 0);
  writeFileSync(join(dir, "part.sh"), `set -euo pipefail
cd "$(dirname "$0")"
root=$PWD release=$PWD/new
said() { echo "$*" >> said; }
systemctl() { case "$1" in is-active) ;; restart|stop) said "$*";; esac; }
sudo() {
  shift
  case "$1" in
    mkdir|rmdir) "$@";;
    systemctl) "$@";;
    ln) echo "$3" > now;;
    test) false;;
    /opt/*) said "idle?"; return "$BUSY";;
  esac
}
readlink() { cat now; }
sleep() { :; }
curl() { case "$*" in */execute) echo 403;; *) echo x >> asked; if test "$(wc -l < asked)" -le "$SLOW"; then return 28; fi; return "$DEAD";; esac; }
ss() { echo "127.0.0.1:47840 "; }
` + script.slice(from));
  const run = (engine, { busy = 0, dead = 0, slow = 0 } = {}) => {
    for (const name of ["old", "new"]) mkdirSync(join(dir, name), { recursive: true });
    writeFileSync(join(dir, "new/engine.mjs"), "2");
    rmSync(join(dir, "old/engine.mjs"), { force: true });
    if (engine) writeFileSync(join(dir, "old/engine.mjs"), engine);
    for (const name of ["said", "asked"]) rmSync(join(dir, name), { force: true });
    const at = execFileSync(bash, ["-c", 'cd "$1" && echo "$PWD/old" > now && pwd', "x", dir], { encoding: "utf8" }).trim();
    const { status } = spawnSync(bash, [join(dir, "part.sh")], { env: { ...process.env, BUSY: String(busy), DEAD: String(dead), SLOW: String(slow) } });
    assert(!existsSync(join(dir, "updating")));
    const said = existsSync(join(dir, "said")) ? readFileSync(join(dir, "said"), "utf8").trim().split("\n").map((x) => x.replace(/finora-|\.service/g, "")) : [];
    return [status, readFileSync(join(dir, "now"), "utf8").trim().replace(at + "/", ""), said];
  };
  // Only the website is new. Nobody waits, and the AIs go on.
  assert.deepEqual(run("2", { busy: 75 }), [0, "new", ["restart web", "restart https"]]);
  assert.deepEqual(run("2", { dead: 7 }), [7, "old", ["restart web", "restart web https"]]);
  // It reads its conversations first and answers late. That is no fault.
  assert.deepEqual(run("2", { slow: 12 }), [0, "new", ["restart web", "restart https"]]);
  assert.deepEqual(run("2", { slow: 99 }), [28, "old", ["restart web", "restart web https"]]);
  // Their program is new, too.
  assert.deepEqual(run("1"), [0, "new", ["idle?", "restart engine", "restart web", "restart https"]]);
  assert.deepEqual(run("1", { busy: 75 }), [75, "old", ["idle?"]]);
  assert.deepEqual(run("1", { dead: 7 }), [7, "old", ["idle?", "restart engine", "restart web", "restart web https", "restart engine"]]);
  // The release before had none.
  assert.deepEqual(run("", { dead: 7 })[2].at(-1), "stop engine");
});
test("encrypted pairing, wrong passphrase, independent replica, local and server clean restore", async () => {
  const dir = mkdtempSync(join(tmpdir(), "hub-recovery-"));
  const folder = () => mkdtempSync(join(dir, "db-"));
  const a = new Log(folder()),
    task = crypto.randomUUID(),
    other = crypto.randomUUID();
  secret(a.dir, "access");
  const ssh = join(dir, "dummy.key");
  writeFileSync(ssh, "this-is-a-placeholder-only");
  writeFileSync(
    join(a.dir, "oracle_hosts"),
    "192.0.2.1 ssh-ed25519 dummy-host",
  );
  writeFileSync(
    join(a.dir, "profile.json"),
    JSON.stringify({ ip: "192.0.2.1", key: ssh }),
  );
  const target = folder();
  const pair = pack(a.dir, "test-only-passphrase");
  assert(!pair.includes("this-is-a-placeholder-only"));
  assert.throws(() => unpack(target, "wrong", pair, ssh));
  unpack(target, "test-only-passphrase", pair, ssh);
  assert.throws(() => unpack(target, "test-only-passphrase", pair, ssh));
  const b = new Log(target);
  const server = new Ledger(folder()),
    send = (m) => server.sync(m);
  a.add(task, { text: "erased" });
  a.add(other, { text: "retained" });
  await a.sync(send);
  await a.snapshot();
  await server.snapshot();
  await b.sync(send);
  assert.equal(b.events.size, 2);
  const snapshot = (p) =>
    join(p, "backups", readdirSync(join(p, "backups"))[0]);
  a.add(task, { type: "erased" }, { kind: "delete" });
  await a.sync(send);
  const out = join(dir, "restore");
  assert.equal(await recover(snapshot(a.dir), a.dir, out), 1);
  const copy = new Log(out);
  await copy.sync(send);
  assert.deepEqual(
    copy.all.map((e) => e.text),
    ["retained"],
  );
  const path = join(dir, "restored.sqlite");
  execFileSync(process.execPath, [
    "ops/restore-relay.mjs",
    snapshot(server.dir),
    join(server.dir, "events.db"),
    path,
  ]);
  const db = new DatabaseSync(path);
  assert.equal(
    db.prepare("select count(*) n from events where kind='delete'").get().n,
    1,
  );
  assert.equal(
    db.prepare("select count(*) n from events where kind='entry'").get().n,
    1,
  );
});
