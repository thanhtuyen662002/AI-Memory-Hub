// Two-way file sync between the folder on this machine and the VPS copy.
// It writes only when exactly one side changed since both were last equal.
// Anything else waits for the user. Only inside the sync folder does a deletion
// travel, when the other side is unchanged and after a copy is kept here.
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { open, seal } from "./log.mjs";
import { replaceFile } from "./member.mjs";
import { unreachable } from "./network.mjs";
import {
  applyFiles,
  checkFiles,
  checkText,
  digest,
  guard,
  location,
  scan,
  summary,
  validPath,
} from "../server/files.mjs";

const settle = 2000;
const bulk = 25;
const keepBackups = 200;
const keepFor = 30 * 86400000;
const wait = "Tệp trên VPS vừa đổi. Hub sẽ tự thử lại.";
const offline =
  "Mất kết nối VPS. Thay đổi vẫn an toàn trên máy này, Hub sẽ tự thử lại.";

// local, base and cloud are content hashes. null means the file is absent.
export function decide(local, base, cloud) {
  if (local === cloud) return local === null ? "forget" : "same";
  if (base === null) {
    if (local === null) return "pull";
    if (cloud === null) return "push";
    return "both";
  }
  if (local === null) return "localGone";
  if (cloud === null) return "cloudGone";
  if (local === base) return "pull";
  if (cloud === base) return "push";
  return "both";
}

export class Mirror {
  constructor(connector, id) {
    this.connector = connector;
    this.hub = connector.hub;
    this.id = id;
    this.live = new Map();
    this.busy = new Map();
    const file = join(this.hub.dir, "mirror.json");
    this.cfg = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  }
  save() {
    replaceFile(this.hub.dir, "mirror.json", JSON.stringify(this.cfg));
  }
  enabled(project) {
    return !!this.cfg[this.id(project)];
  }
  paths(project) {
    return new Set(Object.keys(this.cfg[this.id(project)]?.files || {}));
  }
  // Paths and counts for the screen. File contents never leave through here.
  describe(project) {
    const k = this.id(project),
      c = this.cfg[k];
    if (!c) return null;
    const live = this.live.get(k) || {};
    return {
      count: Object.keys(c.files).length,
      fresh: c.fresh,
      auto: !!c.auto,
      skipped: live.skipped || 0,
      last: c.last || 0,
      issue: live.issue || "",
      held: live.held || 0,
      conflicts: live.conflicts || [],
      blocked: live.blocked || [],
      sent: c.sent || 0,
      received: c.received || 0,
    };
  }
  // Counts only, for the owner's other devices.
  report() {
    return Object.entries(this.cfg)
      .slice(0, 50)
      .map(([project, c]) => ({
        project,
        files: Object.keys(c.files).length,
        waiting:
          (this.live.get(project)?.conflicts?.length || 0) +
          (this.live.get(project)?.held || 0),
        at: c.last || 0,
      }));
  }
  off(k) {
    if (!this.cfg[k]) return;
    delete this.cfg[k];
    this.live.delete(k);
    this.save();
  }
  // Everything in this folder follows the VPS. Nothing is assumed equal yet.
  adopt(project, folder) {
    const k = this.id(project);
    this.cfg[k] = { project, folder, files: {}, fresh: true, skip: [], auto: true };
    this.live.delete(k);
    this.save();
  }
  forget(k, paths) {
    const c = this.cfg[k];
    if (!c) return;
    for (const path of paths) {
      delete c.files[path];
      if (c.fresh && !c.skip.includes(path)) c.skip.push(path);
    }
    this.save();
  }
  allowed(k, c) {
    return (
      this.cfg[k] === c &&
      !this.hub.suspended &&
      this.hub.canReceive?.() !== false &&
      this.connector.binding(c.project) === c.folder
    );
  }
  read(root, path) {
    try {
      const file = location(root, path);
      const at = lstatSync(file).mtimeMs;
      const bytes = readFileSync(file);
      return { hash: digest(bytes), text: bytes.toString("utf8"), at };
    } catch (e) {
      return e.code === "ENOENT" ? { hash: null } : { error: true };
    }
  }
  backup(project, items, reason) {
    const dir = join(this.hub.dir, "backups");
    mkdirSync(dir, { recursive: true });
    const x = { id: randomUUID(), kind: "files" };
    x.blob = seal(this.hub.log.key, x, {
      project,
      items,
      reason,
      at: Date.now(),
      auto: true,
    });
    writeFileSync(
      join(dir, x.id + ".snapshot"),
      JSON.stringify({ ...x, auto: true }),
      { mode: 0o600, flag: "wx" },
    );
  }
  snapshots() {
    const dir = join(this.hub.dir, "backups");
    if (!existsSync(dir)) return [];
    return readdirSync(dir)
      .filter((n) => /^[a-f0-9-]{36}\.snapshot$/.test(n))
      .map((n) => ({ file: join(dir, n), at: statSync(join(dir, n)).mtimeMs }))
      .sort((a, b) => b.at - a.at);
  }
  // Manual backups are never removed. Automatic ones go only when old and many.
  prune() {
    for (const { file, at } of this.snapshots().slice(keepBackups)) {
      if (Date.now() - at < keepFor) continue;
      try {
        if (JSON.parse(readFileSync(file, "utf8")).auto === true)
          unlinkSync(file);
      } catch {}
    }
  }
  load(file) {
    const x = JSON.parse(readFileSync(file, "utf8"));
    return { id: x.id, ...open(this.hub.log.key, x) };
  }
  history(project) {
    const items = [];
    for (const { file, at } of this.snapshots().slice(0, keepBackups)) {
      if (items.length >= 20) break;
      try {
        const v = this.load(file);
        if (v.project !== project) continue;
        const paths = v.items.filter((f) => f.text !== null).map((f) => f.path);
        if (paths.length)
          items.push({ id: v.id, at: v.at || at, reason: v.reason || "", paths });
      } catch {}
    }
    return { items };
  }
  restore(project, a) {
    const root = this.connector.binding(project);
    guard(
      root && a.confirm === true && /^[a-f0-9-]{36}$/.test(a.id || ""),
      "Gắn thư mục và xác nhận trước khi khôi phục.",
    );
    guard(!this.hub.runs.size, "Đợi lượt chạy trên máy này kết thúc.");
    const file = join(this.hub.dir, "backups", a.id + ".snapshot");
    guard(existsSync(file), "Bản sao không còn trên máy.");
    const v = this.load(file);
    const item = v.items.find((f) => f.path === a.path && f.text !== null);
    guard(v.project === project && item, "Bản sao không thuộc dự án này.");
    const now = this.read(root, a.path);
    guard(!now.error, "Không đọc được tệp hiện tại.");
    this.write(project, root, [{ path: a.path, text: item.text }], [now.hash], "Trước khi khôi phục");
    return { path: a.path };
  }
  write(project, root, files, hashes, reason) {
    applyFiles(
      root,
      files,
      new Map(files.map((f, i) => [f.path, hashes[i]])),
      (items) => {
        const old = items.filter((f) => f.text !== null);
        if (old.length) this.backup(project, old, reason);
      },
    );
    this.prune();
  }
  enable(project, a, view) {
    const k = this.id(project),
      folder = this.connector.binding(project);
    guard(
      a.confirm === true &&
        folder &&
        view?.root === folder &&
        view.ticket === a.ticket &&
        Date.now() - view.at < 600000 &&
        Array.isArray(a.paths) &&
        a.paths.length &&
        a.paths.length <= 600 &&
        a.paths.every((p) => view.local.has(p) || view.cloud.has(p)),
      "So sánh lại, chọn tệp rồi xác nhận bật đồng bộ.",
    );
    // Changing the list keeps what is already known about shared files.
    const known = this.cfg[k]?.folder === folder ? this.cfg[k] : undefined;
    const files = Object.fromEntries(
      [...new Set(a.paths)].map((path) => {
        const text = view.local.get(path);
        return [
          path,
          text !== undefined && text === view.cloud.get(path)
            ? digest(text)
            : (known?.files[path] ?? null),
        ];
      }),
    );
    // Files the user could see and did not pick stay out until picked.
    const skip = [...new Set([...view.local.keys(), ...view.cloud.keys()])].filter(
      (path) => !Object.hasOwn(files, path),
    );
    this.cfg[k] = {
      project,
      folder,
      files,
      fresh: a.fresh === true,
      skip,
      last: known?.last,
      sent: known?.sent,
      received: known?.received,
    };
    this.live.delete(k);
    this.save();
  }
  async tick() {
    if (this.ticking) return this.ticking;
    this.ticking = this.round().finally(() => (this.ticking = null));
    return this.ticking;
  }
  async round() {
    try {
      this.connector.root?.provision();
    } catch {} // A folder in use is taken on the next round.
    const list = Object.values(this.cfg),
      auto = list.filter((c) => c.auto && this.allowed(this.id(c.project), c));
    // One small question for all projects, then details only where needed.
    const { heads = {} } = auto.length
      ? await this.connector
          .rpc("heads", { projects: auto.map((c) => c.project).slice(0, 200) })
          .catch(() => ({}))
      : {};
    for (const c of list)
      await this.pass(c.project, { head: heads[c.project] }).catch(() => {});
  }
  // One job per project at a time. A plain pass joins the job already running.
  pass(project, options = {}) {
    const k = this.id(project);
    return !options.bulk && this.busy.has(k)
      ? this.busy.get(k)
      : this.alone(k, () => this.exchange(k, options));
  }
  alone(k, work) {
    const before = this.busy.get(k) || Promise.resolve();
    const job = before
      .catch(() => {})
      .then(work)
      .finally(() => this.busy.get(k) === job && this.busy.delete(k));
    this.busy.set(k, job);
    return job;
  }
  async exchange(k, { bulk: accept = false, head } = {}) {
    const c = this.cfg[k];
    if (!c) return;
    const before = JSON.stringify(this.describe(c.project));
    const note = (state) => {
      // The user changed the list meanwhile. This result is about the old one.
      if (this.cfg[k] !== c) return;
      this.live.set(k, { ...this.live.get(k), ...state });
      if (JSON.stringify(this.describe(c.project)) !== before) this.hub.ping();
    };
    if (this.connector.binding(c.project) !== c.folder) return this.off(k);
    if (!this.allowed(k, c) || this.hub.runs.size) return;
    let found = [],
      skipped = 0,
      seen = "";
    if (c.fresh) {
      try {
        const all = scan(c.folder);
        found = all.files.map((f) => f.path);
        skipped = all.skipped + (all.clipped ? 1 : 0);
        seen = digest(JSON.stringify([summary(all.files), skipped]));
      } catch {
        return note({
          clean: "",
          issue: existsSync(c.folder)
            ? "Không đọc được thư mục. Kiểm tra ổ đĩa và quyền."
            : "Không thấy thư mục của dự án trên máy này.",
        });
      }
      if (c.auto && head && this.live.get(k)?.clean === head + seen) {
        c.last = Date.now();
        return;
      }
    }
    let info;
    try {
      info = await this.connector.rpc("info", { project: c.project });
    } catch (e) {
      return note({ clean: "", issue: unreachable(e) ? offline : e.message });
    }
    if (!this.allowed(k, c) || this.hub.runs.size) return;
    const remote = new Map(info.files.map((f) => [f.path, f.hash]));
    const paths = new Set(Object.keys(c.files));
    if (c.fresh) {
      const skip = new Set(c.skip);
      for (const path of [...remote.keys(), ...found])
        if (!skip.has(path) && !paths.has(path)) {
          if (paths.size < 600) paths.add(path);
          else skipped++;
        }
    }
    const pull = [],
      push = [],
      gone = [], // Deleted here, unchanged on the VPS.
      drop = [], // Removed from the VPS, unchanged here.
      conflicts = [],
      blocked = [];
    const missing = [],
      absent = this.live.get(k)?.missing || [];
    let settled = false,
      later = false;
    for (const path of paths) {
      const cloud = remote.get(path) ?? null,
        base = c.files[path] ?? null;
      const local = validPath(path)
        ? this.read(c.folder, path)
        : { error: true };
      if (local.error) {
        blocked.push(path);
        continue;
      }
      const step = decide(local.hash, base, cloud);
      if (step === "same") {
        if (base !== cloud) {
          c.files[path] = cloud;
          settled = true;
        }
      } else if (step === "forget") {
        if (Object.hasOwn(c.files, path)) {
          delete c.files[path];
          settled = true;
        }
      } else if (step === "pull") pull.push({ path, local: local.hash, cloud });
      else if (step === "push") {
        if (!checkText(local.text)) blocked.push(path);
        // An editor may still be writing. Take the file on the next pass.
        else if (Date.now() - local.at >= settle || accept)
          push.push({ path, text: local.text, hash: local.hash, base });
        else later = true;
      } else if (c.auto && step === "localGone" && cloud === base) {
        // Some editors replace a file by deleting it first. Look twice.
        missing.push(path);
        if (accept || absent.includes(path)) gone.push({ path, base });
        else later = true;
      }
      else if (c.auto && step === "cloudGone" && local.hash === base)
        drop.push({ path, base });
      else
        conflicts.push({ path, kind: step, local: local.hash, cloud });
    }
    if (settled) this.save();
    // Only changes to files that were already shared count as a mass change.
    const known = (list) => list.filter((f) => c.files[f.path]).length;
    const incoming = known(pull) + drop.length,
      outgoing = known(push) + gone.length,
      shared = Object.values(c.files).filter(Boolean).length;
    // An emptied folder looks the same as a lost one, so it waits as well.
    const emptied = [gone, drop].some((x) => x.length > 1 && x.length === shared);
    if (!accept && (Math.max(incoming, outgoing) > bulk || emptied)) {
      note({
        clean: "",
        missing,
        skipped,
        conflicts,
        blocked,
        held: incoming + outgoing,
        issue: "Nhiều tệp đổi cùng lúc. Kiểm tra rồi chọn Đồng bộ ngay.",
      });
      return;
    }
    let issue = "";
    try {
      if (pull.length) {
        const data = await this.connector.rpc("download", {
          project: c.project,
        });
        const text = new Map(data.files.map((f) => [f.path, f.text]));
        guard(
          pull.every(
            (f) => text.has(f.path) && digest(text.get(f.path)) === f.cloud,
          ),
          wait,
        );
        if (!this.allowed(k, c) || this.hub.runs.size) return;
        // One file at a time, so a locked file does not hold back the others.
        for (const f of pull) {
          try {
            this.write(
              c.project,
              c.folder,
              [{ path: f.path, text: text.get(f.path) }],
              [f.local],
              "Trước khi nhận bản mới từ VPS",
            );
            c.files[f.path] = f.cloud;
            c.received = (c.received || 0) + 1;
          } catch {
            issue = "Chưa ghi được " + f.path + ". Đóng tệp nếu đang mở, Hub sẽ thử lại.";
          }
        }
        this.save();
      }
      for (const f of drop) {
        const now = this.read(c.folder, f.path);
        if (now.hash !== f.base) continue; // Edited meanwhile. Decide next time.
        this.backup(
          c.project,
          [{ path: f.path, text: now.text }],
          "Trước khi xóa theo máy khác",
        );
        try {
          unlinkSync(location(c.folder, f.path));
          delete c.files[f.path];
          c.received = (c.received || 0) + 1;
        } catch {
          issue = "Chưa xóa được " + f.path + ". Đóng tệp nếu đang mở, Hub sẽ thử lại.";
        }
      }
      if (drop.length) {
        this.prune();
        this.save();
      }
      if (gone.length) {
        const data = await this.connector.rpc("download", {
          project: c.project,
        });
        const old = gone.map(({ path, base }) => {
          const text = data.files.find((f) => f.path === path)?.text;
          guard(text !== undefined && digest(text) === base, wait);
          return { path, text };
        });
        guard(
          this.allowed(k, c) &&
            existsSync(c.folder) &&
            gone.every((f) => this.read(c.folder, f.path).hash === null),
          wait,
        );
        this.backup(c.project, old, "Đã xóa trên máy này");
        this.prune();
      }
      if (push.length || gone.length) {
        await this.connector.rpc("upload", {
          project: c.project,
          base: info.revision,
          confirm: true,
          files: checkFiles(push.map(({ path, text }) => ({ path, text }))),
          remove: gone.map((f) => f.path),
        });
        if (this.cfg[k] !== c) return;
        for (const f of push) c.files[f.path] = f.hash;
        for (const f of gone) delete c.files[f.path];
        c.sent = (c.sent || 0) + push.length + gone.length;
        this.save();
      }
    } catch (e) {
      issue ||= unreachable(e) ? offline : e.message;
    }
    if (this.cfg[k] !== c) return;
    if (!issue) c.last = Date.now();
    const idle =
      !issue && !settled && !later &&
      ![pull, push, gone, drop, conflicts, blocked].some((x) => x.length);
    note({
      clean: idle ? info.revision + seen : "",
      missing,
      skipped,
      conflicts,
      blocked,
      held: 0,
      issue,
    });
  }
  async view(project, path) {
    const c = this.cfg[this.id(project)];
    guard(c && typeof path === "string", "Chưa bật đồng bộ cho dự án này.");
    const data = await this.connector.rpc("download", { project });
    const local = this.read(c.folder, path);
    guard(!local.error, "Không đọc được tệp trên máy này.");
    const cloud = data.files.find((f) => f.path === path)?.text;
    // The choice is tied to the exact text on screen, not to a later refresh.
    return {
      path,
      local: local.hash ? local.text : undefined,
      cloud,
      localHash: local.hash,
      cloudHash: cloud === undefined ? null : digest(cloud),
    };
  }
  // The user picks a side for one file. The hashes they saw must still match.
  async pick(project, a) {
    await this.alone(this.id(project), () => this.choose(project, a));
    await this.pass(project);
  }
  async choose(project, a) {
    const k = this.id(project),
      c = this.cfg[k];
    const seen = this.live.get(k)?.conflicts?.find((f) => f.path === a.path);
    guard(
      c &&
        seen &&
        a.confirm === true &&
        ["local", "cloud"].includes(a.keep) &&
        seen.local === (a.local ?? null) &&
        seen.cloud === (a.cloud ?? null),
      "Tệp vừa thay đổi. Xem lại hai bản trước khi chọn.",
    );
    const changed = "Tệp vừa thay đổi. Xem lại hai bản trước khi chọn.";
    const data = await this.connector.rpc("download", { project });
    const cloud = data.files.find((f) => f.path === a.path);
    const local = this.read(c.folder, a.path);
    guard(!this.hub.runs.size, "Đợi lượt chạy trên máy này kết thúc.");
    guard(
      this.allowed(k, c) &&
        !local.error &&
        local.hash === seen.local &&
        (cloud ? digest(cloud.text) : null) === seen.cloud,
      changed,
    );
    if (a.keep === "cloud") {
      if (cloud) {
        this.write(project, c.folder, [{ path: a.path, text: cloud.text }], [local.hash], "Trước khi dùng bản VPS");
        c.files[a.path] = seen.cloud;
      } else this.forget(k, [a.path]); // Gone from the VPS. Keep the disk copy.
    } else {
      // Keep what is about to be replaced on the VPS on this machine too.
      if (cloud)
        this.backup(project, [{ path: a.path, text: cloud.text }], "Bản VPS trước khi thay");
      await this.connector.rpc("upload", {
        project,
        base: data.revision,
        confirm: true,
        files: local.hash
          ? checkFiles([{ path: a.path, text: local.text }])
          : [],
        remove: local.hash ? [] : [a.path],
      });
      if (this.cfg[k] !== c) return;
      if (local.hash) c.files[a.path] = local.hash;
      else delete c.files[a.path];
    }
    this.save();
    this.live.set(k, {
      ...this.live.get(k),
      conflicts: (this.live.get(k)?.conflicts || []).filter(
        (f) => f.path !== a.path,
      ),
    });
  }
  async act(project, a, view) {
    const k = this.id(project);
    switch (a.action) {
      case "mirrorOn":
        this.enable(project, a, view);
        await this.pass(project, { bulk: true });
        return { ok: true };
      case "mirrorOff":
        this.off(k);
        this.hub.ping();
        return { ok: true };
      case "mirrorNow":
        guard(this.cfg[k], "Chưa bật đồng bộ cho dự án này.");
        guard(!this.hub.runs.size, "Đợi lượt chạy trên máy này kết thúc.");
        await this.pass(project, { bulk: a.confirm === true });
        return { ok: true };
      case "mirrorView":
        return this.view(project, a.path);
      case "mirrorPick":
        await this.pick(project, a);
        return { ok: true };
      case "mirrorHistory":
        return this.history(project);
      case "mirrorRestore":
        return this.restore(project, a);
    }
    throw Error("Thao tác đồng bộ không hợp lệ.");
  }
}
