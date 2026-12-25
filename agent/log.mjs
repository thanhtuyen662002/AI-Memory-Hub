export { clean, secretsIn } from "./secrets.mjs";
import { DatabaseSync } from "node:sqlite";
import {
  randomUUID,
  randomBytes,
  createCipheriv,
  createDecipheriv,
  createHash,
} from "node:crypto";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  renameSync,
  readdirSync,
  rmSync,
  unlinkSync,
} from "node:fs";
export function secret(dir, name) {
  const path = dir + "/" + name;
  if (!existsSync(path))
    writeFileSync(path, randomBytes(32).toString("hex"), {
      flag: "wx",
      mode: 0o600,
    });
  const text = readFileSync(path, "utf8").trim();
  if (!/^[a-f0-9]{64}$/.test(text)) throw Error("Bad local key");
  return text;
}
// Exports of other apps write a time in seconds, in milliseconds or as text.
// 0 when it cannot be read.
export function timeOf(value) {
  const n = Number(value) || (/^\d{4}-\d\d-\d\d/.test(value) ? Date.parse(value) : 0);
  const at = Math.round(n < 1e11 ? n * 1000 : n);
  return at > 1.4e12 && at < Date.now() + 86400000 ? at : 0;
}
// Worked out again only after the log changed.
const made = new WeakMap();
export function once(log, name, make) {
  const { rev } = log.events;
  let v = made.get(log);
  if (v?.rev !== rev) made.set(log, (v = { rev, parts: new Map() }));
  if (!v.parts.has(name)) v.parts.set(name, make());
  return v.parts.get(name);
}
export function stable(input) {
  const hex = createHash("sha256").update(input).digest("hex").slice(0, 32);
  return hex.replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5");
}
const meta = (x) =>
  Buffer.from(JSON.stringify([x.id, x.task, x.device, x.kind, x.base]));
export function seal(key, x, data) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(meta(x));
  return Buffer.concat([
    iv,
    cipher.update(JSON.stringify(data)),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
export function open(key, x) {
  const b = Buffer.from(x.blob, "base64"),
    c = createDecipheriv("aes-256-gcm", key, b.subarray(0, 12));
  c.setAAD(meta(x));
  c.setAuthTag(b.subarray(-16));
  return JSON.parse(
    Buffer.concat([c.update(b.subarray(12, -16)), c.final()]).toString("utf8"),
  );
}
// Every event by id, and again by conversation and by project, so no page or
// search has to read the whole history. `rev` grows with every change.
class Events extends Map {
  tasks = new Map();
  projects = new Map();
  rev = 0;
  set(id, e) {
    const old = this.get(id);
    if (old && (old.task !== e.task || old.project !== e.project)) this.delete(id);
    for (const [index, key] of [[this.tasks, e.task], [this.projects, e.project]]) {
      if (!index.has(key)) index.set(key, new Map());
      index.get(key).set(id, e);
    }
    this.rev++;
    return super.set(id, e);
  }
  delete(id) {
    const e = this.get(id);
    if (!e) return false;
    for (const [index, key] of [[this.tasks, e.task], [this.projects, e.project]]) {
      index.get(key).delete(id);
      if (!index.get(key).size) index.delete(key);
    }
    this.rev++;
    return super.delete(id);
  }
}
const byTime = (list) => [...(list?.values() || [])].sort((a, b) => a.at - b.at);
// The daily copy leaves out the index of the search by meaning. It is most of
// the file and the Hub works it out again from the conversations. A second
// connection reads one moment of the store, in small steps, while others write.
async function copy(from, to) {
  rmSync(to, { force: true });
  const source = new DatabaseSync(from, { readOnly: true }), target = new DatabaseSync(to);
  try {
    source.exec("BEGIN");
    target.exec("BEGIN");
    const parts = source.prepare("SELECT type,name,sql FROM sqlite_master WHERE tbl_name<>'e5' AND name<>'e5' AND name NOT LIKE 'sqlite_%' AND type IN ('table','index') ORDER BY type DESC").all();
    for (const { type, name, sql } of parts) {
      target.exec(sql);
      if (type !== "table") continue;
      const columns = source.prepare("SELECT name FROM pragma_table_info(?)").all(name).length;
      const put = target.prepare('INSERT INTO "' + name + '" VALUES(' + Array(columns).fill("?") + ")");
      let n = 0;
      for (const row of source.prepare('SELECT * FROM "' + name + '" ORDER BY rowid').iterate()) {
        put.run(...Object.values(row));
        if (++n % 500 === 0) await new Promise((next) => setImmediate(next));
      }
    }
    target.exec("COMMIT");
  } finally {
    source.close();
    target.close();
  }
}
export class Log {
  constructor(dir, notify = () => {}, vaultKey) {
    this.dir = dir;
    this.notify = notify;
    this.key = vaultKey ?? Buffer.from(secret(dir, "vault.key"), "hex");
    this.device = stable(secret(dir, "machine"));
    this.db = new DatabaseSync(dir + "/work.db");
    this.db
      .exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS log (id TEXT PRIMARY KEY, task TEXT, seq INTEGER, body TEXT);
    CREATE INDEX IF NOT EXISTS log_task ON log(task);
    CREATE INDEX IF NOT EXISTS log_seq ON log(seq);
    CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v INTEGER);
    INSERT OR IGNORE INTO meta VALUES('cursor',0);`);
    this.events = new Events();
    this.deleted = new Set();
    if (this.db.prepare("SELECT 1 FROM sqlite_master WHERE name='ended'").get())
      for (const { task } of this.db.prepare("SELECT task FROM ended").iterate())
        this.deleted.add(Buffer.from(task).toString("hex").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5"));
    this.since = 0;
    // Relay order of each event, and the latest time seen in each task.
    this.seqs = new Map();
    this.clock = new Map();
    for (const { body, seq } of this.db
      .prepare("SELECT body,seq FROM log ORDER BY coalesce(seq,0)=0,coalesce(seq,0),rowid")
      .iterate()) {
      const x = JSON.parse(body);
      this.apply(x);
      if (seq) this.seqs.set(x.id, seq);
    }
  }
  apply(x) {
    const d = open(this.key, x);
    if (x.kind === "delete") {
      this.erase(x.task);
    } else if (!this.deleted.has(x.task)) {
      // Older imports keep the time of a message as text beside the row.
      const said = d.type === "import" && timeOf(d.time);
      if (said) Object.assign(d, { at: said, time: undefined });
      this.events.set(x.id, {
        ...d,
        id: x.id,
        task: x.task,
        device: x.device,
        kind: x.kind,
        base: x.base,
      });
      // What is written after the owner cleared everything is never dated before.
      if (d.wipe === true && d.at > this.since) this.since = d.at;
      if (d.type !== "import" && d.at > (this.clock.get(x.task) || 0))
        this.clock.set(x.task, d.at);
    }
  }
  // Only on the VPS: ends every machine was told of, in 16 bytes each.
  settle(tasks) {
    this.db.exec("CREATE TABLE IF NOT EXISTS ended(task BLOB PRIMARY KEY) WITHOUT ROWID; BEGIN");
    const put = this.db.prepare("INSERT OR IGNORE INTO ended VALUES(?)"), gone = this.db.prepare("DELETE FROM log WHERE task=?");
    for (const task of tasks) if (this.deleted.has(task)) (put.run(Buffer.from(task.replaceAll("-", ""), "hex")), gone.run(task));
    this.db.exec("COMMIT");
  }
  erase(task) {
    this.onErase?.(task);
    this.deleted.add(task);
    for (const id of [...(this.events.tasks.get(task)?.keys() || [])]) this.events.delete(id);
  }
  // Rows that newer ones have replaced. Unlike an end of a conversation nobody
  // has to hear of it: every machine finds the same rows by itself.
  drop(ids) {
    const gone = this.db.prepare("DELETE FROM log WHERE id=?");
    this.db.exec("BEGIN");
    for (const id of ids) gone.run(id);
    this.db.exec("COMMIT");
    for (const id of ids) {
      this.events.delete(id);
      this.seqs.delete(id);
    }
  }
  // What `rule` does not let go stays on this machine for good. Its number is 0:
  // it never waits to be sent, and no other machine has an order for it.
  keep(rule) {
    this.goes = rule;
    const waiting = this.db.prepare("SELECT id FROM log WHERE seq IS NULL").all();
    const stay = this.db.prepare("UPDATE log SET seq=0 WHERE id=?");
    this.db.exec("BEGIN");
    for (const { id } of waiting) {
      const e = this.events.get(id);
      if (e && !rule(e, e.kind)) stay.run(id);
    }
    this.db.exec("COMMIT");
  }
  save(x, seq = null) {
    if (x.kind === "delete")
      this.db.prepare("DELETE FROM log WHERE task=?").run(x.task);
    this.db
      .prepare(
        "INSERT INTO log VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET seq=excluded.seq,body=excluded.body",
      )
      .run(x.id, x.task, seq, JSON.stringify(x));
  }
  record(x, seq = null) {
    if (this.deleted.has(x.task) && x.kind !== "delete") return;
    open(this.key, x);
    this.save(x, seq);
    this.apply(x);
    if (seq) this.seqs.set(x.id, seq);
  }
  // Machines can disagree about the time. A reply never sorts before the
  // message it answers. A clock wrong by more than a day is not followed.
  now(task) {
    const now = Date.now(),
      last = Math.max(this.clock.get(task) || 0, this.since);
    return last >= now && last - now < 86400000 ? last + 1 : now;
  }
  // The relay decides who holds a task, so use its order, not local clocks.
  // Events it has not numbered yet are the newest ones from this machine.
  // A release shares the start of its claim's id and ends only that claim. One
  // the relay refused as too late must not unlock a newer run.
  leases(task) {
    const held = new Map(),
      ended = new Set(),
      ticket = (e) => e.task + e.id.slice(0, 24);
    for (const e of (task ? this.events.tasks.get(task) : this.events)?.values() || []) {
      if (e.kind === "release") ended.add(ticket(e));
      if (e.kind !== "claim") continue;
      const n = this.seqs.get(e.id) ?? Number.MAX_SAFE_INTEGER;
      if (n >= (held.get(e.task)?.n ?? -1)) held.set(e.task, { n, e });
    }
    for (const [k, { e }] of held)
      if (ended.has(ticket(e))) held.delete(k);
      else held.set(k, e);
    return held;
  }
  lease(task) {
    return this.leases(task).get(task) || null;
  }
  make(task, data, { id = randomUUID(), kind = "entry", base = 0 } = {}) {
    const x = { task, id, kind, base, device: this.device };
    x.blob = seal(this.key, x, { at: this.now(task), ...data });
    if (x.blob.length > 8500000) throw Error("Dữ liệu mỗi mục tối đa 6 MB.");
    return x;
  }
  add(task, data, opt) {
    return this.addAll([[task, data, opt]])[0];
  }
  // All of them or none, with one wait for the disk. An event that is known
  // already, or whose conversation is deleted, gives false.
  addAll(list) {
    const fresh = new Map(), stays = new Set();
    const ids = list.map(([task, data, opt = {}]) => {
      if (this.deleted.has(task) || this.events.has(opt.id) || fresh.has(opt.id)) return false;
      const x = this.make(task, data, opt);
      fresh.set(x.id, x);
      if (data.here === true || (this.goes && !this.goes(data, x.kind))) stays.add(x);
      return x.id;
    });
    if (!fresh.size) return ids;
    this.db.exec("BEGIN");
    try {
      for (const x of fresh.values()) this.save(x, stays.has(x) ? 0 : null);
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
    for (const x of fresh.values()) this.apply(x);
    this.notify();
    return ids;
  }
  get cursor() {
    return this.db.prepare("SELECT v FROM meta WHERE k='cursor'").get().v;
  }
  get pending() {
    return this.db.prepare("SELECT COUNT(*) n FROM log WHERE seq IS NULL").get()
      .n;
  }
  get all() {
    return [...this.events.values()];
  }
  rows(task) {
    return byTime(this.events.tasks.get(task));
  }
  of(project) {
    return byTime(this.events.projects.get(project));
  }
  async sync(send) {
    if (this.syncing) return this.syncing;
    this.syncing = this.exchange(send).finally(() => {
      this.syncing = null;
    });
    return this.syncing;
  }
  async exchange(send) {
    // Enough for a large import. Other work gets a turn between two batches.
    for (let i = 0; i < 500; i++) {
      if (i) await new Promise(setImmediate);
      const batch = [];
      let size = 0;
      for (const r of this.db
        .prepare(
          "SELECT body FROM log WHERE seq IS NULL ORDER BY rowid LIMIT 90",
        )
        .iterate()) {
        if (batch.length && size + r.body.length > 9000000) break;
        batch.push(JSON.parse(r.body));
        size += r.body.length;
      }
      const { ack, items, head } = await send({ batch, cursor: this.cursor });
      if (
        !Array.isArray(ack) ||
        ack.length !== batch.length ||
        !Array.isArray(items)
      )
        throw Error("Bad relay reply");
      for (const x of items) open(this.key, x);
      this.db.exec("BEGIN");
      const rejected = [];
      try {
        for (const [i, a] of ack.entries()) {
          const x = batch[i];
          if (a.seq) {
            this.db.prepare("UPDATE log SET seq=? WHERE id=?").run(a.seq, x.id);
            this.seqs.set(x.id, a.seq);
          } else if (a.deleted) {
            this.db.prepare("DELETE FROM log WHERE task=?").run(x.task);
            this.erase(x.task);
          } else if (a.conflict) {
            // A merge has its own durable receipt and a complete source copy.
            // Do not append a second, partial text-only copy on conflict.
            if (
              !this.db
                .prepare(
                  "SELECT 1 FROM sqlite_master WHERE name='merge_receipt'",
                )
                .get() ||
              !this.db
                .prepare("SELECT 1 FROM merge_receipt WHERE id=?")
                .get(x.id)
            )
              rejected.push(this.events.get(x.id));
            this.events.delete(x.id);
            this.db.prepare("DELETE FROM log WHERE id=?").run(x.id);
          } else throw Error("Busy");
        }
        for (const { seq, ...x } of items) this.record(x, seq);
        if (items.length)
          this.db
            .prepare("UPDATE meta SET v=? WHERE k='cursor'")
            .run(items.at(-1).seq);
        this.db.exec("COMMIT");
      } catch (e) {
        this.db.exec("ROLLBACK");
        throw e;
      }
      for (const e of rejected)
        if (
          e &&
          // Two Hubs may bring one result or one "Dừng", and the other one was first.
          !e.run && !e.stop &&
          !["claim", "release"].includes(e.kind) &&
          e.type !== "import" &&
          e.type !== "project" &&
          // Another machine suggested it too, or kept the same words already.
          !(e.type === "note" && (e.status === "candidate" || (e.memory && (this.events.get(e.id) || e).text === e.text)))
        )
          this.add(e.task, {
            type: "conflict",
            text: e.text || "Bản sửa xung đột",
            project: e.project,
          });
      if (items.length || batch.length) this.notify(false);
      if (!this.pending && this.cursor >= head) return;
    }
    throw Error("Đang tải các lô dữ liệu tiếp theo.");
  }
  async snapshot(force = false) {
    const folder = this.dir + "/backups";
    mkdirSync(folder, { recursive: true });
    const name = new Date().toISOString().slice(0, 10) + ".sqlite";
    if (this.saving || (!force && existsSync(folder + "/" + name))) return;
    this.saving = true;
    try {
      await copy(this.dir + "/work.db", folder + "/tmp");
      renameSync(folder + "/tmp", folder + "/" + name);
      for (const n of readdirSync(folder)
        .filter((n) => /^\d{4}-\d\d-\d\d\.sqlite$/.test(n))
        .sort()
        .slice(0, -30))
        unlinkSync(folder + "/" + n);
    } finally {
      this.saving = false;
    }
  }
}
