import { DatabaseSync, backup } from "node:sqlite";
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
export function stable(input) {
  const hex = createHash("sha256").update(input).digest("hex").slice(0, 32);
  return hex.replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5");
}
export function clean(text) {
  return String(text ?? "")
    .replace(/\bat-[A-Za-z0-9_.~+\/=-]{16,}/g, "[đã ẩn]")
    .replace(
      /-----BEGIN [^-\n]*PRIVATE KEY-----[\s\S]*?(?:-----END [^-\n]*PRIVATE KEY-----|$)/gi,
      "[khóa đã ẩn]",
    )
    .replace(
      /\b(?:sk-[a-z0-9_-]{14,}|gh[pousr]_[\w-]{20,}|github_pat_[\w-]{20,}|AIza[\w-]{30,}|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/gi,
      "[đã ẩn]",
    )
    .replace(
      /((?:password|passwd|api[_-]?key|session[_-]?token|access[_-]?token|refresh[_-]?token|secret|token|authorization|cookie|mật khẩu)["']?\s*[:=]\s*)(?:Bearer\s+)?(?:"[^"\n]*"|'[^'\n]*'|[^\s,;]+)/gi,
      "$1[đã ẩn]",
    )
    .replace(/\bBearer\s+[\w\-.~+/=]{8,}/gi, "Bearer [đã ẩn]")
    .replace(/(https?:\/\/)[^\s/]+:[^\s/]+@/g, "$1[đã ẩn]@");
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
    this.events = new Map();
    this.deleted = new Set();
    // Relay order of each event, and the latest time seen in each task.
    this.seqs = new Map();
    this.clock = new Map();
    for (const { body, seq } of this.db
      .prepare("SELECT body,seq FROM log ORDER BY seq IS NULL,seq,rowid")
      .iterate()) {
      const x = JSON.parse(body);
      this.apply(x);
      if (seq) this.seqs.set(x.id, seq);
    }
  }
  apply(x) {
    const d = open(this.key, x);
    if (x.kind === "delete") {
      this.deleted.add(x.task);
      for (const [k, v] of this.events)
        if (v.task === x.task) this.events.delete(k);
    } else if (!this.deleted.has(x.task)) {
      this.events.set(x.id, {
        ...d,
        id: x.id,
        task: x.task,
        device: x.device,
        kind: x.kind,
        base: x.base,
      });
      if (d.type !== "import" && d.at > (this.clock.get(x.task) || 0))
        this.clock.set(x.task, d.at);
    }
  }
  record(x, seq = null) {
    if (this.deleted.has(x.task) && x.kind !== "delete") return;
    open(this.key, x);
    if (x.kind === "delete")
      this.db.prepare("DELETE FROM log WHERE task=?").run(x.task);
    this.db
      .prepare(
        "INSERT INTO log VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET seq=excluded.seq,body=excluded.body",
      )
      .run(x.id, x.task, seq, JSON.stringify(x));
    this.apply(x);
    if (seq) this.seqs.set(x.id, seq);
  }
  // Machines can disagree about the time. A reply never sorts before the
  // message it answers. A clock wrong by more than a day is not followed.
  now(task) {
    const now = Date.now(),
      last = this.clock.get(task) || 0;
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
    for (const e of this.events.values()) {
      if (task && e.task !== task) continue;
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
  add(task, data, opt = {}) {
    if (this.deleted.has(task) || (opt.id && this.events.has(opt.id)))
      return false;
    const x = this.make(task, data, opt);
    this.db.exec("BEGIN");
    try {
      this.record(x);
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
    this.notify();
    return x.id;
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
    return this.all.filter((e) => e.task === task).sort((a, b) => a.at - b.at);
  }
  async sync(send) {
    if (this.syncing) return this.syncing;
    this.syncing = this.exchange(send).finally(() => {
      this.syncing = null;
    });
    return this.syncing;
  }
  async exchange(send) {
    for (let i = 0; i < 50; i++) {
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
            this.deleted.add(x.task);
            for (const [k, v] of this.events)
              if (v.task === x.task) this.events.delete(k);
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
          e.type !== "import" &&
          e.type !== "project" &&
          !(e.type === "note" && e.status === "candidate")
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
      await backup(this.db, folder + "/tmp");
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
