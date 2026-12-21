import { DatabaseSync } from "node:sqlite";
import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { mkdirSync } from "node:fs";
import { Ledger } from "./ledger.mjs";
const hash = (s) => createHash("sha256").update(s).digest("hex");
const valid = (s) => typeof s === "string" && /^[a-f0-9]{64}$/.test(s);
const check = (
  condition,
  msg = "Thông tin đăng nhập không đúng hoặc quyền đã hết hạn.",
) => {
  if (!condition) throw new Denied(msg);
};
class Denied extends Error {}
const day = 86400000;
export class Accounts {
  constructor(dir) {
    this.dir = dir;
    this.db = new DatabaseSync(dir + "/accounts.db");
    this.db
      .exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS people(id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,ticket TEXT,expires INTEGER,proof TEXT,wrapped TEXT,disabled INTEGER DEFAULT 0,attempts INTEGER DEFAULT 0,retry INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS companions(person TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS devices(digest TEXT PRIMARY KEY,person TEXT,until INTEGER);
 CREATE INDEX IF NOT EXISTS devices_person ON devices(person);`);
    this.ledgers = new Map();
    this.challenges = new Map();
  }
  actor(id) {
    return this.db.prepare("SELECT 1 FROM companions WHERE person=?").get(id)
      ? "owner"
      : id;
  }
  get(id) {
    return this.db.prepare("SELECT * FROM people WHERE id=?").get(id);
  }
  device(token) {
    if (!valid(token)) return;
    return this.db
      .prepare(
        "SELECT person FROM devices JOIN people ON people.id=devices.person WHERE digest=? AND until>? AND disabled=0",
      )
      .get(hash(token), Date.now())?.person;
  }
  store(id) {
    if (!/^[0-9a-f-]{36}$/.test(id)) throw Error("Invalid scope");
    if (!this.ledgers.has(id)) {
      const path = this.dir + "/people/" + id;
      mkdirSync(path, { recursive: true, mode: 0o700 });
      this.ledgers.set(id, new Ledger(path));
    }
    return this.ledgers.get(id);
  }
  act(a, admin, token) {
    const db = this.db,
      now = Date.now();
    if (a.op === "owner" && admin)
      return { email: this.get("owner")?.email || "" };
    if (a.op === "session") {
      check(this.device(token));
      return { ok: true };
    }
    if (a.op === "logout") {
      if (valid(token))
        db.prepare("DELETE FROM devices WHERE digest=?").run(hash(token));
      return { ok: true };
    }
    const email =
      typeof a.email === "string" ? a.email.trim().toLowerCase() : "";
    const validateEmail = () =>
      check(
        email.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
        "Email không hợp lệ.",
      );
    if (admin && this.get("owner")) {
      if (a.op === "list")
        return {
          members: db
            .prepare(
              "SELECT id,email,expires,proof IS NOT NULL AS active,disabled FROM people WHERE id!='owner' ORDER BY rowid DESC",
            )
            .all(),
        };
      if (a.op === "companion") {
        const id = randomUUID(),
          ticket = randomBytes(32).toString("hex"),
          email = "may-" + id.slice(0, 12) + "@device.local";
        db.prepare(
          "INSERT INTO people(id,email,ticket,expires) VALUES(?,?,?,?)",
        ).run(id, email, hash(ticket), now + day);
        db.prepare("INSERT INTO companions VALUES(?)").run(id);
        return { id, ticket, email, expires: now + day };
      }
      if (a.op === "invite") {
        validateEmail();
        check(
          !db.prepare("SELECT 1 FROM people WHERE email=?").get(email),
          "Email đã được mời hoặc đã đăng ký.",
        );
        const id = randomUUID(),
          ticket = randomBytes(32).toString("hex"),
          expires = now + day;
        db.prepare(
          "INSERT INTO people(id,email,ticket,expires) VALUES(?,?,?,?)",
        ).run(id, email, hash(ticket), expires);
        return { id, email, ticket, expires };
      }
      if (["disable", "enable", "cancel"].includes(a.op)) {
        const u = this.get(a.id);
        check(u && u.id !== "owner");
        if (a.op === "cancel") {
          check(!u.proof, "Lời mời đã được dùng.");
          db.prepare("DELETE FROM companions WHERE person=?").run(u.id);
          db.prepare("DELETE FROM people WHERE id=?").run(u.id);
        } else {
          check(u.proof);
          db.prepare("UPDATE people SET disabled=? WHERE id=?").run(
            +(a.op === "disable"),
            u.id,
          );
          db.prepare("DELETE FROM devices WHERE person=?").run(u.id);
        }
        return { ok: true };
      }
    }
    if (
      admin &&
      a.op === "register" &&
      typeof a.id === "string" &&
      a.id !== "owner" &&
      this.actor(a.id) === "owner"
    ) {
      return this.act(a, false);
    }
    if (a.op === "challenge") {
      const id = admin ? "owner" : a.id;
      check(admin || (typeof id === "string" && /^[a-f0-9-]{36}$/.test(id)));
      for (const [k, v] of this.challenges)
        if (v.expires <= now) this.challenges.delete(k);
      check(this.challenges.size < 2048);
      const challenge = randomBytes(32).toString("hex");
      this.challenges.set(challenge, { id, expires: now + 90000 });
      return { challenge };
    }
    check(["register", "login"].includes(a.op) && valid(a.proof));
    validateEmail();
    const id = admin ? "owner" : a.id;
    check(admin || (/^[0-9a-f-]{36}$/.test(id) && typeof id === "string"));
    let u = this.get(id);
    if (admin && !u && a.op === "register") {
      db.prepare("INSERT INTO people(id,email) VALUES('owner',?)").run(email);
      u = this.get(id);
    }
    check(u && !u.disabled);
    check(u.retry <= now, "Quá nhiều lần thử. Vui lòng đợi 5 phút.");
    const register = a.op === "register";
    const challenge = this.challenges.get(a.challenge);
    if (!register) this.challenges.delete(a.challenge);
    const matches = register
      ? !u.proof &&
        (admin ||
          (u.expires > now && valid(a.ticket) && hash(a.ticket) === u.ticket))
      : u.proof &&
        challenge?.id === id &&
        challenge.expires > now &&
        timingSafeEqual(
          createHmac("sha256", Buffer.from(u.proof, "hex"))
            .update(a.challenge)
            .digest(),
          Buffer.from(a.proof, "hex"),
        );
    if (!matches || u.email !== email) {
      if (u.retry && u.retry <= now) u.attempts = 0;
      const n = u.attempts + 1;
      db.prepare("UPDATE people SET attempts=?,retry=? WHERE id=?").run(
        n,
        n >= 6 ? now + 300000 : 0,
        id,
      );
      throw new Denied(
        register
          ? "Lời mời không hợp lệ, đã hết hạn hoặc đã được dùng."
          : "Email hoặc mật khẩu chưa đúng.",
      );
    }
    if (register) {
      check(
        admin ||
          (typeof a.wrapped === "string" &&
            /^[a-zA-Z0-9+/=]{90,240}$/.test(a.wrapped)),
      );
      db.prepare(
        "UPDATE people SET proof=?,wrapped=?,ticket=NULL WHERE id=?",
      ).run(hash(a.proof), admin ? null : a.wrapped, id);
    }
    db.prepare("UPDATE people SET attempts=0,retry=0 WHERE id=?").run(id);
    if (admin) return { email };
    const access = randomBytes(32).toString("hex");
    db.prepare("DELETE FROM devices WHERE until<=?").run(now);
    db.prepare("INSERT INTO devices VALUES(?,?,?)").run(
      hash(access),
      id,
      now + 30 * day,
    );
    return { email, access, wrapped: this.get(id).wrapped };
  }
  async handle(req, res, admin, token) {
    const reply = (status, v) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(v));
    };
    try {
      check(req.method === "POST");
      let raw = "";
      req.setEncoding("utf8");
      for await (const b of req) {
        raw += b;
        check(raw.length <= 4096);
      }
      const a = JSON.parse(raw);
      if (!admin)
        check(a.id === req.headers["x-hub-person"] && typeof a.id === "string");
      reply(200, this.act(a, admin, token));
    } catch (e) {
      reply(403, {
        error:
          e instanceof Denied ? e.message : "Yêu cầu tài khoản không hợp lệ.",
      });
    }
  }
}
