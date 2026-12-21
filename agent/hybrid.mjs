import { stable, open, seal, clean } from "./log.mjs";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { hostname } from "node:os";
import {
  readFileSync,
  realpathSync,
  writeFileSync,
  existsSync,
  mkdirSync,
} from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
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
const projectId = (p) => stable("workspace:" + p);
const cloudOps = [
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
const marker = (id, from, to, reply = false) => ({
  id,
  task: from,
  device: to,
  kind: reply ? "reply" : "transfer",
});
export async function chooseFolder() {
  const ps = join(
    process.env.SystemRoot,
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  const script =
    "$env:PSModulePath=Join-Path $PSHOME 'Modules'; [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false);Add-Type -AssemblyName System.Windows.Forms;$d=[Windows.Forms.FolderBrowserDialog]::new();$d.Description='AI Memory Hub - Chon thu muc du an';$w=[Windows.Forms.Form]::new();$w.TopMost=$true;try{if($d.ShowDialog($w) -eq 'OK'){[Console]::Write($d.SelectedPath)}}finally{$d.Dispose();$w.Dispose()}";
  const { stdout } = await promisify(execFile)(
    ps,
    ["-NoProfile", "-STA", "-Command", script],
    { timeout: 180000, windowsHide: true, encoding: "utf8" },
  );
  return { folder: stdout.trim() };
}
export class Connector {
  constructor(hub) {
    this.hub = hub;
    this.me = hub.log.device;
    this.path = join(hub.dir, "connector.json");
    this.cfg = {
      name: hostname().slice(0, 48),
      targets: {},
      permissions: {},
      auto: {},
      ...read(this.path),
    };
    this.cache = new Map();
    this.pending = new Map();
    this.done = new Map();
  }
  save() {
    replaceFile(this.hub.dir, "connector.json", JSON.stringify(this.cfg));
    this.hub.ping();
  }
  binding(p) {
    return this.hub.bindings[projectId(p)]?.folder || "";
  }
  target(p) {
    return this.cfg.targets[projectId(p)] || "local";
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
    };
  }
  revoke(p) {
    const key = projectId(p);
    delete this.cfg.permissions[key];
    delete this.cfg.auto[key];
    delete this.cfg.targets[key];
    this.cache.delete(key);
    this.save();
  }
  async rpc(op, args = {}) {
    guard(!this.hub.suspended, "Phiên máy đã bị khóa.");
    const r = await this.hub.call(
      "/api/hybrid",
      JSON.stringify({ ...args, device: this.me, op }),
    );
    const v = await r.json().catch(() => ({}));
    guard(r.ok, v.error || "Máy chủ Hybrid không phản hồi.");
    return v;
  }
  // Wait out an exchange that may have read the log before this handoff.
  async syncHandoff() {
    if (this.hub.log.syncing) await this.hub.log.syncing;
    await this.hub.sync();
  }
  async pulse(force = false) {
    if (this.busy || this.hub.suspended || (!this.hub.online && !force)) return;
    const projects = Object.keys(this.cfg.permissions).filter(
      (k) => this.cfg.permissions[k] && this.hub.bindings[k]?.folder,
    );
    if (!force && !projects.length) return;
    this.busy = true;
    try {
      const { item } = await this.rpc("pulse", {
        name: this.cfg.name,
        projects,
      });
      if (!item) return;
      const { id, from, to, body } = item;
      if (this.done.has(id))
        return this.rpc("respond", { id, body: this.done.get(id) });
      const key = this.hub.log.key;
      let result;
      try {
        guard(to === this.me && from !== this.me);
        const v = open(key, { ...marker(id, from, to), blob: body });
        guard(
          Math.abs(Date.now() - v.at) < ttl &&
            projects.includes(projectId(v.project)) &&
            v.to === to,
        );
        guard(!this.hub.log.events.has(id), "Lệnh đã nhận.");
        await this.syncHandoff();
        guard(
          this.cfg.permissions[projectId(v.project)] && this.binding(v.project),
          "Đã thu hồi quyền.",
        );
        guard(
          !(v.write || v.flow.includes("test")) || v.approved === true,
          "Máy gửi chưa xác nhận quyền.",
        );
        const t = await this.hub.dispatch(
          {
            op: "run",
            project: v.project,
            task: v.task,
            text: v.text,
            context: v.context,
            flow: v.flow,
            modes: v.modes,
            tagged: v.tagged,
            base: v.base,
            file: v.file,
            write: v.write === true,
            approved: v.approved === true,
          },
          false,
          { from, request: id },
        );
        await this.syncHandoff();
        result = { task: t.task };
      } catch (e) {
        result = { error: clean(e.message).slice(0, 200) };
      }
      const reply = seal(key, marker(id, to, from, true), result);
      this.done.set(id, reply);
      if (this.done.size > 100) this.done.delete(this.done.keys().next().value);
      await this.rpc("respond", { id, body: reply });
    } finally {
      this.busy = false;
    }
  }
  async send(to, a) {
    guard(
      (!a.write && !a.flow.includes("test")) || a.approved === true,
      "Xác nhận yêu cầu trên máy gửi và máy nhận.",
    );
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
      tagged,
      base,
      file,
      write: a.write === true,
      approved: a.approved === true,
    });
    await this.syncHandoff();
    await this.rpc("enqueue", { id, body, to, projectId: projectId(project) });
    for (let i = 0; i < 30; i++) {
      await delay(850);
      const { result } = await this.rpc("reply", { id });
      if (!result) continue;
      const reply = open(k, { ...marker(id, to, from, true), blob: result });
      guard(!reply.error, reply.error);
      await this.syncHandoff();
      return { ...reply, remote: true };
    }
    await this.rpc("withdraw", { id });
    throw Error(
      "Máy đích chưa xác nhận. Kiểm tra hoạt động trước khi gửi lại.",
    );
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
        };
      });
    const ticket = randomUUID();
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
        files: remove ? [] : checkFiles(files),
        remove: remove ? paths : [],
      });
      if (upload && a.auto) this.cfg.auto[k] = { paths, base: result.revision };
      else delete this.cfg.auto[k];
      this.save();
    } else {
      guard(r.root && a.action === "pullFiles", "Hãy gắn thư mục trên máy.");
      const current = await this.rpc("download", { project });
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
    const auto = this.cfg.auto[k];
    const info = await this.rpc("info", { project });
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
        });
        auto.base = info.revision = result.revision;
        this.save();
      }
    }
    return info;
  }
  async run(project, task, info, o) {
    const batch = !!o.sequence;
    const job = batch ? (info.job ??= randomUUID()) : randomUUID();
    guard(!o.signal.aborted, "Đã dừng.");
    if (!batch || !o.index)
      await this.rpc("start", {
        project,
        agent: o.id,
        prompt: o.prompt,
        task,
        job,
        base: info.revision,
        write: !!o.write,
        sequence: o.sequence,
      });
    let n = batch ? info.progress || 0 : 0,
      last = "",
      miss = 0;
    for (;;) {
      if (o.signal.aborted) {
        await this.rpc("stop", { project, job }).catch(() => {});
        throw Error("Đã dừng.");
      }
      await delay(1100);
      let state;
      try {
        state = await this.rpc("poll", { project, job });
        miss = 0;
      } catch {
        if (++miss > 8)
          throw Error("Mất kết nối. Kiểm tra kết quả trong Hoạt động VPS.");
        continue;
      }
      for (const line of state.steps.slice(n)) o.onStep("VPS · " + line);
      n = state.steps.length;
      if (state.partial && last !== state.partial) {
        last = state.partial;
        o.onDelta(last);
      }
      if (batch) info.progress = n;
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
  async act(project, a) {
    const k = projectId(project);
    const action = a.action;
    if (action === "cloudQuotas") {
      const v = await this.rpc("info", { project });
      const agents = [];
      for (const [id, r] of Object.entries(v.routes)) {
        const p = v.profiles.find((p) => p.id === r.primary);
        if (!p) continue;
        let limits = p.limits || [],
          warning = "";
        if (
          p.method === "device" &&
          (a.force || !p.checked || Date.now() - p.checked > 90000)
        ) {
          try {
            limits = (await this.rpc("limits", { id: p.id })).limits;
          } catch {
            warning = " · Chưa làm mới được";
          }
        }
        agents.push({
          id,
          limits,
          message:
            p.name +
            (p.method === "api"
              ? " · API tính phí theo sử dụng"
              : limits.length
                ? ""
                : " · Chưa có số liệu") +
            warning,
        });
      }
      return { agents, at: Date.now() };
    }
    if (action === "chooseFolder") return chooseFolder();
    if (action === "state") {
      const [server, peers] = await Promise.all([
        this.rpc("info", { project }),
        this.rpc("devices"),
      ]);
      return { ...server, ...peers, local: this.describe(project) };
    }
    if (action === "configure") {
      guard(!this.hub.runs.size, "Đợi các tác vụ hoàn tất.");
      const { name, target, allow } = a;
      guard(typeof name === "string" && name.trim() && name.length <= 48);
      if (!["local", "cloud"].includes(target)) {
        const { devices } = await this.rpc("devices");
        guard(
          devices.some(
            (d) =>
              d.id === target &&
              target !== this.me &&
              d.projects.includes(k) &&
              Date.now() - d.at < 35000,
          ),
          "Thiết bị chưa cấp quyền dự án.",
        );
      }
      guard(
        !allow || this.binding(project),
        "Gắn thư mục trước khi bật kết nối từ xa.",
      );
      this.cfg.name = name.trim();
      this.cfg.targets[k] = target;
      this.cfg.permissions[k] = allow === true;
      if (!a.auto) delete this.cfg.auto[k];
      this.save();
      await this.pulse(true);
      return { ok: true };
    }
    if (action === "compare") return this.compare(project);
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
