import { DatabaseSync, backup } from "node:sqlite";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, lstatSync, mkdirSync, existsSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { isIPv4 } from "node:net";
import { account, authenticate, MemberLink, replaceFile } from "./member.mjs";
import { open } from "./log.mjs";
import { planMerge } from "./merge-plan.mjs";

const check = (condition, message) => {
  if (!condition) throw Error(message);
};
const changed = "Dữ liệu đã đổi. Xem trước lại để tránh ghi nhầm.";
const syncFirst =
  "Dữ liệu riêng của laptop chưa gửi hết lên VPS. Mở dữ liệu riêng, đợi gửi xong rồi mở lại dữ liệu chung.";
const digest = (s) => createHash("sha256").update(s).digest("hex");
const local = (dir, name) => {
  const path = join(dir, name);
  check(lstatSync(path).isFile(), "Hồ sơ không hợp lệ.");
  return readFileSync(path, "utf8").trim();
};
function profiles(dir) {
  const root = dirname(dir);
  check(
    basename(dir) === "primary" &&
      lstatSync(dir).isDirectory() &&
      lstatSync(root).isDirectory(),
    "Mở dữ liệu chung trên laptop rồi thử lại.",
  );
  const source = JSON.parse(local(root, "profile.json")),
    target = JSON.parse(local(dir, "profile.json"));
  check(
    target.direct === "primary" &&
      source.direct === "separate" &&
      isIPv4(source.ip) &&
      target.ip === source.ip &&
      [source.member, target.member].every(
        (id) => typeof id === "string" && /^[a-f0-9-]{36}$/.test(id),
      ) &&
      source.member !== target.member &&
      /^laptop-[a-f0-9]{16}@device\.local$/.test(source.email) &&
      target.email === "may-" + target.member.slice(0, 12) + "@device.local",
    "Chỉ gộp được khi dữ liệu riêng của laptop và dữ liệu chung đều ghép trực tiếp với cùng một VPS.",
  );
  const known = local(root, "oracle_hosts");
  check(
    known === local(dir, "oracle_hosts") &&
      known.startsWith(source.ip + " ssh-ed25519 ") &&
      !/[\r\n]/.test(known),
    "Hai hồ sơ không cùng máy chủ.",
  );
  return {
    source,
    target,
    root,
    binding: digest(JSON.stringify([source, target, known])),
  };
}
async function login(dir, profile, password) {
  const link = new MemberLink(dir, profile.ip);
  let access;
  const close = async () => {
    try {
      if (access)
        await account((p, b) => link.call(p, b, access), {
          op: "logout",
          id: profile.member,
        });
    } catch {
    } finally {
      link.close();
    }
  };
  try {
    const result = await authenticate(
      link.call.bind(link),
      { op: "login", email: profile.email, password },
      profile.member,
    );
    access = result.access;
    check(
      result.vault === local(dir, "vault.key"),
      "Khóa lưu trên máy không trùng với hồ sơ VPS.",
    );
    return {
      close,
      keyHash: digest(result.vault),
      checkHead: async (cursor) => {
        const r = await link.call(
          "/api/sync",
          JSON.stringify({ cursor, batch: [] }),
          access,
        );
        check(r.ok, "Máy đã bị khóa hoặc không liên lạc được với VPS.");
        const data = await r.json();
        check(data.head === cursor && data.items?.length === 0, syncFirst);
      },
    };
  } catch (e) {
    await close();
    throw e;
  }
}
function integrity(db) {
  check(
    db.prepare("PRAGMA integrity_check").get().integrity_check === "ok",
    "Bản sao không vượt qua kiểm tra toàn vẹn.",
  );
}
function fingerprint(db) {
  const hash = createHash("sha256");
  for (const r of db
    .prepare("SELECT id,task,seq,body FROM log ORDER BY rowid")
    .iterate())
    hash.update(JSON.stringify(r));
  hash.update(
    JSON.stringify(db.prepare("SELECT v FROM meta WHERE k='cursor'").get()),
  );
  return hash.digest("hex");
}
async function snapshot(db, path, expected) {
  await backup(db, path);
  const copy = new DatabaseSync(path, { readOnly: true });
  try {
    integrity(copy);
    check(fingerprint(copy) === expected, changed);
  } finally {
    copy.close();
  }
}
function sourceRows(db, key) {
  const rows = [],
    removed = new Set();
  for (const row of db
    .prepare("SELECT id,task,seq,body FROM log ORDER BY seq,rowid")
    .iterate()) {
    check(row.seq !== null, syncFirst);
    const { id, task, kind, base, device, ...rest } = JSON.parse(row.body);
    check(id === row.id && task === row.task, "Mã dữ liệu không khớp.");
    const data = open(key, { id, task, kind, base, device, ...rest });
    if (kind === "delete") removed.add(task);
    else rows.push({ ...data, id, task, kind, base, device });
  }
  return rows.filter((e) => !removed.has(e.task));
}
const ready = (hub, valid) => {
  check(valid() && !hub.suspended, "Phiên đã đóng hoặc quyền đã bị thu hồi.");
  check(
    !hub.runs.size && !hub.log.pending && !hub.log.syncing,
    "Chờ Hub chạy và đồng bộ xong rồi thử lại.",
  );
};
// All encrypted rows and their delivery receipt commit together. Only publish
// the in-memory view after SQLite has accepted every row.
export function commitMerge(log, rows, batch) {
  const entries = rows.map(({ id, task, kind, base, device, ...data }) =>
    log.make(task, data, { id, kind, base }),
  );
  const db = log.db;
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec(
      "CREATE TABLE IF NOT EXISTS merge_receipt(id TEXT PRIMARY KEY, digest TEXT, batch TEXT); DELETE FROM merge_receipt;",
    );
    const insert = db.prepare("INSERT INTO log(id,task,body) VALUES(?,?,?)");
    const receipt = db.prepare("INSERT INTO merge_receipt VALUES(?,?,?)");
    for (const item of entries) {
      check(!log.deleted.has(item.task) && !log.events.has(item.id), changed);
      insert.run(item.id, item.task, JSON.stringify(item));
      receipt.run(item.id, digest(item.blob), batch);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  for (const item of entries) log.apply(item);
  log.notify();
}
export class LaptopMerge {
  constructor(hub, authorize = login) {
    this.hub = hub;
    this.authorize = authorize;
    const db = hub.log.db;
    this.attention = !!db
      .prepare("SELECT v FROM meta WHERE k='mergeAttention'")
      .get()?.v;
    if (
      db.prepare("SELECT 1 FROM sqlite_master WHERE name='merge_receipt'").get()
    )
      this.pending = db
        .prepare("SELECT batch FROM merge_receipt LIMIT 1")
        .get()?.batch;
  }
  cancel() {
    const p = this.preview;
    this.preview = null;
    if (p) {
      clearTimeout(p.timer);
      void p.auth.close();
    }
  }
  delivered() {
    if (!this.pending) return;
    const { db } = this.hub.log;
    let attention = false;
    for (const r of db
      .prepare(
        "SELECT m.digest,l.seq,l.body FROM merge_receipt m LEFT JOIN log l ON l.id=m.id",
      )
      .iterate()) {
      if (r.body !== null && r.seq === null) return;
      if (r.body === null || digest(JSON.parse(r.body).blob) !== r.digest)
        attention = true;
    }
    if (!attention) replaceFile(this.hub.dir, "merged", this.pending);
    db.prepare("INSERT OR REPLACE INTO meta VALUES('mergeAttention',?)").run(
      +attention,
    );
    db.exec("DELETE FROM merge_receipt");
    this.attention = attention;
    this.pending = null;
  }
  async run(a, sid, valid) {
    check(!this.busy, "Đang hợp nhất. Hãy đợi thao tác hoàn tất.");
    this.busy = true;
    try {
      return await this.execute(a, sid, valid);
    } finally {
      this.busy = false;
    }
  }
  async execute(a, sid, valid) {
    const hub = this.hub,
      log = hub.log;
    if (a.op === "mergeCancel") {
      if (this.preview?.sid === sid && a.token === this.preview.token)
        this.cancel();
      return { ok: true };
    }
    if (a.op === "mergeRetry") {
      check(
        valid() && !hub.suspended,
        "Phiên đã đóng. Đăng nhập lại để đồng bộ.",
      );
      await hub.sync();
      ready(hub, valid);
      this.delivered();
      return { pending: !!this.pending, attention: this.attention };
    }
    check(
      !this.pending,
      "Lần hợp nhất trước còn chờ xác nhận. Hãy kiểm tra đồng bộ.",
    );
    const confirm = a.op === "mergeCommit";
    check(confirm || a.op === "mergePreview", "Thao tác không hợp lệ.");
    const { source, target, root, binding } = profiles(hub.dir);
    check(
      hub.member === target.member &&
        local(hub.dir, "vault.key") === log.key.toString("hex"),
      "Dữ liệu chung đang mở không khớp hồ sơ trên laptop. Mở lại Hub rồi thử lại.",
    );
    let session, db, key;
    try {
      if (confirm) {
        const p = this.preview;
        check(
          p &&
            p.sid === sid &&
            p.token === a.token &&
            p.until > Date.now() &&
            p.binding === binding,
          "Xem trước lại trước khi hợp nhất.",
        );
        session = p;
        this.preview = null;
        clearTimeout(p.timer);
      } else {
        this.cancel();
        const primary = await this.authorize(
          hub.dir,
          target,
          a.primaryPassword,
        );
        await primary.close();
        session = {
          auth: await this.authorize(root, source, a.laptopPassword),
          sid,
          binding,
        };
      }
      const raw = local(root, "vault.key");
      check(
        /^[a-f0-9]{64}$/.test(raw) &&
          digest(raw) === session.auth.keyHash &&
          raw !== log.key.toString("hex"),
        "Khóa dữ liệu riêng trên laptop không khớp với VPS. Chưa gộp gì.",
      );
      key = Buffer.from(raw, "hex");
      const path = join(root, "work.db");
      check(lstatSync(path).isFile(), "Không tìm thấy dữ liệu riêng của laptop.");
      db = new DatabaseSync(path, { readOnly: true });
      integrity(db);
      const cursor = db.prepare("SELECT v FROM meta WHERE k='cursor'").get().v;
      await session.auth.checkHead(cursor);
      await hub.sync();
      ready(hub, valid);
      const src = fingerprint(db),
        dst = fingerprint(log.db);
      if (confirm) check(src === session.src && dst === session.dst, changed);
      const plan = planMerge(sourceRows(db, key), log, source.member);
      if (!confirm) {
        if (!plan.additions.length) return plan.summary;
        const token = randomUUID();
        this.preview = {
          ...session,
          src,
          dst,
          token,
          until: Date.now() + 300000,
          timer: setTimeout(() => this.cancel(), 300000).unref(),
        };
        session = null;
        return { ...plan.summary, token };
      }
      check(plan.additions.length, changed);
      const batch = randomUUID(),
        folder = join(hub.dir, "merge-backups");
      if (!existsSync(folder)) mkdirSync(folder, { mode: 0o700 });
      check(lstatSync(folder).isDirectory(), "Thư mục sao lưu không an toàn.");
      const dest = join(folder, batch);
      mkdirSync(dest, { mode: 0o700 });
      await snapshot(db, join(dest, "laptop.sqlite"), src);
      await snapshot(log.db, join(dest, "primary.sqlite"), dst);
      await session.auth.checkHead(cursor);
      await hub.sync();
      ready(hub, valid);
      check(
        session.until > Date.now() &&
          profiles(hub.dir).binding === binding &&
          src === fingerprint(db) &&
          dst === fingerprint(log.db),
        changed,
      );
      commitMerge(log, plan.additions, batch);
      this.pending = batch;
      try {
        await hub.sync();
        this.delivered();
      } catch {
        /* Already committed. The normal sync loop retries the same IDs. */
      }
      return {
        ...plan.summary,
        batch,
        pending: !!this.pending,
        attention: this.attention,
      };
    } finally {
      db?.close();
      key?.fill(0);
      if (session) await session.auth.close();
    }
  }
}
