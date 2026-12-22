import { stable, open, seal, clean } from "./log.mjs";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { hostname } from "node:os";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { choosePath } from "./picker.mjs";
import { setTimeout as delay } from "node:timers/promises";
import {
  guard,
  digest,
  scan,
  summary,
  checkFiles,
  applyFiles,
  location,
} from "../server/files.mjs";
import { replaceFile } from "./member.mjs";
import { facts } from "./memory.mjs";
import { Mirror } from "./mirror.mjs";
import { Root } from "./root.mjs";
import { unreachable } from "./network.mjs";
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
  "teamList",
  "teamDelete",
];
const read = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {});
const ttl = 120000;
// How long to wait for a dropped VPS connection before giving up on a result.
const patience = 90000;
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
    this.path = join(hub.dir, "connector.json");
    this.cfg = {
      name: hub.hosted ? "Finora Web" : hostname().slice(0, 48),
      targets: {},
      targetNames: {},
      permissions: {},
      auto: {},
      ...read(this.path),
    };
    this.quotaQueue = new Map();
    this.quotaFailures = new Map();
    this.checking = new Set();
    this.cache = new Map();
    this.done = new Map();
    this.advertise = false;
    this.patience = patience;
    this.mirror = new Mirror(this, projectId);
    if (hub.companion) this.root = new Root(this, projectId);
  }
  save() {
    replaceFile(this.hub.dir, "connector.json", JSON.stringify(this.cfg));
    this.hub.ping();
  }
  binding(p) {
    return this.hub.bindings[projectId(p)]?.folder || "";
  }
  target(p) {
    return this.cfg.targets[projectId(p)] || (this.hub.hosted ? "cloud" : "local");
  }
  describe(p) {
    const id = projectId(p);
    return {
      id,
      device: this.me,
      name: this.cfg.name,
      target: this.target(p),
      allow: !!this.cfg.permissions[id],
      auto: this.cfg.auto[id]?.paths || [],
      folder: this.binding(p),
      member: !!this.hub.member,
      companion: !!this.hub.companion,
      mirror: this.mirror.describe(p),
      root: this.root?.describe(),
    };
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
  async rpc(op, args = {}) {
    guard(!this.hub.suspended, "Phiên máy đã bị khóa.");
    const r = await this.hub.call(
      "/api/hybrid",
      JSON.stringify({ ...args, device: this.me, op }),
    );
    const v = await r.json().catch(() => ({}));
    if (!r.ok)
      throw Object.assign(
        Error(v.error || "Máy chủ Hybrid không phản hồi."),
        { transient: r.status >= 500 || r.status === 429 },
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
    const projects = Object.keys(this.cfg.permissions).filter(
      (k) => this.cfg.permissions[k] && this.hub.bindings[k]?.folder,
    );
    const bindings = { ...this.hub.bindings };
    // A device that only syncs files still shows its status to the others.
    const quiet = !projects.length && !this.mirror.report().length;
    if (!force && quiet && !this.advertise) return;
    this.busy = true;
    try {
      this.advertise = false;
      const { item } = await this.rpc("pulse", {
        name: this.cfg.name,
        projects,
        mirror: this.mirror.report(),
      });
      if (!item) return;
      const { id, from, to, body } = item;
      guard(to === this.me && from !== this.me);
      const cached = this.done.get(id);
      if (cached) {
        if (cached.publish) await this.syncHandoff();
        await this.rpc("respond", { id, body: cached.body });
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
        mirror: this.mirror.report(),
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
      // If publishing fails, the next pulse retries only sync and the ACK.
      this.done.set(id, { body: reply, publish: !!result.task });
      if (this.done.size > 100) this.done.delete(this.done.keys().next().value);
      if (result.task) await this.syncHandoff();
      await this.rpc("respond", { id, body: reply });
    } catch (e) {
      this.advertise = true;
      throw e;
    } finally {
      this.busy = false;
    }
  }
  async send(to, a) {
    guard(
      (!a.write && !a.flow.includes("test")) || a.approved === true,
      "Xác nhận yêu cầu trên máy gửi và máy nhận.",
    );
    await this.syncHandoff();
    const id = randomUUID(),
      from = this.me,
      k = this.hub.log.key;
    const { project, task, text, context, flow, modes, tagged, base, file } = a;
    const body = seal(k, marker(id, from, to), {
      at: Date.now(),
      to,
      project,
      task,
      text,
      context,
      flow,
      modes,
      models: a.models,
      tagged,
      base,
      file,
      write: a.write === true,
      approved: a.approved === true,
    });
    const uncertain =
      "Chưa xác nhận được máy đích. Kiểm tra lịch sử sau khi kết nối lại trước khi gửi lại.";
    try {
      await this.rpc("enqueue", {
        id,
        body,
        to,
        projectId: projectId(project),
      });
    } catch (e) {
      if (unreachable(e)) throw Error(uncertain);
      throw e;
    }
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      await delay(850);
      if (this.hub.suspended) throw Error(uncertain);
      const { result } = await this.rpc("reply", { id }).catch(() => ({}));
      if (!result) continue;
      const reply = open(k, { ...marker(id, to, from, true), blob: result });
      guard(!reply.error, reply.error);
      try {
        await this.syncHandoff();
      } catch {
        throw Error(
          "Máy đích đã nhận việc. Đợi đồng bộ hội thoại, không gửi lại.",
        );
      }
      return { ...reply, remote: true };
    }
    await this.rpc("withdraw", { id }).catch(() => {});
    throw Error(uncertain);
  }
  async compare(project) {
    const root = this.binding(project);
    const { files, skipped, clipped } = root
      ? scan(root)
      : { files: [], skipped: 0, clipped: false };
    const remote = await this.rpc("download", { project });
    checkFiles(remote.files);
    const local = new Map(files.map((f) => [f.path, f.text]));
    const cloud = new Map(remote.files.map((f) => [f.path, f.text]));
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
    return { rows, skipped, clipped, ticket };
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
  async prepare(project, write = false) {
    const k = projectId(project);
    if (this.mirror.enabled(project)) {
      await this.mirror.pass(project);
      const { conflicts = [], held = 0 } = this.mirror.describe(project) || {};
      guard(
        !conflicts.length && !held,
        "Có " + (conflicts.length + held) +
          " tệp cần bạn chọn bản. Mở Trung tâm Hybrid → Đồng bộ tệp trước khi chạy trên VPS.",
      );
    }
    const auto = this.cfg.auto[k];
    const info = await this.rpc("info", { project });
    guard(
      this.cfg.auto[k] === auto,
      "Quyền tự đẩy đã đổi. Kiểm tra lại tệp trước khi chạy.",
    );
    if (auto) {
      guard(
        info.revision === auto.base,
        "Có thay đổi trên VPS. So sánh tệp trước khi tiếp tục hoặc tắt tự đẩy.",
      );
      const files = checkFiles(
        auto.paths.map((path) => ({
          path,
          text: readFileSync(location(this.binding(project), path), "utf8"),
        })),
      );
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
  // Stop a job and return what the VPS last knew about it.
  async halt(project, job) {
    for (let i = 0; i < 5; i++) {
      try {
        return await this.rpc("stop", { project, job });
      } catch (e) {
        if (!unreachable(e)) return {};
        if (i < 4) await delay(1500);
      }
    }
    throw Error(
      "Mất kết nối khi dừng. VPS có thể vẫn chạy. Mở Hoạt động VPS và chọn Dừng khi có mạng.",
    );
  }
  async run(project, task, info, o) {
    const batch = !!o.sequence;
    const job = batch ? (info.job ??= randomUUID()) : randomUUID();
    guard(!o.signal.aborted, "Đã dừng.");
    if (!batch || !o.index) {
      try {
        await this.rpc("start", {
          project,
          agent: o.id,
          profileId: o.profileId,
          prompt: o.prompt,
          task,
          job,
          base: info.revision,
          write: !!o.write,
          sequence: o.sequence,
          teamBuild: o.teamBuild,
          crew: o.crew,
          tuning: o.tuning,
          models: o.models,
        });
      } catch (e) {
        // The server might already be running the job. Never resend start.
        // Keep asking while the network is down, stop at the first real reply.
        const lost = unreachable(e),
          until = Date.now() + (lost ? this.patience : 0);
        let known;
        for (;;) {
          try {
            known = await this.rpc("poll", { project, job });
            break;
          } catch (again) {
            if (!unreachable(again) || Date.now() >= until || o.signal.aborted)
              break;
            o.onStep("Mất kết nối VPS. Đang chờ mạng để xác nhận lượt chạy.");
            await delay(2000);
          }
        }
        if (!known || known.task !== task)
          throw Error(
            (lost
              ? "Chưa xác nhận được lượt VPS."
              : clean(e.message).slice(0, 160)) +
              " Kiểm tra Hoạt động VPS trước khi gửi lại.",
          );
      }
    }
    o.onJob?.(job);
    let received=0, heard=0, n = batch ? info.progress || 0 : 0,
      last = "",
      miss = 0,
      down = 0;
    const finish = (state) => {
      o.onState(state);
      for (const e of state.events || []) if (e.n >= heard) {
        o.onEvent(e);
        heard = e.n + 1;
      }
      for (const out of state.outputs?.slice(received) || []) {
        o.onOutput(out);
        received++;
      }
      if (state.status === "running") return;
      guard(state.status==="done" && state.summary, state.error || "Chưa xác nhận được kết quả nhóm.");
      info.revision = state.summary.revision;
      return state.summary;
    };
    for (;;) {
      if (o.signal.aborted) {
        const last = await this.halt(project, job);
        // The VPS may have saved just before the stop arrived. Say so.
        if ((o.teamBuild || o.crew) && last.status === "done" && last.summary)
          return finish(last);
        const saved = (last.outputs || [])
          .slice(o.index || 0)
          .reduce((sum, out) => sum + (out.changed || 0), 0);
        throw Error(
          saved
            ? "Đã dừng. VPS đã lưu " +
              saved +
              " tệp trước khi nhận lệnh dừng. Xem Hoạt động VPS."
            : "Đã dừng.",
        );
      }
      await delay(this.hub.hosted ? 450 : 1100);
      let state;
      try {
        state = await this.rpc("poll", { project, job, since: heard });
        if (down) o.onStep("Đã kết nối lại VPS. Đang nhận tiếp kết quả.");
        miss = down = 0;
      } catch (e) {
        if (unreachable(e)) {
          if (!down) o.onStep("Mất kết nối VPS. Lượt chạy vẫn tiếp tục, đang thử lại.");
          down ||= Date.now();
          if (Date.now() - down < this.patience) continue;
        } else if (++miss <= 8) continue;
        throw Error("Mất kết nối. Kiểm tra kết quả trong Hoạt động VPS.");
      }
      for (const line of state.steps.slice(n)) o.onStep("VPS · " + line);
      n = state.steps.length;
      if (state.partial && last !== state.partial) {
        last = state.partial;
        o.onDelta(last);
      }
      if (batch) info.progress = n;
      if (o.teamBuild || o.crew) {
        const summary = finish(state);
        if (!summary) continue;
        return summary;
      }
      const result = state.outputs?.[o.index || 0] || (!batch && state.result);
      if (!result && state.status === "running") continue;
      guard(result, state.error || "Tác vụ VPS chưa hoàn tất.");
      info.revision = result.revision || info.revision;
      o.onStep(
        "VPS · " +
          result.used +
          (o.write ? " · " + result.changed + " tệp thay đổi" : ""),
      );
      return result;
    }
  }
  refreshQuotas() {
    while(this.checking.size < 2 && this.quotaQueue.size) {
      const [id,project]=this.quotaQueue.entries().next().value;
      this.quotaQueue.delete(id);
      this.checking.add(id);
      this.rpc("limits",{id,project}).then(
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
      const v = await this.rpc("info", { project });
      const agents = [];
      let refreshing=false;
      for (const p of v.profiles) {
        if(p.state!=="ready" || p.enabled===false) continue;
        const failed = this.quotaFailures.get(p.id) || 0;
        const limits=p.limits || [];
        if(p.method!=="api" && !this.checking.has(p.id) &&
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
      return { folder: await choosePath("folder") };
    if (action === "state") {
      const [server, peers] = await Promise.allSettled([
        this.rpc("info", { project }),
        this.rpc("devices"),
      ]);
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
      guard(
        !this.hub.runs.size || (target === undefined && allow !== true),
        "Đợi các tác vụ hoàn tất.",
      );
      if (allow === true)
        guard(
          this.binding(project) && a.folder === this.binding(project),
          "Kiểm tra lại thư mục trước khi cấp quyền.",
        );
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
      return { ok: true };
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
    guard(cloudOps.includes(action), "Thao tác Hybrid không hợp lệ.");
    return this.rpc(action, { ...a, project });
  }
}
