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
const plain = (v) =>
  typeof v === "string" ? v.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 48) : "";
const blob = (v, n = 100000) =>
  typeof v === "string" &&
  v.length >= 40 &&
  v.length <= n &&
  /^[a-zA-Z0-9+/]+={0,2}$/.test(v);
const invalid = "Email hoặc mật khẩu chưa đúng.";
export class Fault extends Error {
  // `more` goes to the page next to the message.
  constructor(status, message, more) {
    super(message);
    this.status = status;
    this.more = more;
  }
}
function check(ok, status = 400, message = "Yêu cầu không hợp lệ.", more) {
  if (!ok) throw new Fault(status, message, more);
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
 CREATE TABLE IF NOT EXISTS machines(id TEXT PRIMARY KEY,name TEXT);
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
  // What still waits for this person's next message ends. Signing out never
  // depends on it.
  const rest = (email, stop) => void hub?.rest?.(email, stop);
  // Pages that wait for news are asked who they are only when they get some. So
  // that one whose session was just ended does not stay open, all answer now.
  const wake = (email) => hub?.wake?.(email);
  const pairs = new Map();
  function deviceSession(ctx) {
    check(hex(ctx.access) && uuid(ctx.sid), 401);
    const { u, s } = session({ cookie: "native:" + ctx.access, sid: ctx.sid });
    return { u, s };
  }
  // Kept apart from the sessions, so the release before this one still runs.
  function named(id, name) {
    if (name && get("SELECT name FROM machines WHERE id=?", id)?.name !== name)
      run("INSERT OR REPLACE INTO machines VALUES(?,?)", id, name);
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
      const name = plain(a.name);
      named(sid, name);
      audit(email, "Kết nối máy", name || "Hub Windows");
      return {
        access,
        sid,
        email,
        id: r.id,
        vault: r.hub.log.key.toString("hex"),
      };
    }
    const { u, s } = deviceSession(ctx);
    pace(s.id, 150);
    if(a.op==="projectChallenge")return {salt:u.salt,email:u.email,otp:!!u.otp};
    if(a.op==="confirmProject"){
      await confirmOwner(u,a);
      deviceSession(ctx);
      return {verified:true};
    }
    // A PC connected before names were sent tells its own with every pulse.
    if (a.op === "hybrid" && a.data?.op === "pulse") named(s.id, plain(a.data.name));
    if (a.op === "hybrid" && a.data?.op === "start")
      limit("jobs:" + u.email, 24, 60000);
    if (a.op === "logout") {
      run("DELETE FROM sessions WHERE id=?", s.id);
      rest(u.email);
      return { ok: true };
    }
    try {
      const v = await hub.device(u.email, a);
      deviceSession(ctx);
      return v;
    } catch (e) {
      if (e instanceof Fault) throw e;
      const { kind, stale, account } = e;
      throw new Fault(
        e.transient ? 503 : 400,
        e.code || e instanceof TypeError
          ? "Không thể đồng bộ máy."
          : e.message.slice(0, 200),
        { kind, stale, account },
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
      "Email này đã có tài khoản hoặc lời mời.",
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
  const pending = new Map(),
    pages = new Map(),
    proven = new Map();
  // An open page asks all the time. Counting that needs no disk.
  function pace(sid, max) {
    const now = Date.now(),
      v = pages.get(sid);
    if (v?.start > now - 60000)
      check(++v.hits <= max, 429, "Quá nhiều yêu cầu. Đợi một phút rồi thử lại.");
    else {
      if (pages.size > 999) pages.clear();
      pages.set(sid, { start: now, hits: 1 });
    }
  }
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
    // The 30 days start again with every use. A Windows device has no cookie.
    if (kept?.until < now + remembered - day / 24) {
      run("UPDATE remembered SET until=? WHERE id=?", now + remembered, s.id);
      if (kept.device) ctx.setCookie(ctx.cookie, remembered / 1000);
    }
    return { u, s, kept };
  }
  // Signing in or giving the password again counts for 15 minutes.
  function fresh(u, s) {
    check(
      Math.max(s.created, proven.get(s.id) || 0) > Date.now() - 900000,
      403,
      "Nhập lại mật khẩu để tiếp tục.",
      { confirm: true, needCode: !!u.otp },
    );
  }
  // Returns true when the recovery code was used instead of the app.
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
        (/^\d{6}$/.test(code) ? "Mã xác minh" : "Mã khôi phục") + " chưa đúng hoặc đã sử dụng.",
      );
      run(
        "UPDATE users SET rescue=NULL,otp=NULL,counter=-1 WHERE email=?",
        u.email,
      );
      run("DELETE FROM sessions WHERE email=?", u.email);
      wake(u.email);
      audit(u.email, "Dùng mã khôi phục");
      return true;
    }
    run(
      "UPDATE users SET counter=? WHERE email=?",
      totp.counter({ timestamp }) + delta,
      u.email,
    );
    return false;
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
      "Liên kết đã hết hạn, đã dùng hoặc bị hủy. Nếu đã đặt mật khẩu, hãy đăng nhập. Nếu chưa, hãy xin liên kết mới.",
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
      let u = registering ? ticketUser(a) : user(email),
        rescued = false;
      check(
        u && u.email === email && u.salt === salt && !(registering && u.blocked),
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
        // Only who knows the password hears this.
        check(!u.blocked, 423, "Tài khoản này đang bị khóa. Liên hệ người quản trị Hub.");
        if (u.otp) {
          if (!a.code) return { needCode: true };
          rescued = otpCheck(u, a.code);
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
        "DELETE FROM sessions WHERE email=? AND id NOT IN (SELECT id FROM remembered WHERE device='') AND id NOT IN (SELECT id FROM sessions WHERE email=? AND id NOT IN (SELECT id FROM remembered WHERE device='') ORDER BY seen DESC,rowid DESC LIMIT 12)",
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
      for (const table of ["remembered", "machines"])
        run("DELETE FROM " + table + " WHERE id NOT IN (SELECT id FROM sessions)");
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
        rescued,
      };
    });
    if (result.sid)
      ctx.setCookie(cookie, result.device ? remembered / 1000 : undefined);
    if (result.rescued) rest(email);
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
    pace(s.id, 200);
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
          fresh(u,s);
          limit("codex-token:"+email,6);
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
            fresh(u, s);
            limit("browser:" + email, 5);
          }
          const result = await hub.browser(email, s.id, a.data);
          session(ctx);
          if (action !== "finish") return result;
          const saved = await hub.browser(email, s.id, { action: "commit", id });
          audit(email, "Kết nối Codex qua trình duyệt");
          return saved;
        }
        if (a.data?.op === "pairWindows") {
          check(hex(a.data.challenge));
          fresh(u, s);
          limit("pair:" + email, 12);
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
            ? hub.status(email)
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
      atomic(() => {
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
      });
      wake(email);
      rest(email);
      return {};
    }
    if (a.op === "logout") {
      run("DELETE FROM sessions WHERE id=?", s.id);
      ctx.setCookie("");
      rest(email);
      return {};
    }
    if (a.op === "sessions")
      return {
        items: all(
          "SELECT s.id,s.device,s.created,s.seen,r.until,m.name FROM sessions s LEFT JOIN remembered r ON r.id=s.id LEFT JOIN machines m ON m.id=s.id WHERE s.email=? AND (r.until>? OR (r.id IS NULL AND s.seen>? AND s.created>?)) ORDER BY s.seen DESC",
          email,
          Date.now(),
          Date.now() - 1800000,
          Date.now() - day / 2,
        ),
        mfa: !!u.otp,
      };
    if (a.op === "revoke") {
      check(uuid(a.id) && a.id !== s.id);
      const gone = get(
        "DELETE FROM sessions WHERE id=? AND email=? RETURNING device,(SELECT name FROM machines m WHERE m.id=sessions.id) AS name",
        a.id,
        email,
      );
      wake(email);
      if (gone?.device === "Finora Windows") audit(email, "Đăng xuất máy", gone.name || "Hub Windows");
      else if (gone) audit(email, "Đăng xuất nơi khác");
      return {};
    }
    if (a.op === "confirm" && a.proof !== undefined) {
      await confirmOwner(u, a);
      session(ctx);
      const now = Date.now();
      for (const [id, at] of proven) if (at < now - 900000) proven.delete(id);
      proven.set(s.id, now);
      audit(email, "Xác nhận mật khẩu");
      return {};
    }
    if (a.op === "setup") {
      check(!u.otp, 409, "Xác minh hai bước đang bật.");
      fresh(u, s);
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
        "Mã QR đã hết hạn. Đóng bảng này rồi bấm Bật để lấy mã mới.",
      );
      const delta =
        typeof a.code === "string" && /^\d{6}$/.test(a.code)
          ? t.totp.validate({ token: a.code, timestamp, window: 1 })
          : null;
      check(delta !== null, 400, "Mã chưa đúng. Hãy nhập mã đang hiện trên điện thoại.");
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
      wake(email);
      pending.delete(s.id);
      return { rescue };
    }
    if (a.op === "rescue" || a.op === "mfaOff") {
      check(u.otp, 409, "Xác minh hai bước đang tắt.");
      fresh(u, s);
      if (a.op === "mfaOff") {
        run("UPDATE users SET otp=NULL,counter=-1,rescue=NULL WHERE email=?", email);
        audit(email, "Tắt xác minh hai bước");
        return {};
      }
      const rescue = token().slice(0, 32);
      run("UPDATE users SET rescue=? WHERE email=?", digest(rescue), email);
      audit(email, "Tạo mã khôi phục mới");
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
          "Đã hết chỗ lưu ghi chú.",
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
        ).map((p) => ({ ...p, ...(p.active && hub?.storage && { storage: hub.storage(p.email) }) })),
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
      if (a.op === "block") {
        hub?.stop(target);
        rest(target, true);
      }
      return {};
    }
    if (a.op === "empty") {
      check(other.proof && a.confirm === true && hub?.empty);
      await hub.empty(target);
      audit(email, "Xóa dữ liệu", target);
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
