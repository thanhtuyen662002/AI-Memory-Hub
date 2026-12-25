import { DatabaseSync, backup } from "node:sqlite";
import {
  mkdirSync,
  readdirSync,
  unlinkSync,
  existsSync,
  renameSync,
} from "node:fs";
const uuid = /^[a-f0-9-]{36}$/;
const leaseMs = 900000;
// The id of a conversation in 16 bytes instead of 36 letters.
export const packed = (id) => (/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id) ? Buffer.from(id.replaceAll("-", ""), "hex") : null);
export const unpacked = (b) => Buffer.from(b).toString("hex").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
function check(x) {
  if (
    !x ||
    Object.keys(x).sort().join() !== "base,blob,device,id,kind,task" ||
    ![x.id, x.task, x.device].every(
      (y) => typeof y === "string" && uuid.test(y),
    ) ||
    !["entry", "checkpoint", "delete", "claim", "release"].includes(x.kind) ||
    !Number.isSafeInteger(x.base) ||
    x.base < 0 ||
    typeof x.blob !== "string" ||
    x.blob.length > 8_500_000 ||
    !/^[A-Za-z0-9+/=]+$/.test(x.blob)
  )
    throw Error("bad envelope");
}
export class Ledger {
  constructor(dir) {
    this.dir = dir;
    this.db = new DatabaseSync(dir + "/events.db");
    this.db
      .exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA secure_delete=ON;
  CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT UNIQUE, task TEXT, device TEXT,kind TEXT, base INTEGER, blob TEXT);
  CREATE INDEX IF NOT EXISTS events_task ON events(task,kind);
  CREATE TABLE IF NOT EXISTS claims(task TEXT PRIMARY KEY, device TEXT, ticket TEXT, expires INTEGER);
  CREATE TABLE IF NOT EXISTS erased(task TEXT PRIMARY KEY);
  CREATE TABLE IF NOT EXISTS ended(task BLOB PRIMARY KEY) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS marks(day INTEGER PRIMARY KEY, seq INTEGER);`);
  }
  // Every machine hears of a conversation that was deleted. After a month its end
  // is no event any more, only 16 bytes that keep it from coming back. A machine
  // that was away for longer is given all of them at once (`rooms.mjs`).
  merge(now = Date.now(), days = 30) {
    const { db } = this, today = Math.floor(now / 86400000), get = (q, ...a) => db.prepare(q).get(...a)?.n || 0;
    const head = get("SELECT MAX(seq) n FROM events");
    db.prepare("INSERT OR IGNORE INTO marks VALUES(?,?)").run(today, head);
    const until = get("SELECT MAX(seq) n FROM marks WHERE day>0 AND day<=?", today - days);
    // The newest event stays, so the end of the list never moves back.
    const rows = db.prepare("SELECT seq,task FROM events WHERE kind='delete' AND seq<=? AND seq<? ORDER BY seq").all(until, head).filter((x) => packed(x.task));
    db.exec("BEGIN IMMEDIATE");
    try {
      const put = db.prepare("INSERT OR IGNORE INTO ended VALUES(?)"), known = db.prepare("DELETE FROM erased WHERE task=?"), sent = db.prepare("DELETE FROM events WHERE seq=?");
      for (const { seq, task } of rows) (put.run(packed(task)), known.run(task), sent.run(seq));
      if (rows.length) db.prepare("INSERT INTO marks VALUES(0,?) ON CONFLICT(day) DO UPDATE SET seq=excluded.seq").run(rows.at(-1).seq);
      // The mark that counts now stays: the VPS may have been silent for weeks.
      db.prepare("DELETE FROM marks WHERE day>0 AND seq<?").run(until);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    return rows.length;
  }
  // Up to here the ends are merged. Whoever read less needs `ended`.
  get floor() {
    return this.db.prepare("SELECT seq FROM marks WHERE day=0").get()?.seq || 0;
  }
  get ended() {
    return this.db.prepare("SELECT task FROM ended").all().map((x) => unpacked(x.task));
  }
  // No machine has to fetch them any more.
  drop(ids) {
    const gone = this.db.prepare("DELETE FROM events WHERE id=?");
    this.db.exec("BEGIN IMMEDIATE");
    for (const id of ids) gone.run(id);
    this.db.exec("COMMIT");
  }
  // `hosted`: from the web Hub itself. It may end what a machine that went
  // silent still holds, because it brings the result of that run.
  push(x, hosted) {
    check(x);
    const db = this.db;
    const get = (q, ...a) => db.prepare(q).get(...a);
    const prior = get("SELECT * FROM events WHERE id=?", x.id);
    if (
      prior?.kind === "delete" &&
      prior.task === x.task &&
      prior.blob === x.blob
    )
      return { seq: prior.seq };
    if (get("SELECT 1 FROM erased WHERE task=?", x.task) || (packed(x.task) && get("SELECT 1 FROM ended WHERE task=?", packed(x.task))))
      return { deleted: true };
    if (prior)
      return prior.blob === x.blob && prior.task === x.task
        ? { seq: prior.seq }
        : { conflict: true };
    const last = get(
      "SELECT count(*) n FROM events WHERE task=? AND kind='checkpoint'",
      x.task,
    ).n;
    if ((x.kind === "checkpoint" || x.kind === "claim") && x.base !== last)
      return { conflict: true, last };
    const lock = get("SELECT * FROM claims WHERE task=?", x.task);
    if (x.kind === "claim" && lock)
      return { busy: true, expired: lock.expires < Date.now() };
    if (
      x.kind === "release" &&
      (!lock ||
        (lock.device !== x.device && lock.expires > Date.now() && !hosted) ||
        lock.ticket !== x.id.split("-").slice(0, 4).join("-"))
    )
      return { conflict: true };
    db.exec("BEGIN IMMEDIATE");
    try {
      if (x.kind === "claim")
        db.prepare("INSERT INTO claims VALUES(?,?,?,?)").run(
          x.task,
          x.device,
          x.id.split("-").slice(0, 4).join("-"),
          Date.now() + leaseMs,
        );
      if (x.kind === "release" || x.kind === "delete")
        db.prepare("DELETE FROM claims WHERE task=?").run(x.task);
      if (x.kind === "delete") {
        db.prepare("DELETE FROM events WHERE task=?").run(x.task);
        db.prepare("INSERT INTO erased VALUES(?)").run(x.task);
      }
      const seq = db
        .prepare(
          "INSERT INTO events(id,task,device,kind,base,blob) VALUES(?,?,?,?,?,?)",
        )
        .run(x.id, x.task, x.device, x.kind, x.base, x.blob).lastInsertRowid;
      db.exec("COMMIT");
      return { seq };
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  sync({ cursor, batch, renew }, hosted) {
    if (
      !Number.isSafeInteger(cursor) ||
      cursor < 0 ||
      !Array.isArray(batch) ||
      batch.length > 100
    )
      throw Error("invalid sync");
    batch.forEach(check);
    // Optional for older clients. Only renew a matching, unexpired run.
    if (renew !== undefined) {
      if (!Array.isArray(renew) || renew.length > 8 ||
          renew.some(r => ![r?.task, r?.device, r?.ticket].every(
            id => typeof id === "string" && uuid.test(id))))
        throw Error("invalid renewal");
    }
    const ack = batch.map((x) => this.push(x, hosted));
    const now = Date.now();
    for (const { task, device, ticket } of renew || []) {
      this.db.prepare(
        "UPDATE claims SET expires=? WHERE task=? AND device=? AND ticket=? AND expires>? AND expires<?",
      ).run(now + leaseMs, task, device, ticket.slice(0, 23), now, now + leaseMs - 10000);
    }
    const items = [];
    let size = 0;
    for (const row of this.db
      .prepare("SELECT * FROM events WHERE seq>? ORDER BY seq LIMIT 101")
      .iterate(cursor)) {
      if (items.length && size + row.blob.length > 9000000) break;
      items.push(row);
      size += row.blob.length;
    }
    return {
      ...(renew && {
        leases: this.db.prepare(
          "SELECT task, ticket, expires-? AS remaining FROM claims ORDER BY expires DESC LIMIT 256",
        ).all(now),
      }),
      items,
      ack,
      head: this.db.prepare("SELECT COALESCE(MAX(seq),0) n FROM events").get()
        .n,
    };
  }
  async snapshot() {
    if (this.saving) return;
    const folder = this.dir + "/backups";
    mkdirSync(folder, { recursive: true });
    const name = new Date().toISOString().slice(0, 10) + ".sqlite";
    if (existsSync(folder + "/" + name)) return;
    this.saving = true;
    try {
      await backup(this.db, folder + "/part");
      renameSync(folder + "/part", folder + "/" + name);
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
export async function relay(req, res, ledger) {
  if (req.method !== "POST") {
    res.writeHead(405);
    return res.end();
  }
  let text = "";
  try {
    for await (const buffer of req) {
      text += buffer;
      if (text.length > 10000000) throw Error("large");
    }
    const reply = ledger.sync(JSON.parse(text));
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(reply));
    if (reply.head)
      ledger.snapshot().catch(() => console.error("Snapshot failed"));
  } catch {
    res.writeHead(400);
    res.end();
  }
}
