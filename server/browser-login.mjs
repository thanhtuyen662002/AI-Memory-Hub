import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, rmSync, renameSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createServer } from "node:net";
import { box, execute } from "./sandbox.mjs";
import { guard } from "./files.mjs";
import { clean } from "../agent/log.mjs";

const callback = "http://127.0.0.1:1455/auth/callback";
const expired = "Phiên đăng nhập không còn hiệu lực. Hãy bắt đầu lại.";
const busy = "Đang có phiên đăng nhập Codex trên VPS. Hãy thử lại sau ít phút.";
const failed = "Không thể hoàn tất đăng nhập với OpenAI. Kiểm tra quyền workspace và thử lại.";
const lifetime = 180000;

export function authorization(raw) {
  const u = new URL(raw);
  const one = k => u.searchParams.getAll(k).length === 1 && u.searchParams.get(k);
  guard(u.origin === "https://auth.openai.com" && !u.username && !u.password &&
    !u.hash && u.pathname === "/oauth/authorize" && one("response_type") === "code" &&
    one("redirect_uri") === callback && one("code_challenge_method") === "S256" &&
    /^[\w-]{43}$/.test(one("code_challenge")) && /^[\w-]{43}$/.test(one("state")) &&
    one("client_id"), failed);
  return { url: u.href, state: one("state") };
}

async function freePort() {
  // Never start a second CLI that could cancel a listener already on 1455.
  await new Promise((ok, fail) => {
    const server = createServer(socket => socket.destroy());
    server.once("error", () => fail(Error(busy)));
    server.listen(1455, "127.0.0.1", () => server.close(ok));
  });
}

export async function deliver(state, code, request = fetch) {
  const dest = new URL(callback);
  dest.search = new URLSearchParams({ state, code }).toString();
  const send = async url => {
    const r = await request(url, {
      redirect: "manual", signal: AbortSignal.timeout(22000),
    });
    await r.body?.cancel();
    return r;
  };
  const reply = await send(dest);
  // Some CLI releases wait for the final local success page before exiting.
  // Never forward its query parameters or follow an arbitrary redirect.
  if ([302,303,307].includes(reply.status)) {
    const u = new URL(reply.headers.get("location"), dest);
    guard(!u.username && !u.password, failed);
    if (u.origin === dest.origin && u.pathname === "/success")
      await send(new URL("/success", dest));
    else guard(u.origin === "https://chatgpt.com", failed); // Hosted success exits without a GET.
  } else guard(reply.ok, failed);
}

export class BrowserLogin {
  constructor(start = box, forward = deliver, check = freePort) {
    this.start = start;
    this.forward = forward;
    this.check = check;
  }
  async begin(engine, scope, sid, name) {
    guard(!this.current, busy);
    const item = { id: randomUUID(), name, agent: "codex", method: "browser", created: Date.now(), state: "ready" };
    const x = this.current = { scope, sid, item, until: Date.now() + lifetime };
    try {
      await this.check();
      x.work = mkdtempSync(join(scope.root, "auth-"));
      const work = join(x.work, "empty");
      mkdirSync(work, { mode: 0o700 });
      const opts = engine.options(scope, item, work);
      x.home = join(x.work, "profile");
      x.destination = opts.home;
      const child = x.child = this.start({ ...opts, operation:"login", home:x.home, params: ["login"], timeout: lifetime });
      let ready, fail;
      const link = new Promise((ok, bad) => { ready = ok; fail = bad; });
      let log = "";
      const openTimer = setTimeout(() => fail(Error(failed)), 12000);
      x.timer = setTimeout(() => this.end(x), lifetime);
      x.timer.unref();
      x.exit = execute(child, { onChunk(chunk) {
        if (x.state) return;
        log = (log + chunk).replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "").slice(-16384);
        const match = log.match(/https:\/\/auth\.openai\.com\/oauth\/authorize\?[^\s<>"']+(?=\s)/);
        if (!match) return;
        try {
          const link = authorization(match[0]);
          x.state = link.state;
          log = "";
          ready(link.url);
        } catch { fail(Error(failed)); }
      }}).then(({ code }) => code === 0, () => false).then(success => {
        fail(Error(failed));
        if (!x.sent) this.end(x);
        return success;
      });
      try {
        const url = await link;
        guard(this.current === x, expired);
        return { id: item.id, url, ttl: x.until - Date.now() };
      } finally { clearTimeout(openTimer); }
    } catch (error) {
      this.end(x);
      throw Error(error.message === busy ? busy : failed);
    }
  }
  end(x) {
    if (this.current !== x) return;
    this.current = undefined;
    clearTimeout(x.timer);
    x.state = "";
    if (x.child?.exitCode === null) x.child.kill("SIGKILL");
    const clean = () => {
      if (x.work) rmSync(x.work, { recursive: true, force: true });
    };
    if (x.exit) void x.exit.then(clean).catch(() => {});
    else clean();
  }
  async handle(engine, scope, a) {
    guard(typeof a.sid === "string" && /^[0-9a-f-]{36}$/.test(a.sid), expired);
    const available = name => {
      const profiles = scope.load("profiles", []);
      guard(profiles.length < 30 && !profiles.some(p => p.agent === "codex" && p.name === name),
        "Tên đã dùng hoặc đã đủ 30 tài khoản AI.");
      return profiles;
    };
    if (a.action === "begin") {
      guard(typeof a.name === "string" && a.name.trim() && a.name.length <= 45 && clean(a.name) === a.name, "Nhập tên cho tài khoản Codex.");
      available(a.name.trim());
      return this.begin(engine, scope, a.sid, a.name.trim());
    }
    const x = this.current;
    guard(x && x.scope.actor === scope.actor && x.sid === a.sid &&
      x.item.id === a.id && Date.now() < x.until, expired);
    if (a.action === "cancel") {
      this.end(x);
      return { ok: true };
    }
    if (a.action === "commit") {
      guard(x.verified, expired);
      try {
        const profiles = available(x.item.name);
        renameSync(x.home, x.destination);
        try { scope.save("profiles", [...profiles, x.item]); }
        catch (error) {
          rmSync(x.destination, {recursive:true,force:true});
          throw error;
        }
      } finally { this.end(x); }
      return { id: x.item.id };
    }
    guard(a.action === "finish" && !x.sent && x.state && a.state === x.state &&
      typeof a.code === "string" && /^[a-zA-Z0-9_.~-]{8,4096}$/.test(a.code), expired);
    x.sent = true;
    try {
      await this.forward(x.state, a.code);
      const timeout = setTimeout(() => this.end(x), 6000);
      let success;
      try { success = await x.exit; } finally { clearTimeout(timeout); }
      guard(success && this.current === x && Date.now() < x.until &&
        existsSync(join(x.home, ".codex", "auth.json")), failed);
      x.verified = true;
      return { ok: true };
    } catch {
      this.end(x);
      throw Error(failed);
    }
  }
}
