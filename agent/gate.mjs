import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import {
  authenticate,
  account,
  invitation,
  authorize,
  replaceFile,
} from "./member.mjs";
export class Gate {
  constructor(hub, profile, call) {
    this.hub = hub;
    this.call = call;
    this.id = profile.member || "owner";
    this.member = !!profile.member;
    this.path = join(hub.dir, "owner.json");
    this.email =
      profile.email ||
      (existsSync(this.path)
        ? JSON.parse(readFileSync(this.path, "utf8")).email
        : "");
    this.checked = this.member || !!this.email;
    this.sessions = new Map();
  }
  async boot() {
    if (this.checked && (this.email || Date.now() - this.lastCheck < 15000))
      return;
    const { email } = await account(this.call, { op: "owner" });
    if (email) this.save(email);
    this.checked = true;
    this.lastCheck = Date.now();
  }
  save(email) {
    this.email = email;
    if (!this.member)
      replaceFile(this.hub.dir, "owner.json", JSON.stringify({ email }));
  }
  grant(res) {
    const sid = randomBytes(32).toString("hex");
    this.sessions.set(sid, Date.now() + 43200000);
    res.setHeader(
      "Set-Cookie",
      "aimh=" + sid + "; Path=/; SameSite=Strict; HttpOnly; Max-Age=43200",
    );
  }
  valid(req) {
    const sid = req.headers.cookie?.match(
      /(?:^|; *)aimh=([a-f0-9]{64})(?:;|$)/,
    )?.[1];
    return (this.sessions.get(sid) || 0) > Date.now();
  }
  lock() {
    this.sessions.clear();
    for (const stream of this.hub.peers) stream.end();
    this.hub.peers.clear();
  }
  async api(req, res) {
    const send = (value, status = 200) => {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(value));
    };
    if (
      req.method !== "POST" ||
      req.headers.origin !== "http://127.0.0.1:47830" ||
      req.headers["x-hub-session"] !== this.hub.token
    )
      return send({ error: "Mở lối tắt AI Memory Hub trên Windows." }, 403);
    try {
      let raw = "";
      req.setEncoding("utf8");
      for await (const c of req) {
        raw += c;
        if (raw.length > 4096) throw Error("Yêu cầu quá dài.");
      }
      const a = JSON.parse(raw);
      await this.boot();
      const info = () => ({
        member: this.member,
        email: this.email,
        locked: !!this.email && !this.valid(req),
      });
      if (a.op === "state") {
        const once = join(this.hub.dir, "enrolled");
        if (this.member && existsSync(once)) {
          const fresh = Number(readFileSync(once, "utf8")) > Date.now();
          unlinkSync(once);
          if (fresh) this.grant(res);
          if (fresh) return send({ ...info(), locked: false });
        }
        return send(info());
      }
      if (a.op === "login" || a.op === "register") {
        if (this.busy) throw Error("Đang xác thực. Vui lòng chờ.");
        if (a.op === "register" && (this.member || this.email))
          throw Error("Tài khoản đã được đăng ký.");
        if (a.op === "login" && a.email?.trim().toLowerCase() !== this.email)
          throw Error("Hãy dùng email đã liên kết với hồ sơ Windows này.");
        this.busy = true;
        try {
          const result = await authenticate(this.call, a, this.id);
          if (this.member) {
            if (result.vault !== this.hub.log.key.toString("hex"))
              throw Error("Kho trên máy này thuộc tài khoản khác.");
            replaceFile(this.hub.dir, "access", result.access);
            this.hub.suspended = false;
          }
          this.save(result.email);
          this.grant(res);
          this.hub.sync().catch(() => {});
          return send({ ...info(), locked: false });
        } finally {
          this.busy = false;
        }
      }
      if (!this.valid(req)) return send({ error: "Cần đăng nhập." }, 403);
      if (a.op === "logout") {
        this.lock();
        res.setHeader(
          "Set-Cookie",
          "aimh=; Path=/; SameSite=Strict; HttpOnly; Max-Age=0",
        );
        if (this.member) {
          this.hub.suspended = true;
          const revoke = account(this.call, {
            op: "logout",
            id: this.id,
          }).catch(() => {});
          replaceFile(this.hub.dir, "access", "0".repeat(64));
          await revoke;
        }
        return send({ ok: true });
      }
      if (this.member && a.op === "deviceFile") {
        const read = (name) =>
          readFileSync(join(this.hub.dir, name), "utf8").trim();
        const profile = JSON.parse(read("profile.json"));
        return send({
          file: JSON.stringify({
            id: this.id,
            ip: profile.ip,
            kind: "company-v1",
            companion: true,
            known: read("oracle_hosts"),
            link: readFileSync(join(this.hub.dir, "link.key")).toString(
              "base64",
            ),
            email: this.email,
          }),
        });
      }
      if (this.member || !this.email)
        return send({ error: "Cần quyền quản trị." }, 403);
      if (a.op === "companion") {
        if (
          typeof a.password !== "string" ||
          a.password.length < 14 ||
          a.password.length > 256
        )
          throw Error("Dùng mật khẩu từ 14 đến 256 ký tự.");
        const v = await account(this.call, { op: "companion" });
        try {
          const file = await invitation(this.hub.dir, {
            ...v,
            companion: true,
          });
          await authenticate(
            this.call,
            { op: "register", email: v.email, password: a.password },
            v.id,
            v.ticket,
            this.hub.log.key.toString("hex"),
          );
          return send({ file });
        } catch (e) {
          await account(this.call, { op: "cancel", id: v.id }).catch(() => {});
          await authorize(this.hub.dir, v.id).catch(() => {});
          throw e;
        }
      }
      if (a.op === "invite") {
        const invite = await account(this.call, { op: a.op, email: a.email });
        try {
          return send({ file: await invitation(this.hub.dir, invite) });
        } catch (e) {
          await account(this.call, { op: "cancel", id: invite.id });
          throw e;
        }
      }
      if (["list", "disable", "enable", "cancel"].includes(a.op)) {
        const result = await account(this.call, { op: a.op, id: a.id });
        if (a.op === "cancel") await authorize(this.hub.dir, a.id);
        return send(result);
      }
      throw Error("Yêu cầu không hợp lệ.");
    } catch (e) {
      send(
        {
          error:
            e.code || e.message === "Tunnel offline"
              ? "Chưa nối được VPS. Thử lại sau vài giây."
              : e.message,
        },
        400,
      );
    }
  }
}
