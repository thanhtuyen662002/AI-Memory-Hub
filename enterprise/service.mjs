import { DatabaseSync, backup } from "node:sqlite";
import {
  createHmac,
  createHash,
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { existsSync, renameSync, readdirSync, unlinkSync } from "node:fs";
import { TOTP, Secret } from "otpauth";
import { seal, open } from "../agent/log.mjs";

const day = 86400000,
  remembered = 30 * day,
  token = () => randomBytes(32).toString("hex");
export const digest = (s) => createHash("sha256").update(s).digest("hex");
const emailOf = (v) => (typeof v === "string" ? v.trim().toLowerCase() : "");
const hex = (v) => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
const uuid = (v) => typeof v === "string" && /^[a-f0-9-]{36}$/.test(v);
const blob = (v, n = 100000) =>
  typeof v === "string" &&
  v.length >= 40 &&
  v.length <= n &&
  /^[a-zA-Z0-9+/]+={0,2}$/.test(v);
const invalid = "Email, mật khẩu hoặc mã xác minh chưa đúng.";
export class Fault extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function check(ok, status = 400, message = "Yêu cầu không hợp lệ.") {
  if (!ok) throw new Fault(status, message);
}
function validate(email) {
  check(
    email.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    400,
    "Kiểm tra lại địa chỉ email.",
  );
}
const hashProof = (proof, salt) =>
  promisify(scrypt)(proof, salt, 32, {
    N: 131072,
    r: 8,
    p: 1,
    maxmem: 160 * 1024 * 1024,
  });
const stage = (email) => ({ id: email, kind: "totp" });
export function createPortal(dir, key, workspace) {
  check(Buffer.isBuffer(key) && key.length === 32);
  const db = new DatabaseSync(dir + "/web.db");
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA secure_delete=ON; PRAGMA busy_timeout=4000;
 CREATE TABLE IF NOT EXISTS users(email TEXT PRIMARY KEY,role TEXT,team TEXT,blocked INTEGER DEFAULT 0,
 ticket TEXT UNIQUE,expiry INTEGER,salt TEXT,proof BLOB,wrapped TEXT,pub TEXT,otp TEXT,counter INTEGER DEFAULT -1,rescue TEXT);
 CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,digest TEXT UNIQUE,email TEXT,created INTEGER,seen INTEGER,device TEXT);
 CREATE TABLE IF NOT EXISTS remembered(id TEXT PRIMARY KEY,until INTEGER,device TEXT);
 CREATE TABLE IF NOT EXISTS records(seq INTEGER PRIMARY KEY AUTOINCREMENT,email TEXT,id TEXT,rev INTEGER,body TEXT,at INTEGER,UNIQUE(email,id));
 CREATE INDEX IF NOT EXISTS by_user ON records(email,seq);
 CREATE TABLE IF NOT EXISTS shares(id TEXT PRIMARY KEY,sender TEXT,recipient TEXT,team TEXT,pub TEXT,body TEXT,at INTEGER);
 CREATE INDEX IF NOT EXISTS inbox ON shares(recipient,at);
 CREATE TABLE IF NOT EXISTS audit(at INTEGER,actor TEXT,event TEXT,target TEXT);
 CREATE TABLE IF NOT EXISTS limits(id TEXT PRIMARY KEY,start INTEGER,hits INTEGER);`);
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const user = (email) => get("SELECT * FROM users WHERE email=?", email);
  const hub = workspace?.(dir, key, db);
  const pairs = new Map();
  function deviceSession(ctx) {
    check(hex(ctx.access) && uuid(ctx.sid), 401);
    const { u, s } = session({ cookie: "native:" + ctx.access, sid: ctx.sid });
    return { u, s };
  }
  async function device(a, ctx) {
    check(hub && typeof a?.op === "string");
    if (a.op === "enroll") {
      limit("device-ip:" + ctx.ip, 12);
      // The permission works once, and only for the Hub that asked for it.
      const hash = typeof a.code === "string" ? digest(a.code) : "";
      const [email, pair] =
        [...pairs].find(([, v]) => v.hash === hash) || [];
      check(
        pair &&
          pair.until > Date.now() &&
          typeof a.verifier === "string" &&
          digest(a.verifier) === pair.challenge,
        403,
        "Lượt cho phép này đã hết hạn hoặc đã sử dụng.",
      );
      pairs.delete(email);
      const source = get(
        "SELECT 1 FROM sessions s LEFT JOIN remembered r ON r.id=s.id WHERE s.id=? AND s.email=? AND (r.until>? OR (r.id IS NULL AND s.created>? AND s.seen>?))",
        pair.sid,
        email,
        Date.now(),
        Date.now() - day / 2,
        Date.now() - 1800000,
      );
      check(source && !user(email)?.blocked, 403);
      const r = hub.room(email),
        access = token(),
        sid = randomUUID(),
        now = Date.now();
      run(
        "INSERT INTO sessions VALUES(?,?,?,?,?,?)",
        sid,
        digest("native:" + access),
        email,
        now,
        now,
        "Finora Windows",
      );
      if (a.keep === true) {
        run("INSERT INTO remembered VALUES(?,?,'')", sid, now + remembered);
        run(
          "DELETE FROM sessions WHERE email=? AND id IN (SELECT id FROM remembered WHERE device='') AND id NOT IN (SELECT s.id FROM sessions s JOIN remembered r ON r.id=s.id WHERE s.email=? AND r.device='' ORDER BY s.created DESC,s.rowid DESC LIMIT 12)",
          email,
          email,
        );
      }
      audit(email, a.keep === true ? "Ghép và ghi nhớ Windows" : "Ghép Windows");
      return {
        access,
        sid,
        email,
        id: r.id,
        vault: r.hub.log.key.toString("hex"),
      };
    }
    const { u, s } = deviceSession(ctx);
    limit("native:" + s.id, 150, 60000);
    if (a.op === "hybrid" && a.data?.op === "start")
      limit("jobs:" + u.email, 24, 60000);
    if (a.op === "logout") {
      run("DELETE FROM sessions WHERE id=?", s.id);
      return { ok: true };
    }
    try {
      const v = await hub.device(u.email, a);
      deviceSession(ctx);
      return v;
    } catch (e) {
      if (e instanceof Fault) throw e;
      throw new Fault(
        400,
        e.code || e instanceof TypeError
          ? "Không thể đồng bộ máy."
          : e.message.slice(0, 200),
      );
    }
  }
  function atomic(fn) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const v = fn();
      db.exec("COMMIT");
      return v;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function audit(actor, event, target = actor) {
    run("INSERT INTO audit VALUES(?,?,?,?)", Date.now(), actor, event, target);
  }
  function invite(email, role, team, ticket) {
    validate(email);
    check(
      !user(email),
      409,
      "Email đã có tài khoản hoặc lời mời. Hãy hủy lời mời cũ nếu cần mời lại.",
    );
    check(
      hex(ticket) &&
        typeof team === "string" &&
        team.trim() &&
        team.length <= 48,
    );
    run(
      "INSERT INTO users(email,role,team,ticket,expiry,salt) VALUES(?,?,?,?,?,?)",
      email,
      role,
      team.trim(),
      ticket,
      Date.now() + day,
      token(),
    );
  }
  function bootstrap(email, ticket) {
    return atomic(() => {
      check(!get("SELECT 1 FROM users"), 409, "Đã khởi tạo.");
      invite(emailOf(email), "admin", "Finora", ticket);
    });
  }
  let busy = 0,
    lastSweep = 0;
  const pending = new Map();
  function limit(k, max, window = 300000) {
    const now = Date.now();
    if (now - lastSweep > 60000) {
      run("DELETE FROM limits WHERE start<?", now - 600000);
      lastSweep = now;
    }
    const v = get("SELECT * FROM limits WHERE id=?", k);
    if (!v || v.start < now - window)
      run("INSERT OR REPLACE INTO limits VALUES(?,?,1)", k, now);
    else {
      check(v.hits < max, 429, "Quá nhiều lần thử. Vui lòng đợi vài phút.");
      run("UPDATE limits SET hits=hits+1 WHERE id=?", k);
    }
  }
  function session(ctx) {
    const s = get(
      "SELECT * FROM sessions WHERE digest=? AND id=?",
      digest(ctx.cookie || ""),
      ctx.sid || "",
    );
    const u = s && user(s.email);
    const now = Date.now(),
      kept = s && get("SELECT * FROM remembered WHERE id=?", s.id);
    check(
      u &&
        !u.blocked &&
        (kept
          ? kept.until > now
          : s.created > now - day / 2 && s.seen > now - 1800000),
      401,
      "Phiên đã hết hạn. Hãy đăng nhập lại.",
    );
    if (now - s.seen > 30000)
      run("UPDATE sessions SET seen=? WHERE id=?", now, s.id);
    // A kept Windows device has no key here. It lasts while it is being used.
    if (kept?.device === "" && kept.until < now + remembered - day / 24)
      run("UPDATE remembered SET until=? WHERE id=?", now + remembered, s.id);
    return { u, s, kept };
  }
  function otpCheck(u, code) {
    const totp = new TOTP({
      secret: open(key, { ...stage(u.email), blob: u.otp }),
    });
    const timestamp = Date.now();
    const delta =
      typeof code === "string" && /^\d{6}$/.test(code)
        ? totp.validate({
            token: code,
            timestamp,
            window: 1,
            afterCounter: u.counter,
          })
        : null;
    if (delta === null || totp.counter({ timestamp }) + delta <= u.counter) {
      check(
        u.rescue &&
          typeof code === "string" &&
          timingSafeEqual(Buffer.from(digest(code)), Buffer.from(u.rescue)),
        403,
        "Mã xác minh chưa đúng hoặc đã sử dụng.",
      );
      run(
        "UPDATE users SET rescue=NULL,otp=NULL,counter=-1 WHERE email=?",
        u.email,
      );
      run("DELETE FROM sessions WHERE email=?", u.email);
      audit(u.email, "Dùng mã khôi phục");
    } else
      run(
        "UPDATE users SET counter=? WHERE email=?",
        totp.counter({ timestamp }) + delta,
        u.email,
      );
  }
  function ticketUser(a) {
    const u =
      hex(a.ticket) &&
      get(
        "SELECT * FROM users WHERE ticket=? AND proof IS NULL AND expiry>?",
        digest(a.ticket),
        Date.now(),
      );
    check(
      u && !u.blocked,
      403,
      "Liên kết đã hết hạn, đã dùng hoặc bị hủy. Hãy xin lời mời mới.",
    );
    return u;
  }
  const fake = (email) =>
    createHmac("sha256", key)
      .update("salt:" + email)
      .digest("hex");
  async function confirmOwner(u, a) {
    check(hex(a.proof));
    limit("email:" + digest(u.email), 10);
    check(busy < 3, 429, "Máy chủ đang bận, hãy thử lại sau ít giây.");
    busy++;
    let hash;
    try {
      hash = await hashProof(a.proof, u.salt);
    } finally {
      busy--;
    }
    atomic(() => {
      const now = user(u.email);
      check(
        now && !now.blocked && now.salt === u.salt && timingSafeEqual(hash, now.proof),
        403,
        "Mật khẩu chưa đúng.",
      );
      if (!now.otp) return;
      // A recovery code ends every session, so it belongs to signing in only.
      check(/^\d{6}$/.test(a.code || ""), 403, "Nhập mã 6 chữ số từ ứng dụng xác thực.");
      otpCheck(now, a.code);
    });
  }
  async function auth(a, ctx) {
    const email = emailOf(a.email);
    const registering = a.op === "activate";
    validate(email);
    check(hex(a.proof));
    const before = registering ? ticketUser(a) : user(email);
    if (registering) check(before.email === email, 403, invalid);
    const salt = before?.salt || fake(email);
    limit("email:" + digest(email), 10);
    check(busy < 3, 429, "Máy chủ đang bận, hãy thử lại sau ít giây.");
    busy++;
    let hash;
    try {
      hash = await hashProof(a.proof, salt);
    } finally {
      busy--;
    }
    const cookie = token();
    const result = atomic(() => {
      let u = registering ? ticketUser(a) : user(email);
      check(
        u && !u.blocked && u.email === email && u.salt === salt,
        403,
        invalid,
      );
      if (registering) {
        check(
          blob(a.wrapped, 4096) &&
            blob(a.pub, 128) &&
            Buffer.from(a.pub, "base64").length === 65,
        );
        run(
          "UPDATE users SET proof=?,wrapped=?,pub=?,ticket=NULL,expiry=NULL WHERE email=?",
          hash,
          a.wrapped,
          a.pub,
          email,
        );
        audit(email, "Kích hoạt");
      } else {
        check(u.proof && timingSafeEqual(hash, u.proof), 403, invalid);
        if (u.otp) {
          if (!a.code) return { needCode: true };
          otpCheck(u, a.code);
        }
      }
      u = user(email);
      const sid = randomUUID(),
        now = Date.now();
      run("DELETE FROM limits WHERE id=?", "email:" + digest(email));
      run("DELETE FROM remembered WHERE until<?", now);
      run(
        "DELETE FROM sessions WHERE ((created<? OR seen<?) AND id NOT IN (SELECT id FROM remembered)) OR digest=?",
        now - day / 2,
        now - 1800000,
        digest(ctx.cookie || ""),
      );
      run(
        "INSERT INTO sessions VALUES(?,?,?,?,?,?)",
        sid,
        digest(cookie),
        email,
        now,
        now,
        String(ctx.device || "").slice(0, 160),
      );
      run(
        "DELETE FROM sessions WHERE email=? AND id NOT IN (SELECT id FROM remembered WHERE device='') AND id NOT IN (SELECT id FROM sessions WHERE email=? AND id NOT IN (SELECT id FROM remembered WHERE device='') ORDER BY created DESC,rowid DESC LIMIT 12)",
        email,
        email,
      );
      const device =
        a.remember === true ? randomBytes(32).toString("base64") : undefined;
      if (device)
        run(
          "INSERT INTO remembered VALUES(?,?,?)",
          sid,
          now + remembered,
          seal(key, { id: sid, kind: "device" }, device),
        );
      // Signing out, revoking and changing the password only delete sessions.
      run("DELETE FROM remembered WHERE id NOT IN (SELECT id FROM sessions)");
      audit(email, device ? "Đăng nhập và ghi nhớ máy" : "Đăng nhập");

      return {
        device,
        sid,
        email,
        role: u.role,
        team: u.team,
        wrapped: u.wrapped,
        pub: u.pub,
        mfa: !!u.otp,
      };
    });
    if (result.sid)
      ctx.setCookie(cookie, result.device ? remembered / 1000 : undefined);
    return result;
  }
  async function act(a, ctx) {
    check(a && typeof a.op === "string");
    if (["salt", "invitation", "activate", "login"].includes(a.op)) {
      limit("ip:" + ctx.ip, 100);
      if (a.op === "salt") {
        const email = emailOf(a.email);
        validate(email);
        return { salt: user(email)?.salt || fake(email) };
      }
      if (a.op === "invitation") {
        const { email, salt } = ticketUser(a);
        return { email, salt };
      }
      return auth(a, ctx);
    }
    const { u, s, kept } = session(ctx),
      email = u.email;
    limit("requests:" + s.id, 200, 60000);
    if (a.op === "resume") {
      check(kept, 401, "Phiên đã hết hạn. Hãy đăng nhập lại.");
      return {
        sid: s.id,
        email,
        role: u.role,
        team: u.team,
        wrapped: u.wrapped,
        pub: u.pub,
        salt: u.salt,
        mfa: !!u.otp,
        device: open(key, { id: s.id, kind: "device", blob: kept.device }),
      };
    }
    if (a.op === "hub" && hub) {
      try {
        if (a.data?.op === "codexToken") {
          const {id, name, token} = a.data;
          check(a.data.consent === true && !a.data.action && !a.data.ticket,400);
          limit("codex-token:"+email,6);
          check(Date.now()-s.created < 900000,403,
            "Hãy đăng nhập lại Finora. Bạn có thể kết nối hoặc thay token trong 15 phút đầu phiên.");
          const {ticket} = await hub.codexToken(email,s.id,{action:"verify",id,name,token});
          try { session(ctx); }
          catch (err) {
            await hub.codexToken(email,s.id,{action:"cancel",ticket}).catch(()=>{});
            throw err;
          }
          const result = await hub.codexToken(email,s.id,{action:"commit",ticket});
          audit(email,id ? "Thay Codex Access Token" : "Kết nối Codex bằng Access Token");
          return {id:result.id};
        }
        if (a.data?.op === "codexBrowser") {
          const { action, id } = a.data;
          check(["begin", "finish", "cancel"].includes(action), 400);
          if (action === "begin") {
            limit("browser:" + email, 5);
            check(Date.now() - s.created < 900000, 403,
              "Đăng nhập lại Finora để kết nối Codex trong 15 phút đầu phiên.");
          }
          const result = await hub.browser(email, s.id, a.data);
          session(ctx);
          if (action !== "finish") return result;
          const saved = await hub.browser(email, s.id, { action: "commit", id });
          audit(email, "Kết nối Codex qua trình duyệt");
          return saved;
        }
        if (a.data?.op === "pairWindows") {
          limit("pair:" + email, 12);
          check(hex(a.data.challenge));
          // A session left open for a while must prove it is still the owner.
          if (Date.now() - s.created >= 900000) {
            if (!a.data.proof) return { needPassword: true, needCode: !!u.otp };
            await confirmOwner(u, a.data);
            session(ctx);
          }
          const code = randomBytes(12).toString("hex");
          pairs.set(email, {
            hash: digest(code),
            until: Date.now() + 120000,
            sid: s.id,
            challenge: a.data.challenge,
          });
          return { code };
        }
        if (a.data?.op === "run") limit("jobs:" + email, 24, 60000);
        if (a.data?.op === "preview") limit("imports:" + email, 10, 60000);
        if (a.data?.op === "backup") limit("backups:" + email, 5, 60000);
        if (
          a.data?.op === "hybrid" &&
          ["add", "versions", "limits", "upgrade", "teamSend"].includes(
            a.data.action,
          )
        )
          limit("profiles:" + email, 30, 60000);
        const result =
          a.data?.op === "infra"
            ? hub.status()
            : await hub.dispatch(email, a.data);
        session(ctx);
        return result;
      } catch (e) {
        if (e instanceof Fault) throw e;
        throw new Fault(
          400,
          e.code || e instanceof TypeError
            ? "Không thực hiện được thao tác. Kiểm tra kết nối và dữ liệu."
            : String(e.message).slice(0, 250),
        );
      }
    }
    if (a.op === "password") {
      check(
        hex(a.proof) &&
          hex(a.next) &&
          hex(a.salt) &&
          a.salt !== u.salt &&
          a.next !== a.proof &&
          blob(a.wrapped, 4096),
      );
      limit("change:" + email, 6);
      check(busy < 3, 429, "Máy chủ đang bận, hãy thử lại sau ít giây.");
      busy++;
      let newHash;
      try {
        const oldHash = await hashProof(a.proof, u.salt);
        check(
          timingSafeEqual(oldHash, u.proof),
          403,
          "Mật khẩu hiện tại chưa đúng.",
        );
        newHash = await hashProof(a.next, a.salt);
      } finally {
        busy--;
      }
      return atomic(() => {
        const { u: current } = session(ctx);
        check(
          current.salt === u.salt && current.otp === u.otp,
          409,
          "Thông tin bảo mật đã thay đổi. Hãy đăng nhập lại.",
        );
        if (current.otp) {
          check(
            typeof a.code === "string" && /^\d{6}$/.test(a.code),
            403,
            "Nhập mã xác minh từ ứng dụng.",
          );
          otpCheck(current, a.code);
        }
        run(
          "UPDATE users SET salt=?,proof=?,wrapped=? WHERE email=?",
          a.salt,
          newHash,
          a.wrapped,
          email,
        );
        run("DELETE FROM sessions WHERE email=?", email);
        audit(email, "Đổi mật khẩu");
        return {};
      });
    }
    if (a.op === "logout") {
      run("DELETE FROM sessions WHERE id=?", s.id);
      ctx.setCookie("");
      return {};
    }
    if (a.op === "sessions")
      return {
        items: all(
          "SELECT s.id,s.device,s.created,s.seen,r.until FROM sessions s LEFT JOIN remembered r ON r.id=s.id WHERE s.email=? AND (r.until>? OR (r.id IS NULL AND s.seen>? AND s.created>?)) ORDER BY s.seen DESC",
          email,
          Date.now(),
          Date.now() - 1800000,
          Date.now() - day / 2,
        ),
      };
    if (a.op === "revoke") {
      check(uuid(a.id) && a.id !== s.id);
      run("DELETE FROM sessions WHERE id=? AND email=?", a.id, email);
      audit(email, "Thu hồi phiên");
      return {};
    }
    if (a.op === "setup") {
      check(
        !u.otp && Date.now() - s.created < 900000,
        403,
        "Hãy đăng nhập lại trước khi bật xác minh.",
      );
      for (const [id, v] of pending)
        if (v.until < Date.now()) pending.delete(id);
      const totp = new TOTP({
        issuer: "Finora Memory",
        label: email,
        secret: new Secret({ size: 20 }),
      });
      pending.set(s.id, { totp, until: Date.now() + 300000 });
      return { uri: totp.toString(), secret: totp.secret.base32 };
    }
    if (a.op === "confirm") {
      limit("otp:" + email, 8);
      const t = pending.get(s.id),
        timestamp = Date.now();
      check(
        !u.otp && t?.until > timestamp,
        400,
        "Mã QR đã hết hạn. Hãy tạo lại.",
      );
      const delta =
        typeof a.code === "string" && /^\d{6}$/.test(a.code)
          ? t.totp.validate({ token: a.code, timestamp, window: 1 })
          : null;
      check(delta !== null, 400, "Kiểm tra mã 6 chữ số trên điện thoại.");
      const rescue = token().slice(0, 32);
      atomic(() => {
        run(
          "UPDATE users SET otp=?,counter=?,rescue=? WHERE email=?",
          seal(key, stage(email), t.totp.secret.base32),
          t.totp.counter({ timestamp }) + delta,
          digest(rescue),
          email,
        );
        run("DELETE FROM sessions WHERE email=? AND id<>?", email, s.id);
        audit(email, "Bật xác minh hai bước");
      });
      pending.delete(s.id);
      return { rescue };
    }

    if (a.op === "sync") {
      check(Number.isSafeInteger(a.after) && a.after >= 0);
      const items = all(
        "SELECT seq,id,rev,body,at FROM records WHERE email=? AND seq>? ORDER BY seq LIMIT 32",
        email,
        a.after,
      );
      return { items };
    }
    if (a.op === "write") {
      limit("edit:" + email, 120, 60000);
      check(
        uuid(a.id) && Number.isSafeInteger(a.rev) && a.rev > 0 && blob(a.body),
      );
      return atomic(() => {
        const prev = get(
          "SELECT rev,body FROM records WHERE email=? AND id=?",
          email,
          a.id,
        );
        if (prev?.body === a.body && prev.rev === a.rev) return {};
        check(
          (prev?.rev || 0) + 1 === a.rev,
          409,
          "Có phiên bản mới trên máy khác. Hãy lưu thành bản sao để giữ cả hai.",
        );
        check(
          get(
            "SELECT COALESCE(SUM(length(body)),0) AS size FROM records WHERE email=?",
            email,
          ).size -
            (prev?.body.length || 0) +
            a.body.length <=
            64 * 1024 * 1024,
          413,
          "Kho cá nhân đã đầy.",
        );
        run(
          "INSERT OR REPLACE INTO records(email,id,rev,body,at) VALUES(?,?,?,?,?)",
          email,
          a.id,
          a.rev,
          a.body,
          Date.now(),
        );
        return {};
      });
    }
    if (a.op === "team") {
      return {
        people: all(
          "SELECT email,pub FROM users WHERE team=? AND email<>? AND blocked=0 AND proof IS NOT NULL ORDER BY email",
          u.team,
          email,
        ),
        items: all(
          "SELECT id,sender,pub,body,at FROM shares WHERE recipient=? AND team=? ORDER BY at DESC LIMIT 40",
          email,
          u.team,
        ),
      };
    }
    if (a.op === "share") {
      limit("share:" + email, 30);
      const target = user(emailOf(a.email));
      check(
        target?.pub &&
          !target.blocked &&
          target.team === u.team &&
          target.email !== email &&
          target.pub === a.pub,
        403,
        "Người nhận không còn trong nhóm.",
      );
      check(uuid(a.id) && blob(a.body));
      check(
        get("SELECT COUNT(*) n FROM shares WHERE sender=?", email).n < 500,
        413,
        "Đã đạt giới hạn chia sẻ.",
      );
      check(
        !get("SELECT 1 FROM shares WHERE id=?", a.id),
        409,
        "Bản sao đã được gửi.",
      );
      run(
        "INSERT INTO shares VALUES(?,?,?,?,?,?,?)",
        a.id,
        email,
        target.email,
        u.team,
        u.pub,
        a.body,
        Date.now(),
      );
      return {};
    }
    if (a.op === "dismiss") {
      check(uuid(a.id));
      run("DELETE FROM shares WHERE recipient=? AND id=?", email, a.id);
      return {};
    }
    check(
      u.role === "admin" && u.otp,
      403,
      "Chỉ quản trị viên đã bật xác minh hai bước có thể quản lý thành viên.",
    );
    const target = emailOf(a.email);
    if (a.op === "admin")
      return {
        people: all(
          "SELECT email,team,role,blocked,expiry,proof IS NOT NULL AS active,otp IS NOT NULL AS mfa FROM users ORDER BY email",
        ),
        events: all("SELECT * FROM audit ORDER BY rowid DESC LIMIT 40"),
      };
    if (a.op === "invite") {
      const secret = token();
      invite(target, "member", a.team, digest(secret));
      audit(email, "Mời", target);
      return { ticket: secret };
    }
    const other = user(target);
    check(other && other.role === "member");
    if (a.op === "cancel") {
      check(!other.proof, 409, "Tài khoản đã kích hoạt.");
      run("DELETE FROM users WHERE email=? AND proof IS NULL", target);
      audit(email, "Hủy lời mời", target);
      return {};
    }
    if (a.op === "block" || a.op === "unblock") {
      check(other.proof);
      atomic(() => {
        run(
          "UPDATE users SET blocked=? WHERE email=?",
          +(a.op === "block"),
          target,
        );
        run("DELETE FROM sessions WHERE email=?", target);
        audit(email, a.op === "block" ? "Khóa" : "Mở khóa", target);
      });
      if (a.op === "block") hub?.stop(target);
      return {};
    }
    throw new Fault(404, "Không tìm thấy thao tác.");
  }
  async function snapshot() {
    const name = new Date().toISOString().slice(0, 10) + ".sqlite";
    if (existsSync(dir + "/" + name)) return;
    await backup(db, dir + "/backup.tmp");
    renameSync(dir + "/backup.tmp", dir + "/" + name);
    for (const old of readdirSync(dir)
      .filter((x) => /^\d{4}-\d\d-\d\d\.sqlite$/.test(x))
      .sort()
      .slice(0, -14))
      unlinkSync(dir + "/" + old);
  }
  return {
    act,
    device,
    deviceSession,
    bootstrap,
    snapshot,
    authenticated: (ctx) => session(ctx),
    close: () => {
      hub?.close();
      db.close();
    },
  };
}
