// The engine of the website, at work on this PC. Accounts, rooms, plans and
// drafts are the same. The AI programs run here, their sign-ins stay here, and
// the files are those of the project folder, which the Mirror keeps equal with
// the VPS and the other machines.
import { createHmac } from "node:crypto";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Engine, safeError, told } from "../server/engine.mjs";
import { digest, discard, guard, scan } from "../server/files.mjs";
import { drafts } from "../server/saves.mjs";
import { execute, perform } from "../server/sandbox.mjs";
import { deskBox } from "./desk-box.mjs";
import { locate } from "./runner.mjs";

const key = (project) => "work-" + digest(project);
export const noFolder = "Dự án này chưa có thư mục trên máy. Chọn thư mục trong Cài đặt → Đồng bộ rồi thử lại.";
const oneGoogle = "Windows chỉ giữ một tài khoản Google cho Antigravity trên cả máy, và Hub đã dùng tài khoản đó. Muốn thêm tài khoản khác, hãy dùng khóa API.";

export class Desk extends Engine {
  where = "Hub Windows";
  launch = deskBox;
  live = true;
  names = new Map();
  // The files as they were read last, by project.
  seen = new Map();
  constructor(hub) {
    const dir = join(hub.dir, "ai");
    mkdirSync(dir, { recursive: true });
    super(dir, createHmac("sha256", hub.log.key).update("desk/v1").digest("hex"), (opts, job, prompt) => perform(opts, job, prompt, this.launch));
    this.hub = hub;
    this.sweep();
    this.timer = setInterval(() => {
      for (const [k, j] of this.jobs)
        if (j.status !== "running" && Date.now() - (j.ended || j.at) > 900000) this.jobs.delete(k);
    }, 60000);
    this.timer.unref();
  }
  get actor() {
    return this.hub.member;
  }
  // Windows has a limit for the length of a path, and the projects need it.
  folder() {
    return this.dir;
  }
  sweep() {
    for (const name of readdirSync(this.dir)) if (/^(?:session|auth|check)-/.test(name)) discard(join(this.dir, name));
  }
  // Files are read from the folder and written into it. Everything else is
  // sealed, as on the VPS.
  scope(actor) {
    const s = super.scope(actor), { load, save } = s;
    s.load = (id, fallback) => {
      if (id.startsWith("work-")) {
        const { files } = this.read(id);
        this.seen.set(id, files);
        return files;
      }
      if (id.startsWith("withheld-")) return this.read("work-" + id.slice(9)).withheld;
      return load(id, fallback);
    };
    s.save = (id, data) => {
      if (id.startsWith("withheld-")) return;
      if (!id.startsWith("work-")) return save(id, data);
      this.write(id, data);
      this.warm.stored(actor, id, data);
    };
    return s;
  }
  place(id) {
    const project = this.names.get(id), folder = project && this.hub.connector.binding(project);
    return { project, folder: folder && existsSync(folder) ? folder : "" };
  }
  read(id) {
    const { folder } = this.place(id);
    return folder ? scan(folder) : { files: [], withheld: [] };
  }
  // All of it or nothing. Only a file that was read can go away: one that came
  // since then is not known to whoever saves. The Mirror keeps a copy of what is replaced.
  write(id, next) {
    const { project, folder } = this.place(id), { mirror } = this.hub.connector;
    guard(folder, noFolder);
    const old = new Map((this.seen.get(id) ?? scan(folder).files).map((f) => [f.path, f.text])), after = new Map(next.map((f) => [f.path, f.text]));
    const list = [...new Set([...after.keys(), ...old.keys()])]
      .filter((path) => old.get(path) !== after.get(path))
      .map((path) => ({ path, text: after.get(path) ?? null, now: mirror.read(folder, path) }));
    for (const { path, now } of list) {
      guard(!now.error, "Chưa ghi được " + path + ". " + now.error + ".");
      guard((now.text ?? null) === (old.get(path) ?? null), old.has(path)
        ? "Tệp " + path + " vừa đổi. Thử lại."
        : "Thư mục đã có tệp " + path + " mà AI không được xem. Chưa tệp nào thay đổi.");
    }
    const failed = mirror.swap(project, folder, list, "Trước khi Hub ghi thay đổi của AI");
    if (failed.size) {
      const done = list.filter((f) => !failed.has(f));
      mirror.swap(project, folder, done.map((f) => ({ path: f.path, text: f.now.text ?? null, now: mirror.read(folder, f.path) })), "Trước khi Hub trả lại bản cũ");
      const [[f, why]] = failed;
      throw Error("Chưa ghi được " + f.path + ". " + (why || "Tệp vừa đổi") + ". Hub đã giữ nguyên các tệp như trước.");
    }
    // The other machines get it as soon as the Mirror takes a new file for finished.
    if (mirror.enabled(project)) setTimeout(() => void (this.closed || mirror.tick().catch(() => {})), 2500).unref();
  }
  // Google's sign-in lies in a store of Windows, one for the whole PC. So the
  // one that is there is used, and a new one is asked for only without it.
  login(s, p) {
    if (p.agent !== "antigravity" || p.method === "api") return super.login(s, p);
    guard(!s.load("profiles", []).some((x) => x.agent === p.agent && x.method !== "api" && x.id !== p.id), oneGoogle);
    locate(p.agent);
    const wait = { child: { kill() {} }, actor: s.actor, at: Date.now(), url: "", code: "" };
    this.logins.set(p.id, wait);
    void this.signedIn(s, p).then((yes) => {
      if (this.logins.get(p.id) !== wait || this.closed) return;
      this.logins.delete(p.id);
      if (yes) return this.update(s, p.id, { state: "ready", issue: "", limits: [], blocked: 0, checked: 0 });
      try {
        super.login(s, p);
      } catch (e) {
        this.update(s, p.id, { state: "failed", issue: safeError(e) });
      }
    });
  }
  async signedIn(s, p) {
    try {
      const { code, out } = await execute(this.launch({ ...this.options(s, p, this.dir), params: ["usage", "--json"], timeout: 20000 }));
      return code === 0 && !!JSON.parse(out);
    } catch {
      return false;
    }
  }
  // What this PC did itself: a run, a save or a draft of this project.
  knows(project, id) {
    if (!this.actor) return false;
    const s = this.scope(this.actor), k = key(project);
    return this.jobs.get(this.actor + id)?.project === k || !!this.past(s, k, id) ||
      s.load("saves" + k.slice(4), []).some((x) => x.id === id) || drafts(s, k).some((x) => x.id === id);
  }
  async ask(op, args) {
    guard(!this.closed, "Hub đang đóng.");
    this.names.set(key(args.project || "Cá nhân"), args.project || "Cá nhân");
    try {
      return JSON.parse(JSON.stringify(await this.handle(this.actor, { ...args, op })));
    } catch (e) {
      throw Object.assign(Error(safeError(e)), told(e));
    }
  }
  // A result that comes while the Hub closes is not one. The next start says so.
  record(...args) {
    if (!this.closed) super.record(...args);
  }
  close() {
    if (this.closed) return;
    for (const j of this.jobs.values()) if (j.status === "running") this.halt(j);
    this.closed = true;
    clearInterval(this.timer);
    for (const { child } of this.logins.values()) child.kill("SIGKILL");
    this.warm.end(() => true);
  }
}
