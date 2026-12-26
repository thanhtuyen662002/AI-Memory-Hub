// Hub Windows keeps itself up to date. The website hands out a new package, but
// a package is a program that runs here. So only one that the owner of the VPS
// key has signed is taken, the website alone cannot make one. It has to start
// from a folder of its own first, waits until no AI works, and goes away again
// when the new Hub does not take over, or does and then fails (relay.mjs).
import { execFile, spawn } from "node:child_process";
import { createHash, createPublicKey, verify } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { copyFile, mkdir, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";

export function updateBusy(hub){
  return !!(hub.runs.size || hub.pressing || hub.installing || hub.connector.desk.busy || hub.inbox.running.size);
}

const run = promisify(execFile);
const card = join("agent", "release.json"), largest = 30000000, interval = 5 * 60000;
// The words that are signed. `at`: when it was packed. An older one is no update.
export const seal = ({ at, size, hash }) => Buffer.from(["finora-windows", at, size, hash].join("\n"));
export const sha = (data) => createHash("sha256").update(data).digest("hex");
export function genuine(r, key) {
  try {
    const by = createPublicKey(key);
    return Number.isSafeInteger(r.at) && Number.isSafeInteger(r.size) && r.size > 0 && r.size <= largest && /^[0-9a-f]{64}$/.test(r.hash) &&
      verify(by.asymmetricKeyType === "rsa" ? "sha512" : null, seal(r), by, Buffer.from(r.sign, "base64"));
  } catch {
    return false;
  }
}
// Packed for a release or not: a folder with the source has no such file.
export function release(root) {
  try {
    const r = JSON.parse(readFileSync(join(root, card), "utf8"));
    return Number.isSafeInteger(r.at) && typeof r.key === "string" ? r : null;
  } catch {
    return null;
  }
}
const list = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => {
      if (e.isSymbolicLink()) throw Error("Link in the package");
      return e.isFile();
    })
    .map((e) => join(e.parentPath, e.name).slice(dir.length + 1))
    // The card says which release this is, so it comes last.
    .sort((a, b) => (a === card) - (b === card));
const locked = (e) => ["EPERM", "EBUSY", "EACCES"].includes(e?.code);
// Whole or not at all, also when the power goes. A virus scanner may hold a file for a moment.
async function place(from, to) {
  await mkdir(dirname(to), { recursive: true });
  for (let i = 0; ; i++)
    try {
      await copyFile(from, to + ".new");
      return await rename(to + ".new", to);
    } catch (e) {
      if (locked(e) && i < 16) await delay(250);
      else {
        await rm(to + ".new", { force: true }).catch(() => {});
        throw e;
      }
    }
}
const same = (a, b) => existsSync(b) && readFileSync(a).equals(readFileSync(b));
// The old files again. The card goes first: a Hub that could not get all of
// them back says it is the old release, so the next update puts it right.
export async function back(root, dir) {
  const old = join(dir, "old"), had = list(old).reverse();
  for (const f of had) if (!same(join(old, f), join(root, f))) await place(join(old, f), join(root, f)).catch((e) => console.warn("update", e.code));
  for (const f of list(join(dir, "new"))) if (!had.includes(f)) await rm(join(root, f), { force: true }).catch(() => {});
}
// A program and all that it started.
export const endAll = (child) =>
  new Promise((ok) => {
    if (!child?.pid || child.exitCode !== null) return ok();
    spawn(join(process.env.SystemRoot, "System32", "taskkill.exe"), ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }).on("error", ok).on("exit", ok);
  });
const manual = "Chưa tự cập nhật được nên Hub giữ bản đang dùng. Tải gói Hub Windows mới từ trang web.";
const slow = "Có bản mới nhưng mạng chập chờn nên chưa tải xong. Hub tự thử lại.";
// A line can fall silent in the middle of an answer and stay open for minutes.
export const awake = (req, idle) => req.setTimeout(idle, () => req.destroy(Error("No word from the website")));
const later = (text = "") => Object.assign(Error("later"), { later: true, issue: text });

function versionOf(root){
  try{
    const version=JSON.parse(readFileSync(join(root,"package.json"),"utf8")).version;
    if(typeof version==="string" && /^\d+\.\d+\.\d+([+-][a-z0-9.-]+)?$/i.test(version))return version;
  }catch{}
}
export class Update {
  phase="idle";
  issue = "";
  next = 0;
  misses = 0;
  // `ask()`: the newest release of the website. `load()`: its package.
  // `busy()`: somebody works here now. `hold(on)`: nothing new may begin.
  // `start(file)`: opens the new Hub through relay.mjs, and gives the program.
  // The new one asks this one to go, which then calls `give()`.
  constructor(root, home, { ask, load, busy, hold = () => {}, start, end = endAll, wait = 40000 }) {
    Object.assign(this, { root, dir: join(home, "update"), ask, load, busy, hold, start, end, wait });
    this.own = release(root);
    this.version = versionOf(root);
    try {
      this.failed = JSON.parse(readFileSync(join(this.dir, "failed.json"), "utf8")).at;
      if (this.failed > this.own?.at) this.issue = manual;
    } catch {}
  }
  describe() {
    return this.own && { at:this.own.at, issue:this.issue, version:this.version, phase:this.phase,
      checked:this.checked, next:this.next, latest:this.latest, latestAt:this.latestAt, working:!!this.working };
  }
  checkNow(){
    if(this.working)return false;
    void this.tick(Date.now(),true);
    return this.working===true;
  }
  async tick(now = Date.now(),force=false) {
    if (!this.own || this.working || (!force && now < this.next)) return;
    this.working = true;
    this.phase="checking";
    this.next = now + interval;
    try {
      const r = await this.ask();
      if(!r || !Number.isSafeInteger(r.at))throw Error("No release");
      this.issue="";
      this.latest=this.latestAt=undefined;
      if(r.at<=this.own.at){
        this.phase="current";
        this.checked=now;
        this.misses=0;
        return;
      }
      this.phase="error";
      if(r.at===this.failed){this.issue=manual;return;}
      if (!genuine(r, this.own.key)) return void (this.issue = "Bản mới trên trang không có đúng chữ ký nên Hub không dùng. Tải lại gói Hub Windows từ trang web.");
      this.checked=now;
      this.latestAt=r.at;
      this.phase="downloading";
      if(this.ready!==r.at || this.readyHash!==r.hash){
        this.ready=this.readyHash=undefined;
        await this.prepare(r);
        this.readyHash=r.hash;
      }
      this.latest=versionOf(join(this.dir,"new"));
      this.misses = 0;
      if (this.busy()) throw later();
      this.phase="installing";
      await this.swap();
    } catch (e) {
      // Asked again soon, and nothing that is under way is broken off.
      this.phase=e.later && !e.issue?"waiting":"error";
      if (e.later && !e.issue) this.next = now + 60000;
      else if (e.later) this.issue = e.issue;
      else if (e.failed) {
        this.failed = e.failed;
        this.issue = manual;
        console.warn("update", e.cause?.code || e.cause?.message);
        try {
          writeFileSync(join(this.dir, "failed.json"), JSON.stringify({ at: this.failed }));
        } catch {}
      } else {
        // Without a network it is tried again, soon at first and then less often.
        this.next = now + Math.min(interval, 60000 * 2 ** this.misses++);
        this.issue=e.mismatch?"Gói tải về không khớp chữ ký. Hub sẽ tải lại.":e.missed?slow:"Chưa kiểm tra được bản cập nhật. Hub sẽ tự thử lại.";
      }
    } finally {
      this.working = false;
    }
  }
  async prepare(r) {
    const { dir } = this, fresh = join(dir, "new");
    const data = await this.load().catch((cause) => {
      throw Object.assign(Error("load"), { missed: true, cause });
    });
    if (data.length !== r.size || sha(data) !== r.hash) throw Object.assign(Error("Another package than the signed one"),{mismatch:true});
    try {
      await rm(dir, { recursive: true, force: true, maxRetries: 5 });
      await mkdir(fresh, { recursive: true });
      writeFileSync(join(dir, "Hub.zip"), data);
      // The tar of Windows opens no path with Vietnamese letters, so it gets none.
      await run(join(process.env.SystemRoot, "System32", "tar.exe"), ["-xf", join("..", "Hub.zip")], { cwd: fresh, windowsHide: true, timeout: 120000 });
      if (release(fresh)?.at !== r.at) throw Error("Not that release");
      list(fresh);
      // It loads all of its parts and ends. A newer Node.js may be missing, for example.
      await run(process.execPath, [join(fresh, "agent", "finora.mjs"), "--check"], { cwd: fresh, windowsHide: true, timeout: 60000 });
      this.ready = r.at;
    } catch (cause) {
      // Too slow or held by another program is no fault of the release.
      if (cause.killed || locked(cause)) throw later("Chưa chuẩn bị xong bản mới. Hub tự thử lại sau 5 phút.");
      throw Object.assign(Error("prepare"), { failed: r.at, cause });
    }
  }
  // The new Hub asks. Only while it is awaited, and not when something began.
  give() {
    if (!this.working) return true;
    if (!this.giving) return false;
    if (this.busy()) return (this.refused = true), false;
    writeFileSync(join(this.dir, "given"), "");
    return (this.given = true);
  }
  // The new Hub works. Whoever watches it may go.
  settled() {
    if (existsSync(this.dir)) writeFileSync(join(this.dir, "up"), "");
  }
  async swap() {
    const { root, dir } = this, fresh = join(dir, "new"), old = join(dir, "old"), files = list(fresh), had = files.filter((f) => existsSync(join(root, f)));
    let child, began = false;
    this.refused = this.given = false;
    this.hold(true);
    try {
      for (const name of ["old", "up", "given"]) await rm(join(dir, name), { recursive: true, force: true, maxRetries: 5 });
      for (const f of had) await place(join(root, f), join(old, f));
      if (this.busy()) throw later();
      began = true;
      for (const f of files) await place(join(fresh, f), join(root, f));
      const by = join(old, "agent", "relay.mjs");
      this.giving = true;
      child = this.start(existsSync(by) ? by : join(fresh, "agent", "relay.mjs"));
      // Counted, not timed: a laptop may sleep in between.
      for (let i = 0; i < this.wait / 200 && !this.given && !this.refused; i++) await delay(200);
      if (this.given) return;
      throw this.refused ? later() : Error("The new Hub did not take over");
    } catch (cause) {
      this.giving = false;
      if (this.given) return;
      await this.end(child);
      if (began) await back(root, dir);
      this.hold(false);
      if (cause.later) throw cause;
      if (locked(cause)) throw later("Chưa cập nhật được vì chương trình khác đang giữ tệp của Hub, hoặc thư mục Hub không cho ghi. Hub tự thử lại sau 5 phút.");
      throw Object.assign(Error("swap"), { failed: this.ready, cause });
    }
  }
}
