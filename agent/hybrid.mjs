import { stable, open, seal, clean } from "./log.mjs";
import { randomUUID } from "node:crypto";
import { authority, ceiling } from "./permissions.mjs";
import { join } from "node:path";
import { hostname } from "node:os";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { choosePath } from "./picker.mjs";
import { setTimeout as delay } from "node:timers/promises";
import {
  guard,
  digest,
  scan,
  summary,
  checkFiles,
  visible,
  applyFiles,
  location,
} from "../server/files.mjs";
import { replaceFile } from "./member.mjs";
import { facts } from "./memory.mjs";
import { Mirror, readState } from "./mirror.mjs";
import { Root } from "./root.mjs";
import { Desk, noFolder } from "./desk.mjs";
import { Share } from "./share.mjs";
import { offline, unreachable } from "./network.mjs";
const projectId = (p) => stable("workspace:" + p);
const cloudOps = [
  "account",
  "info",
  "add",
  "finishLogin",
  "drop",
  "limits",
  "route",
  "versions",
  "upgrade",
  "stop",
  "poll",
  "heads",
  "retry",
  "teamList",
  "teamDelete",
];
const ttl = 120000;
// The longest a reply may take when nothing happens on the VPS.
const longest = 20000;
const rest = (ms, signal) => delay(Math.max(0, ms), undefined, { signal }).catch(() => {});
const lost = (text) => Object.assign(Error(text), { kind: "lost" });
const silent = "VPS không phản hồi. Thử lại sau ít phút.";
const marker = (id, from, to, reply = false) => ({
  id,
  task: from,
  device: to,
  kind: reply ? "reply" : "transfer",
});
export class Connector {
  constructor(hub) {
    this.hub = hub;
    this.me = hub.log.device;
    this.cfg = {
      name: hub.hosted ? "Finora Web" : hostname().slice(0, 48),
      targets: {},
      targetNames: {},
      permissions: {},
      auto: {},
      ...readState(hub, "connector.json"),
    };
    this.quotaQueue = new Map();
    this.quotaFailures = new Map();
    this.checking = new Set();
    this.cache = new Map();
    this.done = new Map();
    // Messages on their way to another machine, by conversation.
    this.sending = new Map();
    // Messages a machine may have begun without saying so.
    this.unsure = new Set();
    // What a refused message is called the next time. A Hub Windows from before
    // this version gives one id the same answer for good.
    this.renamed = new Map();
    this.advertise = false;
    this.mirror = new Mirror(this, projectId);
    if (hub.companion) {
      this.root = new Root(this, projectId);
      this.desk = new Desk(hub);
      this.share = new Share(this);
    }
  }
  save() {
    replaceFile(this.hub.dir, "connector.json", JSON.stringify(this.cfg));
    this.hub.ping();
  }
  rights(project, lower = false) {
    const k = projectId(project), machine = this.me;
    const owner = this.hub.member, key = this.hub.rightsKey;
    const status = ceiling(k,machine);
    if (!owner || !Buffer.isBuffer(key)) return { ...status, legacy:true };
    const auth = authority(key, { owner, machine, project:k });
    const counter = "access-" + digest(k) + ".json";
    let last;
    try { last = JSON.parse(readFileSync(join(this.hub.dir,counter),"utf8")); }
    catch (error) { if (error.code!=="ENOENT") last = null; }
    const record = this.cfg.rights?.[k];
    if (!auth.valid(last) && (record !== undefined || last !== undefined)) {
      if (lower) throw Error("Không xác minh được lịch sử quyền. Máy chỉ cho đọc.");
      return { ...status, damaged:true };
    }
    let version = auth.valid(last) ? last.version : 0;
    if (lower) {
      const revoked = auth.lower(version);
      replaceFile(this.hub.dir, counter, JSON.stringify(revoked));
      version = revoked.version;
      this.cfg.rights = { ...this.cfg.rights, [k]:revoked };
      this.save();
    }
    return { ...status, version, canRevoke: !lower && version>0 && record?.tag===last.tag && auth.read(record,version)!=="read" };
  }
  binding(p) {
    return this.hub.bindings[projectId(p)]?.folder || "";
  }
  target(p) {
    // The VPS only keeps the memory, so the AIs work where the files are.
    if (this.hub.memoryOnly) return this.hub.hosted ? "cloud" : "local";
    return this.cfg.targets[projectId(p)] || (this.hub.hosted ? "cloud" : "local");
  }
  // The AIs of this project work on this PC, as they would on the VPS.
  here(p) {
    return !!this.desk && this.target(p) === "local";
  }
  // Asks the engine that works for this project. One that did something is
  // asked about it, also after the owner chose another place.
  async ai(op, args) {
    const known = op === "start" ? undefined : (args.job ?? args.save ?? args.draft);
    if (!(this.desk && known ? this.desk.knows(args.project, known) : this.here(args.project))) return this.rpc(op, args);
    guard(!this.hub.suspended, "Phiên máy đã bị khóa.");
    return this.desk.ask(op, args);
  }
  describe(p) {
    const id = projectId(p);
    return {
      id,
      device: this.me,
      name: this.cfg.name,
      target: this.target(p),
      allow: !!this.cfg.permissions[id],
      allowed: this.allowed().length,
      auto: this.cfg.auto[id]?.paths || [],
      folder: this.binding(p),
      member: !!this.hub.member,
      companion: !!this.hub.companion,
      memoryOnly: this.hub.memoryOnly || undefined,
      mirror: this.mirror.describe(p),
      root: this.root?.describe(),
      share: this.share?.describe(),
      meaning: this.hub.semantic?.parts && this.hub.semantic.status(),
      update: this.update?.describe(),
    };
  }
  // The projects in which this PC takes work from the web.
  allowed() {
    if (this.hub.memoryOnly) return [];
    return Object.keys(this.cfg.permissions).filter((k) => this.cfg.permissions[k] && this.hub.bindings[k]?.folder);
  }
  revoke(p) {
    const key = projectId(p);
    if (this.cfg.permissions[key]) this.advertise = true;
    delete this.cfg.permissions[key];
    delete this.cfg.auto[key];
    delete this.cfg.targets[key];
    delete this.cfg.targetNames[key];
    this.cache.delete(key);
    this.mirror.off(key);
    this.save();
    if (this.advertise) void this.pulse().catch(() => {});
  }
  // Tells the VPS which AI accounts are signed in here, and hears which ones the
  // other machines have. At once after a change, otherwise every few minutes.
  async roster(soon = false) {
    if (!this.desk || !this.hub.member || this.telling || this.hub.suspended || this.hub.canReceive?.() === false) return;
    const mine = { name: this.cfg.name, accounts: this.desk.roster() }, told = JSON.stringify(mine), now = Date.now();
    if (told === this.told ? now < this.nextRoster - (soon ? 285000 : 0) : now < (this.failedRoster || 0)) return;
    this.telling = true;
    try {
      const { places } = await this.rpc("roster", mine);
      if (!Array.isArray(places)) return;
      const news = JSON.stringify(places) !== JSON.stringify(this.desk.others || []);
      this.desk.others = places;
      this.told = told;
      this.nextRoster = now + 300000;
      if (news) this.hub.renew("accounts");
    } catch {
      // Without a network, or a VPS from before. The rest works as ever.
      this.failedRoster = this.nextRoster = now + 60000;
    } finally {
      this.telling = false;
    }
  }
  async rpc(op, args = {}) {
    guard(!this.hub.suspended, "Phiên máy đã bị khóa.");
    let r, v;
    try {
      r = await this.hub.call(
        "/api/hybrid",
        JSON.stringify({ ...args, device: this.me, op }),
      );
      v = await r.json().catch((e) => {
        // The reply to something that was done broke off on its way.
        if (r.ok) throw Object.assign(e, { transient: true });
        return {};
      });
    } catch (e) {
      // Node only has codes for this. The owner needs to know what to check.
      throw unreachable(e)
        ? Object.assign(Error(this.hub.hosted ? silent : offline, { cause: e }), { transient: true })
        : e;
    }
    if (!r.ok)
      throw Object.assign(
        Error(v.error || silent),
        { transient: r.status >= 500 || r.status === 429, crowded: r.status === 429, stale: v.stale, kind: v.kind, account: v.account },
      );
    return v;
  }
  // Wait out an exchange that may have read the log before this handoff.
  async syncHandoff() {
    if (this.hub.log.syncing) await this.hub.log.syncing;
    await this.hub.sync();
  }
  async pulse(force = false) {
    if (
      this.busy ||
      this.hub.suspended ||
      this.hub.canReceive?.() === false ||
      (!this.hub.online && !force)
    )
      return;
    const projects = this.allowed();
    const bindings = { ...this.hub.bindings };
    // A device that only syncs files still shows its status to the others.
    const quiet = !projects.length && !this.mirror.report().length;
    if (!force && quiet && !this.advertise) return;
    this.busy = true;
    // Which release runs here. 0: it was started from the source.
    const build = this.hub.companion ? this.update?.own?.at || 0 : undefined;
    try {
      this.advertise = false;
      const { item } = await this.rpc("pulse", {
        name: this.cfg.name,
        projects,
        rights: "read",
        mirror: this.mirror.report(),
        build,
        ...(this.hub.memoryOnly && { have: this.hub.log.cursor }),
      });
      if (!item) return;
      const { id, from, to, body } = item;
      guard(to === this.me && from !== this.me);
      const cached = this.done.get(id);
      if (cached) {
        await this.syncHandoff();
        await this.rpc("respond", { id, body: cached });
        return;
      }
      const key = this.hub.log.key;
      // A transient outage before dispatch should leave the item queued.
      // Only a validated request or a permanent rejection gets a reply.
      await this.syncHandoff();
      // The sender can withdraw while this device is catching up. Re-read the
      // head without executing a different request or advertising stale grants.
      if (this.advertise || this.hub.canReceive?.() === false) return;
      const current = await this.rpc("pulse", {
        name: this.cfg.name,
        projects,
        rights: "read",
        mirror: this.mirror.report(),
        build,
        ...(this.hub.memoryOnly && { have: this.hub.log.cursor }),
      });
      if (current.item?.id !== id || current.item.body !== body) return;
      let result;
      try {
        const v = open(key, { ...marker(id, from, to), blob: body });
        guard(
          Math.abs(Date.now() - v.at) < ttl &&
            projects.includes(projectId(v.project)) &&
            v.to === to,
        );
        const folder = bindings[projectId(v.project)]?.folder;
        guard(
          !this.advertise &&
            !this.hub.suspended &&
            this.hub.canReceive?.() !== false &&
            this.cfg.permissions[projectId(v.project)] &&
            folder &&
            this.binding(v.project) === folder,
          "Đã thu hồi quyền.",
        );
        guard(
          !(v.write || v.flow.includes("test")) || v.approved === true,
          "Máy gửi chưa xác nhận quyền.",
        );
        const prior = this.hub.log.events.get(id);
        if (prior) {
          guard(
            prior.type === "user" &&
              prior.device === to &&
              prior.project === v.project &&
              prior.from === from,
            "Lệnh đã nhận.",
          );
          result = { task: prior.task };
        } else {
          const t = await this.hub.dispatch(
            {
              op: "run",
              project: v.project,
              task: v.task,
              text: v.text,
              context: v.context,
              flow: v.flow,
              modes: v.modes,
              models: v.models,
              tagged: v.tagged,
              auto: v.auto === true,
              base: v.base,
              file: v.file,
              write: v.write === true,
              approved: v.approved === true,
            },
            false,
            { from, request: id },
          );
          result = { task: t.task };
        }
      } catch (e) {
        result = { error: clean(e.message).slice(0, 200) };
      }
      const reply = seal(key, marker(id, to, from, true), result);
      // If publishing fails, the next pulse retries only sync and the ACK. A
      // message that was refused is looked at anew when it is sent again.
      if (result.task) {
        this.done.set(id, reply);
        if (this.done.size > 100) this.done.delete(this.done.keys().next().value);
        await this.syncHandoff();
      }
      await this.rpc("respond", { id, body: reply });
    } catch (e) {
      this.advertise = true;
      throw e;
    } finally {
      this.busy = false;
    }
  }
  // Gives a message to another machine. Pressed again, it is still the same one.
  // `task` is the conversation here, which the other machine may not know yet.
  send(to, a, task = a.task) {
    const id = this.renamed.get(a.id) || a.id || randomUUID(), key = task || id, now = this.sending.get(key);
    if (now?.id === id) return now.reply;
    guard(!now, "Tin trước còn đang được gửi. Đợi một lát rồi gửi tiếp.");
    const going = { id, project: a.project, back: new AbortController() };
    this.sending.set(key, going);
    return (going.reply = this.hand(to, a, going).finally(() => this.sending.delete(key)));
  }
  async hand(to, a, { id, back: { signal } }) {
    guard(
      (!a.write && !a.flow.includes("test")) || a.approved === true,
      "Xác nhận yêu cầu trên máy gửi và máy nhận.",
    );
    await this.syncHandoff();
    const from = this.me,
      k = this.hub.log.key;
    // The machine keeps the message under this id, so a later try finds it.
    const known = this.hub.log.events.get(id);
    if (known) return { id, task: known.task };
    const { project, task, text, context, flow, modes, models, tagged, base, file } = a;
    const put = (message) =>
      this.rpc("enqueue", {
        id,
        body: seal(k, marker(id, from, to), { at: Date.now(), to, project, ...message }),
        to,
        projectId: projectId(project),
      });
    // When the machine asked for its messages the last time.
    const asked = async () => (await this.rpc("devices")).devices.find((d) => d.id === to)?.at;
    const withdrawn = Object.assign(Error("Đã rút lại. Máy kia chưa bắt đầu."), { kind: "withdrawn" });
    const uncertain = () => {
      this.unsure.add(id);
      return Error("Máy kia chưa trả lời. Bạn gửi lại được, tin không bị làm hai lần.");
    };
    try {
      let before = this.unsure.has(id) ? null : await asked();
      if (signal.aborted && before !== null) throw withdrawn;
      if (!signal.aborted)
        await put({
          task,
          text,
          context,
          flow,
          modes,
          models,
          tagged,
          auto: a.auto === true,
          base,
          file,
          write: a.write === true,
          approved: a.approved === true,
        }).catch(async (e) => {
          // An earlier try is still on its way. Then only its reply is missing.
          if (unreachable(e) || !(await this.rpc("reply", { id }).catch(() => null))) throw e;
          before = null;
        });
      let deadline = Date.now() + 30000, back = false, empty = false;
      while (Date.now() < deadline) {
        await rest(850, back ? undefined : signal);
        if (this.hub.suspended) throw uncertain();
        if (signal.aborted && !back) {
          back = true;
          deadline = Date.now() + 15000;
        }
        const { result } = await this.rpc("reply", { id }).catch(() => ({}));
        if (result) {
          const reply = open(k, { ...marker(id, to, from, true), blob: result });
          if (reply.error) {
            // It did not begin. Off the list, the message can be sent again.
            await this.rpc("withdraw", { id }).catch(() => {});
            this.renamed.set(a.id, randomUUID());
            throw back ? withdrawn : Error(reply.error);
          }
          try {
            await this.syncHandoff();
          } catch {
            throw Error("Máy kia đã nhận tin nhưng hội thoại chưa về tới đây. Gửi lại để mở, tin không bị làm hai lần.");
          }
          return { ...reply, id };
        }
        if (!back || empty) continue;
        try {
          await this.rpc("withdraw", { id }).catch((e) => {
            if (unreachable(e)) throw e;
            // The service restarted. Its time of the machine may be an old one.
            before = null;
          });
          // Off the list, and the machine never asked while it was there.
          if ((await asked()) === before) throw withdrawn;
          // Now only the machine knows. It refuses an empty message, unless it
          // has begun with this one already.
          await put({ flow: [] });
          empty = true;
        } catch (e) {
          if (e === withdrawn) throw e;
        }
      }
    } catch (e) {
      if (unreachable(e)) throw uncertain();
      throw e;
    }
    await this.rpc("withdraw", { id }).catch(() => {});
    throw uncertain();
  }
  // Takes back a message that the other machine has not begun. Of a new
  // conversation only the reply tells the name it has there, so when it did
  // begin, it is stopped from here.
  async withdraw(task) {
    const going = this.sending.get(task);
    if (!going) return false;
    going.back.abort();
    const end = await going.reply.catch((e) => e);
    if (end.task && end.task !== task)
      await this.hub.dispatch({ op: "stop", project: going.project, task: end.task });
    return end.kind === "withdrawn";
  }
  async compare(project) {
    const root = this.binding(project);
    const { files, skipped, clipped, withheld } = root
      ? scan(root)
      : { files: [], skipped: 0, clipped: false, withheld: [] };
    const remote = await this.rpc("download", { project });
    // One old file that the check refuses today must not stop the comparison.
    const { files: theirs } = visible(remote.files);
    const local = new Map(files.map((f) => [f.path, f.text]));
    const cloud = new Map(theirs.map((f) => [f.path, f.text]));
    const shared = this.mirror.paths(project);
    const rows = [...new Set([...local.keys(), ...cloud.keys()])]
      .sort()
      .map((path) => {
        const a = local.get(path),
          b = cloud.get(path);
        return {
          path,
          status:
            a === undefined
              ? "cloud"
              : b === undefined
                ? "local"
                : a === b
                  ? "same"
                  : "diff",
          bytes: Buffer.byteLength(a ?? b),
          shared: shared.has(path),
        };
      });
    const ticket = randomUUID();
    guard(root === this.binding(project), "Thư mục đã đổi. Hãy so sánh lại.");
    this.cache.clear();
    this.cache.set(projectId(project), {
      ticket,
      at: Date.now(),
      root,
      local,
      cloud,
      base: remote.revision,
    });
    return { rows, skipped, skippedList: withheld.slice(0, 100), clipped, ticket };
  }
  async transfer(project, a) {
    const k = projectId(project),
      r = this.cache.get(k);
    guard(
      r &&
        a.ticket === r.ticket &&
        Date.now() - r.at < 600000 &&
        this.binding(project) === r.root,
      "Bản so sánh đã cũ. Hãy tải lại.",
    );
    if (a.action === "previewFile") {
      guard(r.local.has(a.path) || r.cloud.has(a.path));
      return { local: r.local.get(a.path), cloud: r.cloud.get(a.path) };
    }
    guard(
      a.confirm === true &&
        Array.isArray(a.paths) &&
        a.paths.length &&
        a.paths.length <= 600 &&
        !this.hub.runs.size,
      "Chọn tệp và xác nhận sau khi tác vụ kết thúc.",
    );
    const paths = [...new Set(a.paths)];
    const upload = a.action === "pushFiles",
      remove = a.action === "removeFiles";
    const files = paths.map((path) => {
      const text = (upload ? r.local : r.cloud).get(path);
      guard(text !== undefined, "Tệp không có ở nguồn đã chọn.");
      return { path, text };
    });
    if (upload || remove) {
      if (upload)
        for (const f of files)
          guard(
            readFileSync(location(r.root, f.path), "utf8") === f.text,
            "Tệp local đã thay đổi.",
          );
      const result = await this.rpc("upload", {
        project,
        base: r.base,
        confirm: true,
        files: remove ? [] : checkFiles(files),
        remove: remove ? paths : [],
      });
      guard(
        this.cache.get(k) === r && this.binding(project) === r.root,
        "VPS đã cập nhật. Quyền vừa đổi, hãy so sánh lại.",
      );
      if (remove) this.mirror.forget(k, paths);
      if (upload && a.auto === true && !this.mirror.enabled(project))
        this.cfg.auto[k] = { paths, base: result.revision };
      else delete this.cfg.auto[k];
      this.save();
    } else {
      guard(r.root && a.action === "pullFiles", "Hãy gắn thư mục trên máy.");
      const current = await this.rpc("download", { project });
      guard(
        this.cache.get(k) === r &&
          this.binding(project) === r.root &&
          !this.hub.runs.size &&
          !this.hub.suspended,
        "Quyền hoặc tác vụ đã đổi. Hãy so sánh lại.",
      );
      guard(current.revision === r.base, "Tệp VPS vừa thay đổi.");
      const old = new Map(
        paths.map((path) => [
          path,
          r.local.has(path) ? digest(r.local.get(path)) : null,
        ]),
      );
      guard(!this.desk?.direct,"Đang làm trong thư mục thật. Đợi AI đóng trước khi tải.");
      applyFiles(r.root, files, old, (items) => {
        const dir = join(this.hub.dir, "backups");
        mkdirSync(dir, { recursive: true });
        const x = { id: randomUUID(), kind: "files" };
        x.blob = seal(this.hub.log.key, x, { project, items });
        writeFileSync(join(dir, x.id + ".snapshot"), JSON.stringify(x), {
          mode: 0o600,
          flag: "wx",
        });
      });
      delete this.cfg.auto[k];
      this.save();
    }
    this.cache.delete(k);
    return { count: paths.length };
  }
  // What this PC saved last goes to the VPS before the AIs look at it. Files
  // that wait for a choice stop an edit, never a question.
  async prepare(project, write = false) {
    const k = projectId(project);
    if (this.hub.memoryOnly) {
      guard(!write || existsSync(this.binding(project)), noFolder);
      return this.ai("info", { project, hub: 2 });
    }
    if (this.mirror.enabled(project)) {
      await this.mirror.now(project, 2).catch((e) => guard(!write, e.message));
      const { conflicts = [], held = 0 } = this.mirror.describe(project) || {},
        open = conflicts.length + held;
      guard(
        !write || !open,
        "Có " + open + " tệp cần bạn chọn bản. Mở Cài đặt → Đồng bộ, chọn xong rồi thử lại.",
      );
    }
    if (this.here(project)) {
      // Said before the AIs work, not when their result has no place.
      guard(!write || existsSync(this.binding(project)), noFolder);
      return this.ai("info", { project, hub: 2 });
    }
    const auto = this.cfg.auto[k];
    // Without `hub` the VPS answers as it does to a Hub released before.
    const info = await this.rpc("info", { project, hub: 2 });
    guard(
      this.cfg.auto[k] === auto,
      "Quyền tự đẩy đã đổi. Kiểm tra lại tệp trước khi chạy.",
    );
    if (auto && (write || info.revision === auto.base)) {
      guard(
        info.revision === auto.base,
        "Có thay đổi trên VPS. So sánh tệp trước khi tiếp tục hoặc tắt tự đẩy.",
      );
      // One of them may be gone from this PC. That stops an edit, never a question.
      const list = [];
      for (const path of auto.paths)
        try {
          list.push({ path, text: readFileSync(location(this.binding(project), path), "utf8") });
        } catch {
          guard(!write, "Không đọc được tệp " + path + " trên máy này. Mở Cài đặt → Đồng bộ, tắt Tự gửi rồi thử lại.");
          return info;
        }
      const files = checkFiles(list);
      if (
        summary(files).some(
          (f) =>
            !info.files.some((v) => v.path === f.path && v.hash === f.hash),
        )
      ) {
        const result = await this.rpc("upload", {
          project,
          files,
          base: auto.base,
          confirm: true,
        });
        auto.base = info.revision = result.revision;
        this.save();
      }
    }
    return info;
  }
  // One job on the VPS until its last state. Without `start` it is there
  // already, for example after this Hub was restarted.
  async run(project, job, start, o) {
    if (start) await this.start(project, job, start, o);
    return this.follow(project, job, o);
  }
  // Sent once. When the reply is lost the VPS may still have the job, so from
  // then on only ask for it.
  async start(project, job, a, { signal, onStage }) {
    guard(!signal.aborted, "Đã dừng.");
    let refusal;
    try {
      return await this.ai("start", { ...a, project, job });
    } catch (e) {
      // No line lies between this Hub and its own engine.
      if (this.here(project)) throw e;
      refusal = e;
    }
    for (let n = 1, unknown = 0; !signal.aborted; n++) {
      try {
        return await this.ai("poll", { project, job });
      } catch (e) {
        if (!unreachable(e)) {
          if (!unreachable(refusal)) throw refusal;
          // The request may still be on its way.
          if (++unknown > 2) throw lost("Tin chưa tới được VPS. Kiểm tra mạng rồi gửi lại.");
        }
      }
      onStage("Mất kết nối VPS, đang chờ xác nhận");
      await rest(Math.min(10000, 1000 * n), signal);
    }
  }
  // Hands every new state to `onState`, each event once and in order. A dropped
  // connection only takes time, and a stop counts once the VPS has heard it.
  async follow(project, job, { signal, onState, onStage }) {
    const pressed = new Promise((done) => signal.addEventListener("abort", done, { once: true }));
    let version, since = 0, asked = 0, down = 0, refused = 0, halted = 0;
    for (;;) {
      guard(!this.hub.suspended, "Phiên máy đã bị khóa.");
      const stopping = signal.aborted, misses = down || refused;
      // A VPS that can wait answers as soon as something changed, an older one
      // at once. All runs of a PC share its allowance of requests.
      const gap = misses
        ? Math.min(10000, 1000 * misses)
        : this.hub.hosted || this.here(project)
          ? version === undefined ? 450 : 250
          : 1000 * Math.max(1, this.hub.runs.size);
      await rest(asked + gap - Date.now(), stopping ? undefined : signal);
      if (signal.aborted !== stopping) continue;
      asked = Date.now();
      let state;
      try {
        const reply = this.ai(stopping && !halted ? "stop" : "poll", {
          project, job, since, version, wait: stopping ? 3000 : longest,
        });
        reply.catch(() => {});
        state = await (stopping ? reply : Promise.race([reply, pressed]));
      } catch (e) {
        version = undefined;
        if (unreachable(e)) {
          down++;
          onStage(stopping ? "Đang dừng, chờ có mạng để báo VPS" : "Mất kết nối VPS, các AI vẫn làm tiếp");
        } else if (e.kind === "lost" && stopping) return { status: "cancelled", events: [] };
        else if (e.kind === "lost" || ++refused > 8)
          throw lost(stopping
            ? "VPS chưa nhận lệnh dừng nên các AI có thể vẫn làm tiếp."
            : "Không còn lấy được kết quả từ VPS. Hãy gửi lại.");
        continue;
      }
      if (signal.aborted !== stopping) continue;
      down = refused = 0;
      version = state.version;
      state.events = (state.events || []).filter((e) => e.n >= since);
      since = (state.events.at(-1)?.n ?? since - 1) + 1;
      onState(state);
      if (state.status !== "running" || (stopping && ++halted > 3)) return state;
    }
  }
  refreshQuotas() {
    while(this.checking.size < 2 && this.quotaQueue.size) {
      const [id,project]=this.quotaQueue.entries().next().value;
      this.quotaQueue.delete(id);
      this.checking.add(id);
      this.ai("limits",{id,project}).then(
        ()=>this.quotaFailures.delete(id),
        ()=>this.quotaFailures.set(id,Date.now()),
      ).finally(()=>{
        this.checking.delete(id);
        this.refreshQuotas();
      });
    }
  }
  async act(project, a) {
    const k = projectId(project);
    const action = a.action;
    if (action === "cloudQuotas") {
      const v = await this.ai("info", { project });
      const agents = [];
      let refreshing=false;
      for (const p of v.profiles) {
        if(p.state!=="ready" || p.enabled===false) continue;
        const failed = this.quotaFailures.get(p.id) || 0;
        const limits=p.limits || [];
        if(p.method!=="api" && p.method!=="subscription" && !this.checking.has(p.id) &&
          (a.force || (Date.now()-failed>60000 && Date.now()-(p.checked||0)>90000))) {
          this.quotaQueue.set(p.id,project);
        }
        const pending=this.checking.has(p.id) || this.quotaQueue.has(p.id);
        refreshing ||= pending;
        agents.push({
          id:p.agent, profileId:p.id, name:p.name, tag:p.tag, model:p.model,
          checked:p.checked, limits,
          message:p.issue ? "Kiểm tra quyền truy cập" :
            p.method==="api" ? "API tính phí theo sử dụng" :
            pending ? "Đang cập nhật…" : failed ? "Chưa làm mới được" :
            !limits.length ? "Chưa có số liệu" : "",
        });
      }
      this.refreshQuotas();
      return { agents, at: Date.now(), refreshing };
    }
    if (action === "chooseFolder")
      return { folder: await choosePath(this.root ? "sync" : "folder") };
    if (action === "state") {
      const here = this.here(project);
      if (here) void this.roster(true);
      const devices = this.rpc("devices"), { memoryOnly } = this.hub;
      const [server, peers, own] = await Promise.allSettled([
        memoryOnly && !this.hub.hosted ? devices.then(() => ({ profiles: [], routes: {}, cli: [], files: [], jobs: [] })) : this.rpc("info", { project }),
        devices,
        here && this.ai("info", { project }),
      ]);
      if (own.status === "rejected") throw own.reason;
      guard(!this.hub.suspended, "Phiên máy đã bị khóa.");
      return {
        ...(server.status === "fulfilled"
          ? server.value
          : {
              offline: true,
              profiles: [],
              routes: {},
              cli: [],
              files: [],
              jobs: [],
            }),
        // Accounts and files are those of this PC, also without a network.
        ...(here && { ...own.value, here }),
        ...(peers.status === "fulfilled"
          ? peers.value
          : { devices: [], noPeers: true }),
        local: this.describe(project),
      };
    }
    if (action === "configure") {
      const { name, target, allow } = a;
      let targetName;
      if (name !== undefined)
        guard(typeof name === "string" && name.trim() && name.length <= 48);
      if (target !== undefined && !["local", "cloud"].includes(target)) {
        const { devices } = await this.rpc("devices");
        const selected = devices.find(
            (d) =>
              d.id === target &&
              target !== this.me &&
              d.projects.includes(k) &&
              Date.now() - d.at < 35000,
        );
        guard(selected, "Thiết bị chưa cấp quyền dự án.");
        targetName = selected.name;
      }
      // The runs of this project stay where they are, and then it moves.
      if (target !== undefined && target !== this.target(project) && this.hub.later.busy("target", project))
        return { ...this.hub.later.keep("target", project, { op: "hybrid", action: "configure", project, target },
          "Hub chuyển nơi AI làm việc của " + project + " ngay khi AI làm xong."), target, selected: target };
      if (target !== undefined) this.hub.later.drop("target", project);
      if (allow === true) {
        guard(
          this.binding(project) && a.folder === this.binding(project),
          "Kiểm tra lại thư mục trước khi cấp quyền.",
        );
        if (this.hub.later.busy("allow", project))
          return this.hub.later.keep("allow", project, { op: "hybrid", action: "configure", project, allow, folder: a.folder },
            "Hub nhận việc của " + project + " từ các máy khác ngay khi AI làm xong.");
      }
      if (allow !== undefined) this.hub.later.drop("allow", project);
      if (name !== undefined) this.cfg.name = name.trim();
      if (target !== undefined) {
        this.cfg.targets[k] = target;
        if (targetName) this.cfg.targetNames[k] = targetName;
        else delete this.cfg.targetNames[k];
      }
      if (allow !== undefined) {
        this.cfg.permissions[k] = allow === true;
        if (!allow)
          for (const r of this.hub.runs.values()) {
            if (r.from && r.project === project) r.controller.abort();
          }
      }
      if (a.auto === false) {
        delete this.cfg.auto[k];
        this.cache.delete(k);
      }
      this.save();
      if (name !== undefined || allow !== undefined) {
        this.advertise = true;
        void this.pulse(true).catch(() => {});
      }
      return { ok: true, ...(target !== undefined && { target:this.here(project) ? "cloud" : target, selected:target }) };
    }
    if (action === "forgetMachine") {
      const { devices } = await this.rpc("devices", { forget: a.id });
      guard(!devices.some((d) => d.id === a.id), "Máy chủ chưa hỗ trợ gỡ máy. Cập nhật VPS rồi thử lại.");
      await this.rpc("roster", { forget: a.id }).catch(() => {});
      return { devices };
    }
    if (action === "share") {
      guard(this.share, "Chỉ Hub Windows đưa được bộ nhớ chung cho AI trên máy.");
      this.share.set(a.on);
      return this.describe(project);
    }
    if (action === "meaning") {
      guard(this.hub.semantic?.parts && typeof a.on === "boolean", "Chỉ Hub Windows có bộ tìm theo ý nghĩa.");
      this.cfg.noMeaning = !a.on || undefined;
      this.save();
      this.hub.semantic.turn(a.on);
      return this.describe(project);
    }
    if (typeof action === "string" && action.startsWith("root")) {
      guard(this.root, "Đồng bộ thư mục chung chỉ có trên Hub Windows của Finora.");
      return this.root.act(project, a);
    }
    if (action === "compare") return this.compare(project);
    if (typeof action === "string" && action.startsWith("mirror")) {
      const result = await this.mirror.act(project, a, this.cache.get(k));
      if (action === "mirrorOn") {
        // Two-way sync replaces the older push-before-run list.
        delete this.cfg.auto[k];
        this.cache.delete(k);
        this.save();
      }
      return result;
    }
    if (
      ["pushFiles", "previewFile", "pullFiles", "removeFiles"].includes(action)
    )
      return this.transfer(project, a);
    if (action === "teamSend") {
      const row = facts(
        this.hub.log.all.filter((x) => x.project === project),
      ).find((n) => n.id === a.ref && n.status === "accepted");
      guard(row, "Chọn ghi chú đã duyệt.");
      return this.rpc("teamSend", { project, email: a.email, text: row.text });
    }
    if (action === "teamImport") {
      const items = (await this.rpc("teamList")).items;
      const note = items.find((x) => !x.sent && x.id === a.id);
      guard(note);
      const task = randomUUID();
      this.hub.log.add(
        task,
        {
          project,
          type: "note",
          source: "Hub",
          text: clean(note.text),
          tag: "Bài học",
          status: "candidate",
          alias: note.email,
        },
        { id: stable("shared/" + project + a.id) },
      );
      return { ok: true };
    }
    if (action === "claudeLogout" || (action === "add" && a.method === "subscription")) {
      guard(this.here(project) && !this.hub.hosted && !this.hub.suspended, "Chỉ dùng Claude Code trên máy này.");
      return this.desk.ask(action,{ ...a,project });
    }
    if (action === "codexToken") {
      guard(this.here(project), "Cần thao tác trên trang web.");
      return this.desk.addToken(a);
    }
    guard(cloudOps.includes(action), "Thao tác không hợp lệ.");
    return ["versions", "upgrade", "heads", "teamList", "teamDelete"].includes(action)
      ? this.rpc(action, { ...a, project })
      : this.ai(action, { ...a, project });
  }
}
