// Two-way file sync between the folder on this machine and the VPS copy.
// It writes only when exactly one side changed since both were last equal.
// Anything else waits for the user. Only inside the sync folder does a deletion
// travel, when the other side is unchanged and after a copy is kept here.
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { open, seal } from "./log.mjs";
import { replaceFile } from "./member.mjs";
import { unreachable } from "./network.mjs";
import {
  cap,
  digest,
  guard,
  location,
  pathIssue,
  scan,
  summary,
  textIssue,
} from "../server/files.mjs";

const settle = 2000;
const bulk = 25;
const most = 600;
const keepBackups = 200;
const keepFor = 30 * 86400000;
const offline =
  "Mất kết nối VPS. Thay đổi vẫn an toàn trên máy này, Hub sẽ tự thử lại.";
// The line is fine, but this minute has had its share of requests.
const crowded = "Có quá nhiều thay đổi cùng lúc. Hub gửi tiếp sau một phút.";
const noFolder = "Không thấy thư mục của dự án trên máy này.";
const localRun = "Đợi lượt chạy trên máy này kết thúc.";
const stale = "Tệp vừa thay đổi. Xem lại hai bản trước khi chọn.";
// Why a file on this disk could not be replaced, and what helps.
const readOnly = "Đang để chế độ chỉ đọc";
const inUse = "Đang mở trong chương trình khác";
const full = "Ổ đĩa đã đầy";
const sameName = "Trùng tên với một tệp hoặc thư mục khác";
const advice = {
  [sameName]: "Đổi tên tệp hoặc thư mục đang trùng tên",
  [readOnly]: "Bỏ dấu Chỉ đọc (Read-only) của tệp",
  [inUse]: "Đóng tệp nếu đang mở",
  [full]: "Dọn bớt ổ đĩa",
};

// Windows takes a.js and A.js for one file, and the VPS keeps only one of them.
const low = (path) => path.toLowerCase();
const folders = (path) => [...path.matchAll(/\//g)].map((m) => path.slice(0, m.index));
// The name of a new file on the VPS: in the folder that is there, as it is spelled there.
const naming = (files) => {
  const there = new Map(files.flatMap((f) => folders(f.path)).map((dir) => [low(dir), dir]));
  return (path) => {
    const dir = folders(path).findLast((x) => there.has(low(x)));
    return dir ? there.get(low(dir)) + path.slice(dir.length) : path;
  };
};
const tag = (f) => f.side + (f.gone ? "-" : "");
// The VPS changed between two questions. Comparing again settles it.
const race = () =>
  Object.assign(Error("Tệp trên VPS vừa đổi. Hub sẽ tự thử lại."), { again: true });
// The session, the folder or a run changed meanwhile. Say nothing, touch nothing.
const halt = () => Object.assign(Error(), { quiet: true });
// An older VPS tells only in words that a run holds the project.
const working = (e) =>
  !unreachable(e) && (e.kind === "busy" || e.message === "Dự án đang chạy.");
const trouble = (e) =>
  working(e)
    ? { wait: true }
    : unreachable(e)
      ? { issue: e.crowded ? crowded : offline }
      : { issue: e.message, short: "Chưa gửi hoặc nhận được tệp." };
// A folder in the place of the file, or a file in the place of a folder above it.
// Then the file is gone. Behind a link nobody knows.
const displaced = (root, path) => {
  const at = (p) => lstatSync(join(root, p), { throwIfNoEntry: false });
  const way = ["", ...folders(path)].find((p) => !at(p)?.isDirectory());
  return !!(way === undefined ? at(path)?.isDirectory() : at(way)?.isFile());
};
// Its folder was replaced by a file elsewhere. One with a file in it stays.
const tidy = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) if (e.isDirectory()) tidy(join(dir, e.name));
  rmdirSync(dir);
};
// Windows would let a program delete such a file. The owner set that mark.
const fixed = (file) => {
  try {
    return !(lstatSync(file).mode & 0o200);
  } catch {
    return false;
  }
};

// The small files with what this Hub knows. A damaged one is set aside under a new
// name, and the Hub starts without it. Root then asks the owner. Until there is a
// new file, for example while the disk is full, every start knows of the damage.
export function readState(hub, name) {
  const file = join(hub.dir, name),
    aside = name + ".damaged-";
  if (existsSync(file)) {
    try {
      const v = JSON.parse(readFileSync(file, "utf8"));
      if (v?.constructor === Object) return v;
    } catch (e) {
      // Another program holds it. The file itself may be fine.
      if (e.code) throw e;
    }
    renameSync(file, join(hub.dir, aside + Date.now()));
  } else if (!readdirSync(hub.dir).some((n) => n.startsWith(aside))) return {};
  (hub.damaged ??= []).push(name);
  return {};
}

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
    this.moving = new Set();
    this.saved = new Map();
    // Files the owner saved while a round was under way, which has not seen them.
    this.late = new Map();
    this.labels = new Map();
    this.cfg = readState(this.hub, "mirror.json");
    // What both sides agreed on in folders whose sync is off now.
    this.past = readState(this.hub, "mirror-off.json");
    // Without the first file nobody knows what was agreed on later.
    if (this.hub.damaged?.includes("mirror.json")) this.past = {};
    if (this.hub.damaged)
      try {
        this.save("mirror-off.json", this.past);
      } catch {} // A full disk keeps no Hub from opening.
  }
  save(name = "mirror.json", data = this.cfg) {
    try {
      replaceFile(this.hub.dir, name, JSON.stringify(data));
    } catch {
      throw Error("Hub không ghi được dữ liệu trên máy này. Kiểm tra dung lượng ổ đĩa.");
    }
  }
  enabled(project) {
    return !!this.cfg[this.id(project)];
  }
  paths(project, present = false) {
    const files=this.cfg[this.id(project)]?.files || {};
    return new Set(Object.keys(files).filter(p=>!present || !!files[p]));
  }
  // A run on this machine works in the folder of its project. The others go on.
  paused(project) {
    const folder = low(this.connector.binding(project));
    if(folder && low(this.connector.desk?.direct?.folder || "")===folder)return true;
    return [...this.hub.runs.values()].some((r) => r.folder && low(r.folder) === folder);
  }
  // Paths and counts for the screen. File contents never leave through here.
  describe(project) {
    const k = this.id(project),
      c = this.cfg[k];
    if (!c) return null;
    // Only the folder is looked after. Its files stay on this machine.
    if (this.hub.memoryOnly)
      return {
        state: existsSync(c.folder) ? "ok" : "missing", local: true, count: 0, fresh: true, auto: !!c.auto, skipped: 0, skippedList: [],
        last: c.last || 0, issue: "", held: 0, heldList: [], conflicts: [], blocked: [], unsent: 0, sent: 0, received: 0,
      };
    const live = this.live.get(k) || {},
      { conflicts = [], blocked = [], left = [], issue = "" } = live,
      { held = [] } = c;
    const count = (side) => {
      const list = held.filter((f) => f.side === side),
        gone = list.filter((f) => f.gone).length;
      return { change: list.length - gone, gone };
    };
    return {
      state: live.lost
        ? "missing"
        : conflicts.length
          ? "choose"
          : held.length
            ? "held"
            : issue
              ? "error"
              : live.wait || this.paused(project)
                ? "wait"
                : this.moving.has(k) || !this.live.has(k) || !c.last || live.later // A file is too young to be read.
                  ? "busy"
                  : "ok",
      count: Object.keys(c.files).length,
      fresh: c.fresh,
      auto: !!c.auto,
      skipped: live.skipped || 0,
      skippedList: [...blocked, ...left].slice(0, 100),
      last: c.last || 0,
      issue,
      held: held.length,
      heldList: held
        .slice(0, 200)
        .map(({ path, side, gone }) => (gone ? { path, side, gone } : { path, side })),
      // The list above can be cut. These two are about all held files.
      ...(held.length && {
        heldCount: { here: count("here"), vps: count("vps") },
        heldId: digest(held.map((f) => tag(f) + "/" + f.path).sort().join("\n")).slice(0, 16),
      }),
      conflicts,
      blocked: blocked.map((f) => f.path),
      unsent: live.unsent || 0,
      sent: c.sent || 0,
      received: c.received || 0,
    };
  }
  // Counts and one sentence for the owner's other devices. Never a file name.
  report() {
    if (this.hub.memoryOnly) return [];
    const lost = this.connector.root?.issue;
    return Object.entries(this.cfg)
      .map(([project, c]) => {
        const m = this.describe(c.project),
          issue = (c.auto && lost) || this.live.get(project)?.short;
        return {
          project,
          files: m.count,
          waiting: m.conflicts.length + m.held,
          at: m.last,
          state: m.state,
          ...(issue && { issue }),
        };
      })
      .sort((a, b) => !!b.issue - !!a.issue || !!b.waiting - !!a.waiting)
      .slice(0, 50);
  }
  // What the last pass found out. Everything it does not mention is over.
  note(k, state, before = this.look(k)) {
    this.live.set(k, {
      ...this.live.get(k),
      clean: "",
      lost: false,
      wait: false,
      later: false,
      issue: "",
      short: "",
      ...state,
    });
    if (this.look(k) !== before) this.hub.ping();
  }
  look(k) {
    return JSON.stringify({ ...this.describe(this.cfg[k].project), last: 0 });
  }
  off(...keys) {
    const on = keys.filter((k) => this.cfg[k]);
    if (!on.length) return;
    for (const k of on) {
      const { folder, files, told } = this.cfg[k],
        at = low(folder);
      // Known versions stay, so turning it on again in this folder asks nothing.
      delete this.past[at];
      this.past[at] = { id: k, files, told };
      delete this.cfg[k];
      this.live.delete(k);
    }
    for (const old of Object.keys(this.past).slice(0, -300)) delete this.past[old];
    this.save("mirror-off.json", this.past);
    this.save();
  }
  // A file that left the disk while sync was off comes back from the VPS.
  // Nobody said that it should be deleted everywhere.
  known(k, folder) {
    const old = this.past[low(folder)];
    return Object.fromEntries(
      Object.entries(old?.id === k ? old.files : {}).filter(([path]) =>
        statSync(join(folder, path), { throwIfNoEntry: false })?.isFile(),
      ),
    );
  }
  // Everything in this folder follows the VPS from now on.
  adopt(project, folder) {
    const k = this.id(project);
    this.off(k);
    const { id, told } = this.past[low(folder)] || {};
    this.cfg[k] = { project, folder, files: this.known(k, folder), fresh: true, skip: [], auto: true };
    if (id === k) this.cfg[k].told = told;
    this.save();
  }
  // Both sides are equal now, or the file is gone. One spelling per file, that of the VPS.
  // A deleted file has it again when it is made again: a Hub from before that was off
  // meanwhile still knows it by that name.
  agree(c, path, hash) {
    const id = low(path);
    for (const p of Object.keys(c.files)) {
      if (low(p) !== id) continue;
      if (!hash) c.names = Object.fromEntries([...Object.entries(c.names || {}), [id, p]].slice(-most));
      delete c.files[p];
    }
    if (hash) c.files[path] = hash;
    this.saved.delete(c.project + "\n" + low(path));
  }
  forget(k, paths) {
    const c = this.cfg[k];
    if (!c) return;
    for (const path of paths) this.agree(c, path, null);
    if (c.fresh) c.skip = [...new Set([...c.skip, ...paths])];
    this.save();
  }
  allowed(k, c) {
    return (
      this.cfg[k] === c &&
      !this.hub.suspended &&
      this.hub.canReceive?.() !== false &&
      !this.paused(c.project) &&
      this.connector.binding(c.project) === c.folder
    );
  }
  read(root, path) {
    const why = pathIssue(path);
    if (why) return { error: why };
    try {
      const file = location(root, path);
      const { mtimeMs: at, size } = lstatSync(file);
      if (size > cap) return { error: "Lớn hơn 400 KB", changed: true };
      const bytes = readFileSync(file);
      return { hash: digest(bytes), text: bytes.toString("utf8"), at };
    } catch (e) {
      if (e.code === "ENOENT") return { hash: null };
      if (!e.code && displaced(root, path)) return { hash: null, sure: true };
      return {
        error: e.code
          ? "Không đọc được, có thể đang bị chương trình khác giữ"
          : "Là liên kết tới nơi khác",
      };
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
    // On the disk before the original goes, also when the power fails.
    writeFileSync(
      join(dir, x.id + ".snapshot"),
      JSON.stringify({ ...x, auto: true }),
      { mode: 0o600, flag: "wx", flush: true },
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
      try {
        const v = this.label(file);
        if (v.project === project && v.paths.length)
          items.push({ id: v.id, at: v.at || at, reason: v.reason || "", paths: v.paths });
      } catch {}
    }
    return { items };
  }
  // A copy never changes, and opening all of them takes a while.
  label(file) {
    if (!this.labels.has(file)) {
      const { items, ...v } = this.load(file);
      this.labels.set(file, { ...v, paths: items.filter((f) => f.text !== null).map((f) => f.path) });
    }
    return this.labels.get(file);
  }
  // One copy for everything that is about to be lost. A locked file is tried
  // again and again, but its text is kept only once.
  keep(project, items, reason) {
    const at = (f) => project + "\n" + low(f.path);
    const fresh = items.filter((f) => this.saved.get(at(f)) !== digest(f.text));
    if (!fresh.length) return;
    try {
      // Named as on the VPS, so what comes back is the same file for every machine.
      this.backup(project, fresh.map((f) => ({ path: f.there ?? f.was ?? f.path, text: f.text })), reason);
    } catch {
      throw Error("Không lưu được bản dự phòng trên máy này. Kiểm tra dung lượng ổ đĩa.");
    }
    for (const f of fresh) this.saved.set(at(f), digest(f.text));
    this.prune();
  }
  // Replaces files on the disk, or deletes those with text null. `now` is what
  // the caller saw there. One file at a time, so a locked one does not hold
  // back the others. Returns why some did not work, "" for one that changed.
  swap(project, root, list, reason) {
    guard(low(this.connector.desk?.direct?.folder || "")!==low(root),localRun);
    const failed = new Map();
    for (const f of list) {
      const now = this.read(root, f.path);
      if (now.error || now.hash !== f.now.hash) failed.set(f, now.error || "");
      else if (now.hash === null) continue;
      // A copy of anything but plain text would not be exact.
      else if (digest(now.text) !== now.hash) failed.set(f, "Không phải văn bản UTF-8");
      else if (fixed(join(root, f.path))) failed.set(f, readOnly);
    }
    const ready = list.filter((f) => !failed.has(f));
    this.keep(
      project,
      ready.filter((f) => f.now.hash !== null).map((f) => ({ ...f, text: f.now.text })),
      reason,
    );
    for (const f of ready)
      try {
        // The others took their time, and somebody may have saved this one.
        if (f.text === null ? this.read(root, f.path).hash !== f.now.hash : !this.write(root, f)) {
          failed.set(f, "");
          continue;
        }
        if (f.text === null) unlinkSync(location(root, f.path));
        this.saved.delete(project + "\n" + low(f.path));
      } catch (e) {
        failed.set(f, !e.code ? sameName : e.code === "ENOSPC" ? full : inUse);
      }
    return failed;
  }
  // Written next to the file first, so a crash never leaves half of one.
  write(root, { path, text, now }) {
    if (now.sure) try { tidy(join(root, path)); } catch {}
    const file = location(root, path, true),
      next = join(dirname(file), "." + randomUUID() + ".tmp");
    try {
      writeFileSync(next, text, { flag: "wx" });
      const same = this.read(root, path).hash === now.hash;
      if (same) renameSync(next, file);
      return same;
    } finally {
      if (existsSync(next)) unlinkSync(next);
    }
  }
  // The same for one file the owner chose, where a failure is told at once.
  replace(project, root, path, text, now, reason) {
    const [why] = this.swap(project, root, [{ path, text, now }], reason).values();
    guard(
      why === undefined,
      why ? "Chưa ghi được " + path + ". " + why + "." : stale,
    );
  }
  restore(project, a) {
    const root = this.connector.binding(project);
    guard(
      root && a.confirm === true && /^[a-f0-9-]{36}$/.test(a.id || ""),
      "Gắn thư mục và xác nhận trước khi khôi phục.",
    );
    guard(!this.paused(project), localRun);
    const file = join(this.hub.dir, "backups", a.id + ".snapshot");
    guard(existsSync(file), "Bản sao không còn trên máy.");
    const v = this.load(file);
    const item = v.items.find((f) => f.path === a.path && f.text !== null);
    guard(v.project === project && item, "Bản sao không thuộc dự án này.");
    const now = this.read(root, a.path);
    guard(!now.error, "Không đọc được tệp hiện tại.");
    this.replace(project, root, a.path, item.text, now, "Trước khi khôi phục");
    return { path: a.path };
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
        a.paths.length <= most &&
        a.paths.every((p) => view.local.has(p) || view.cloud.has(p)),
      "So sánh lại, chọn tệp rồi xác nhận bật đồng bộ.",
    );
    // Changing the list keeps what is already known about shared files.
    const old = this.cfg[k]?.folder === folder ? this.cfg[k] : undefined,
      known = old?.files || this.known(k, folder);
    const files = Object.fromEntries(
      [...new Set(a.paths)].map((path) => {
        const text = view.local.get(path);
        return [
          path,
          text !== undefined && text === view.cloud.get(path)
            ? digest(text)
            : (known[path] ?? null),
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
      told: old?.told,
      last: old?.last,
      sent: old?.sent,
      received: old?.received,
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
    if (this.hub.memoryOnly) return;
    const list = Object.values(this.cfg),
      auto = list.filter((c) => c.auto && this.allowed(this.id(c.project), c));
    // One small question for all projects, then details only where needed.
    let heads = {};
    if (auto.length)
      try {
        ({ heads = {} } = await this.connector.rpc("heads", {
          projects: auto.map((c) => c.project).slice(0, 200),
        }));
      } catch (e) {
        // Asking again for every project would only take time.
        if (unreachable(e)) {
          for (const c of auto) {
            const k = this.id(c.project);
            if (this.cfg[k] === c)
              this.note(k, existsSync(c.folder) ? trouble(e) : { lost: true, issue: noFolder });
          }
          return;
        }
      }
    for (const c of list)
      await this.pass(c.project, { head: heads[c.project] }).catch(() => {});
  }
  // One job per project at a time. A plain pass joins the job already running.
  pass(project, options = {}) {
    const k = this.id(project);
    return !options.accept && !options.again && this.busy.has(k)
      ? this.busy.get(k)
      : this.alone(k, () => this.exchange(k, options));
  }
  alone(k, work) {
    const before = this.busy.get(k) || Promise.resolve();
    const job = before
      .catch(() => {})
      .then(work)
      .finally(() => {
        if (this.moving.delete(k)) this.hub.ping();
        if (this.busy.get(k) === job) this.busy.delete(k);
      });
    this.busy.set(k, job);
    return job;
  }
  // The button, and a message to the AIs. A round that began before may have missed
  // the last save, and a file saved just now is taken a moment later.
  async now(project, looks = 4) {
    if (!project) await this.ticking;
    const k = project && this.id(project);
    while (looks--) {
      await (project ? this.pass(project, { again: true }) : this.tick());
      const wait = Math.max(0, ...[...this.live].map(([id, x]) => (!k || id === k ? x.later || 0 : 0)));
      if (!wait || !looks) break;
      await delay(wait);
    }
    return this.outcome(project ? [this.cfg[k]].filter(Boolean) : Object.values(this.cfg));
  }
  // Done is only said when nothing is left to do.
  outcome(list) {
    const all = list.map((c) => ({
      name: c.project,
      later: this.live.get(this.id(c.project))?.later,
      ...this.describe(c.project),
    }));
    const files = all.reduce((n, m) => n + m.conflicts.length + m.held, 0),
      kept = all.reduce((n, m) => n + m.unsent, 0),
      bad = all.find((m) => ["missing", "error"].includes(m.state)),
      wait = all.find((m) => m.state === "wait"),
      late = all.some((m) => m.later || m.state === "busy");
    return {
      done: !files && !bad && !wait && !late && !kept,
      text: files
        ? files + " tệp cần bạn quyết định."
        : bad
          ? (bad.issue === offline ? "" : bad.name + ": ") + bad.issue
          : wait
            ? "AI đang làm việc trong " + wait.name + ". Hub đồng bộ tiếp khi xong."
            : late
              ? "Vẫn đang đồng bộ. Hub tự làm tiếp."
              : kept
                ? "Còn " + kept + " tệp chưa đồng bộ được. Lý do nằm trong danh sách tệp không được đồng bộ."
                : "Đã đồng bộ xong.",
    };
  }
  async texts(project) {
    const { files } = await this.connector.rpc("download", { project });
    return new Map(files.map((f) => [low(f.path), f.text]));
  }
  async exchange(k, { accept, head, turn = 1 } = {}) {
    if (this.hub.memoryOnly) return;
    const c = this.cfg[k];
    if (!c) return;
    if (this.connector.binding(c.project) !== c.folder) return this.off(k);
    if (!this.allowed(k, c)) return;
    this.late.delete(k);
    const before = this.look(k),
      { root } = this.connector;
    // Another drive can answer to the same letter. Without the mark of the Hub
    // nothing in there is ours to send, replace or delete.
    if (c.auto && root && !root.ours) {
      const issue = root.issue || "Không thấy thư mục đồng bộ.";
      return this.note(k, { issue });
    }
    if (!existsSync(c.folder))
      return this.note(k, { lost: true, issue: noFolder, short: noFolder });
    let found = { files: [], skipped: 0, withheld: [] },
      seen = "";
    if (c.fresh) {
      try {
        found = scan(c.folder);
      } catch {
        const issue = "Không đọc được thư mục. Kiểm tra ổ đĩa và quyền.";
        return this.note(k, { issue, short: issue });
      }
      seen = digest(JSON.stringify([summary(found.files), found.withheld]));
      const { clean, issue } = this.live.get(k) || {};
      if (c.auto && head && clean === head + seen) {
        if (!issue) c.last = Date.now();
        return;
      }
    }
    let info;
    try {
      info = await this.connector.rpc("info", { project: c.project });
    } catch (e) {
      if (this.cfg[k] === c) this.note(k, trouble(e), before);
      return;
    }
    if (!this.allowed(k, c)) return;
    const p = this.plan(k, c, found, info);
    const own = (c.auto ? c.skip : [])
      .filter((path) => existsSync(join(c.folder, path)))
      .map((path) => ({ path, why: "Đã chọn không đồng bộ" }));
    const work = [...p.pull, ...p.push, ...p.gone, ...p.drop];
    const held = this.hold(c, p, accept);
    this.fit(p, info);
    const moves = [p.pull, p.push, p.gone, p.drop].some((x) => x.length);
    if (moves) {
      this.moving.add(k);
      this.hub.ping();
    }
    let stop = {};
    try {
      await this.receive(k, c, p);
      await this.send(k, c, p, info.revision);
      const newer = p.old.map((f) => ({ path: f.path + " (bản mới hơn)", why: f.why }));
      // The list ends at 100, and pictures come last.
      await this.tell(c, p, [...newer, ...p.blocked, ...own, ...found.withheld], info);
    } catch (e) {
      if (e.quiet) return;
      if (e.again && turn < 3) return this.exchange(k, { accept, turn: turn + 1 });
      stop = trouble(e);
    }
    if (this.cfg[k] !== c) return;
    // What cannot move is told below. Asking about it again would not help.
    const over = new Set([...p.done, ...p.blocked.map((f) => low(f.path))]);
    const open = [...p.missing, ...p.young, ...work.map((f) => f.id)].filter((id) => !over.has(id));
    this.clear(c, new Set([...open, ...(this.late.get(k) || [])]));
    const [bad] = p.failed,
      [old] = p.old,
      names = ([f, ...rest]) => f.path + (rest.length ? " và " + rest.length + " tệp khác" : "") + ". ";
    if (bad)
      stop = {
        ...stop,
        issue: "Chưa cập nhật được " + names(p.failed) + advice[bad.why] + ", Hub sẽ tự thử lại.",
        short: "Có tệp chưa cập nhật được trên máy này.",
      };
    else if (p.full && !stop.issue) {
      const issue = "Dự án đã quá 3 MB nên còn thay đổi chưa gửi được. Bớt tệp hoặc tách dự án.";
      stop = { ...stop, issue, short: issue };
    }
    const blocked = [...p.failed, ...p.blocked],
      named = new Set([...blocked, ...Object.keys(c.files).map((path) => ({ path }))].map((f) => low(f.path)));
    const left = [...own, ...found.withheld.filter((f) => !named.has(low(f.path)))];
    // Until one side changes, another look would find the same.
    const idle =
      !moves && !held.length && !stop.issue && !stop.wait && !p.settled && !p.later && !p.untold && !found.clipped;
    if (old && !stop.issue)
      stop = {
        ...stop,
        issue: "Chưa gửi được bản mới của " + names(p.old) + old.why + ". VPS còn giữ bản cũ.",
        short: "Có tệp đã đổi nhưng chưa gửi được lên VPS.",
      };
    else if (found.cut && !stop.issue) {
      const issue =
        "Thư mục có quá nhiều tệp nên Hub chưa xem hết. Chuyển bớt tệp không cần đồng bộ, như ảnh, ra ngoài thư mục này.";
      stop = { ...stop, issue, short: issue };
    }
    // No room is a reason the owner can do something about. A picture or a key stays here on purpose.
    const unsent = blocked.length + left.filter((f) => f.why.startsWith("Dự án đã đủ")).length;
    if (unsent && !stop.issue) stop = { ...stop, short: "Còn " + unsent + " tệp chưa đồng bộ được." };
    if (!stop.issue && !stop.wait && !held.length) c.last = Date.now();
    this.note(
      k,
      {
        clean: idle ? info.revision + seen : "",
        missing: p.missing.filter((id) => !p.done.has(id)),
        later: p.later,
        conflicts: p.conflicts,
        blocked,
        left: left.slice(0, 100),
        unsent,
        skipped: Math.max(left.length, found.skipped - blocked.length),
        ...stop,
      },
      before,
    );
  }
  // What has to move, file by file. Nothing is written here.
  plan(k, c, { files, times }, info) {
    const remote = new Map(info.files.map((f) => [low(f.path), f])),
      disk = new Map(files.map((f) => [low(f.path), f])),
      known = new Map(Object.keys(c.files).map((path) => [low(path), path])),
      named = naming([...Object.values(c.names || {}).map((path) => ({ path })), ...info.files]),
      { missing = [], refused = {} } = this.live.get(k) || {};
    // Missing before this look, or already part of a question to the owner.
    const absent = new Set([...missing, ...(c.held || []).filter((f) => f.gone).map((f) => low(f.path))]);
    const p = {
      pull: [],
      push: [],
      gone: [], // Deleted here, unchanged on the VPS.
      drop: [], // Removed from the VPS, unchanged here.
      conflicts: [],
      blocked: [],
      old: [], // Changed here, but the new text cannot go to the VPS.
      failed: [],
      missing: [],
      done: new Set(),
      settled: false,
      young: [],
      later: 0, // Something is not certain yet. How long to wait for the next look.
    };
    const ids = new Set(known.keys());
    if (c.fresh) {
      const skip = new Set(c.skip.map(low));
      for (const id of [...remote.keys(), ...disk.keys()]) if (!skip.has(id)) ids.add(id);
    }
    for (const id of ids) {
      const there = remote.get(id)?.path,
        cloud = remote.get(id)?.hash ?? null,
        was = known.get(id),
        file = disk.get(id),
        path = file?.path ?? was ?? there,
        // The round has just read this file. Whatever is replaced later is read again before.
        now = file ? { hash: digest(file.text), text: file.text, at: times.get(path) } : this.read(c.folder, path),
        // The Hub stopped while it deleted this one. The owner did not.
        base = (now.hash === null && c.drop?.includes(id) ? null : c.files[was]) ?? null,
        f = { id, path, there, was, base, cloud, now };
      if (now.error) {
        this.stay(p, f, now.error, !!now.changed);
        continue;
      }
      const local = now.hash,
        step = decide(local, base, cloud);
      // The VPS and each machine keep their own upper and lower case. A Hub from
      // before takes another spelling for a deleted file and deletes it everywhere.
      const up = (more) =>
        p.push.push({ ...f, name: there ?? was ?? c.names?.[id] ?? named(path), bytes: Buffer.byteLength(now.text), ...more });
      if (step === "same") {
        if (was !== there || base !== cloud) {
          this.agree(c, there, cloud);
          p.settled = true;
        }
      } else if (step === "forget") {
        this.agree(c, path, null);
        p.settled = true;
      }
      // The owner refused this change, so the text of the other side goes back.
      else if (base && cloud === base && c.back?.[id] === "vps:" + (local ?? ""))
        p.pull.push({ ...f, asked: true });
      else if (base && local === base && c.back?.[id] === "here:" + (cloud ?? "")) up({ asked: true });
      else if (step === "pull") p.pull.push(f);
      else if (step === "push") {
        const why = textIssue(now.text) || (refused[id] === local + info.revision && "VPS không nhận tệp này"),
          age = Math.abs(Date.now() - now.at);
        if (why) this.stay(p, f, why, true);
        // An editor may still be writing. Take the file on the next pass. A time
        // in the future comes from another clock and says nothing.
        else if (age < settle) {
          p.later = Math.max(p.later, settle - age + 20);
          p.young.push(id);
        }
        else up();
      } else if (c.auto && step === "localGone" && cloud === base) {
        // Some editors replace a file by deleting it first. Look twice.
        p.missing.push(id);
        if (absent.has(id) || now.sure || c.go?.[id] === "vps-") p.gone.push(f);
        else p.later = settle;
      } else if (c.auto && step === "cloudGone" && local === base) p.drop.push(f);
      else p.conflicts.push({ path, kind: step, local, cloud });
    }
    if (p.settled) this.save();
    return p;
  }
  // Not for the VPS as it is now. When the VPS has it from before, its text there
  // is an older one, and the owner and the AIs have to know.
  stay(p, { path, base, cloud }, why, changed) {
    const old = changed && base && cloud;
    p.blocked.push({ path, why: old ? why + ". VPS còn giữ bản cũ" : why });
    if (old) p.old.push({ path, why });
  }
  // Many shared files changed at once, or a whole folder was emptied, which
  // looks the same as a lost one. That side waits until the owner has decided,
  // also when fewer files are left by then.
  hold(c, p, accept) {
    const held = [],
      asked = new Set((c.held || []).map((f) => f.side + low(f.path))),
      shared = Object.values(c.files).filter(Boolean).length;
    for (const [side, change, lost, kind] of accept ? [] : [
      ["here", "pull", "drop", "cloudGone"],
      ["vps", "push", "gone", "localGone"],
    ]) {
      const list = [
        ...p[change].filter((f) => f.base && !f.asked).map((f) => ({ ...f, side })),
        ...p[lost].map((f) => ({ ...f, side, gone: true })),
      ];
      const fresh = list.filter((f) => c.go?.[f.id] !== tag(f)),
        some = fresh.some((f) => f.gone),
        // Somebody may still be deleting. These are missing for the first time.
        early = some && side === "vps" ? p.missing.length - p.gone.length : 0,
        // A file that was deleted on one side and changed on the other is a conflict.
        gone = p[lost].length + early + p.conflicts.filter((f) => f.kind === kind).length,
        emptied = some && gone > 1 && gone === shared;
      if (fresh.length + early <= bulk && !emptied && !fresh.some((f) => asked.has(side + f.id))) continue;
      for (const { path, gone, cloud, now } of list)
        held.push({ path, side, gone, hash: (side === "here" ? cloud : now.hash) ?? "" });
      p[change] = p[change].filter((f) => f.asked);
      p[lost] = [];
    }
    held.sort((a, b) => !!b.gone - !!a.gone);
    // Kept with the files, so a restart does not answer the question.
    if (JSON.stringify(held) !== JSON.stringify(c.held || [])) {
      c.held = held;
      this.save();
    }
    return held;
  }
  // The VPS takes 600 files and 3 MB of a project. Files it has already go
  // first, then the smallest.
  fit(p, info) {
    const size = new Map(info.files.map((f) => [low(f.path), f.bytes]));
    for (const f of p.gone) size.delete(f.id);
    let total = [...size.values()].reduce((n, x) => n + x, 0);
    p.push = p.push
      .sort((a, b) => !!b.base - !!a.base || a.bytes - b.bytes)
      .filter((f) => {
        const next = total - (size.get(f.id) || 0) + f.bytes,
          many = !size.has(f.id) && size.size >= most;
        if (many || next > cap) {
          this.stay(p, f, "Dự án đã đủ " + (many ? "600 tệp" : "3 MB"), true);
          p.full ||= !!f.base;
          return false;
        }
        size.set(f.id, f.bytes);
        total = next;
        return true;
      });
  }
  // From the VPS to this disk. What is replaced or deleted is kept here first.
  async receive(k, c, p) {
    if (p.pull.length) {
      const texts = await this.texts(c.project);
      for (const f of p.pull) {
        f.text = texts.get(f.id);
        if (f.text === undefined || digest(f.text) !== f.cloud) throw race();
      }
      if (!this.allowed(k, c)) throw halt();
    }
    for (const f of p.drop) f.text = null;
    c.drop = p.drop.map((f) => f.id);
    if (p.drop.length) this.save();
    // Deleted first. A new file can take the place of a folder, or the other way round.
    for (const [list, reason] of [
      [p.drop, "Trước khi xóa theo máy khác"],
      [p.pull, "Trước khi nhận bản mới từ VPS"],
    ]) {
      const failed = this.swap(c.project, c.folder, list, reason);
      for (const f of list) {
        const why = failed.get(f);
        if (why === undefined) {
          this.agree(c, f.there ?? f.path, f.cloud);
          c.received = (c.received || 0) + 1;
          p.done.add(f.id);
        }
        // Edited in this very moment. The next pass decides.
        else if (!why) p.later = settle;
        else p[advice[why] ? "failed" : "blocked"].push({ path: f.path, why });
      }
    }
    delete c.drop;
    if (p.done.size) this.save();
  }
  // From this disk to the VPS. What the VPS loses is kept here first.
  async send(k, c, p, base) {
    const over = p.push.filter((f) => f.asked && f.cloud);
    if (p.gone.length || over.length) {
      const texts = await this.texts(c.project);
      for (const f of [...p.gone, ...over]) {
        f.text = texts.get(f.id);
        if (f.text === undefined || digest(f.text) !== f.cloud) throw race();
      }
      if (!existsSync(c.folder) || p.gone.some((f) => this.read(c.folder, f.path).hash !== null))
        throw race();
      this.keep(c.project, p.gone, "Đã xóa trên máy này");
      this.keep(c.project, over, "Bản VPS trước khi thay");
    }
    const list = [...p.gone.map((f) => ({ ...f, gone: true })), ...p.push];
    if (!list.length) return;
    if (!this.allowed(k, c)) throw halt();
    await this.upload(k, c, p, base, list);
  }
  // A VPS with other rules may refuse one file. Halving the list finds it, and
  // the others still arrive.
  async upload(k, c, p, base, list) {
    try {
      const { revision } = await this.connector.rpc("upload", {
        project: c.project,
        base,
        confirm: true,
        files: list.filter((f) => !f.gone).map((f) => ({ path: f.name, text: f.now.text })),
        remove: list.filter((f) => f.gone).map((f) => f.there),
      });
      for (const f of list) {
        this.agree(c, f.name ?? f.path, f.now.hash);
        p.done.add(f.id);
      }
      c.sent = (c.sent || 0) + list.length;
      if (this.cfg[k] === c) this.save();
      return revision;
    } catch (e) {
      if (unreachable(e) || working(e)) throw e;
      const { revision } = await this.connector.rpc("info", { project: c.project });
      if (revision !== base) throw race();
      if (list.length > 1) {
        const half = list.length >> 1;
        const next = await this.upload(k, c, p, base, list.slice(0, half));
        return this.upload(k, c, p, next, list.slice(half));
      }
      const [f] = list,
        live = this.live.get(k) || {};
      this.stay(p, f, "VPS không nhận tệp này", !f.gone);
      this.live.set(k, { ...live, refused: { ...live.refused, [f.id]: f.now.hash + base } });
      return base;
    }
  }
  // The AIs on the VPS should know by name what they cannot see. Names that
  // another machine told stay in the list. An older VPS has none.
  async tell(c, p, list, info) {
    if (!info.withheld) return;
    const at = (f) => low(f.path),
      there = new Set(info.files.map(at)),
      last = c.told || [],
      heard = new Set(info.withheld.map(at)),
      mine = [...new Map(list.map((f) => [at(f), { path: f.path, why: f.why }])).values()]
        .filter((f) => !there.has(at(f)))
        .slice(0, 100);
    if (JSON.stringify(mine) === JSON.stringify(last) && mine.every((f) => heard.has(at(f)))) return;
    const over = new Set([...there, ...[...last, ...mine].map(at)]);
    try {
      // The website passes on nothing that is not a complete upload.
      await this.connector.rpc("upload", {
        project: c.project,
        confirm: true,
        files: [],
        remove: [],
        withheld: [...mine, ...info.withheld.filter((f) => !over.has(at(f)))],
      });
    } catch {
      // Every file is in place already. The names follow with the next pass.
      p.untold = true;
      return;
    }
    c.told = mine;
    this.save();
  }
  // The owner decided about a large change. The answer stays until it is carried
  // out, also when the VPS is busy or this machine restarts in between.
  async answer(project, a) {
    const c = this.cfg[this.id(project)],
      held = c?.held || [];
    guard(
      held.length && a.confirm === true && ["apply", "back"].includes(a.choice),
      "Các thay đổi này không còn chờ nữa. Xem lại danh sách.",
    );
    // A page from before does not say which list it shows.
    guard([undefined, this.describe(project).heldId].includes(a.seen), "Danh sách vừa thay đổi. Xem lại rồi chọn.");
    guard(!this.paused(project), localRun);
    for (const f of held) {
      const id = low(f.path);
      delete c.go?.[id];
      delete c.back?.[id];
      // Refused is this version of the file. A later one is a new change.
      if (a.choice === "apply") (c.go ??= {})[id] = tag(f);
      else (c.back ??= {})[id] = f.side + ":" + f.hash;
    }
    c.held = [];
    this.save();
    const result = await this.now(project);
    guard(!c.go && !c.back, result.text);
    return result;
  }
  // The owner pressed Save or Undo for these files a moment ago. However many
  // they are, nobody has to answer for them again before they leave this PC.
  approved(project, list) {
    const k = this.id(project), c = this.cfg[k];
    if (!c || !list.length) return;
    const late = new Set(this.late.get(k));
    for (const f of list) {
      late.add(low(f.path));
      delete c.back?.[low(f.path)];
      (c.go ??= {})[low(f.path)] = tag({ side: "vps", gone: f.text === null });
    }
    this.late.set(k, late);
    this.save();
  }
  // An answer is over when its files are equal again or have changed since.
  clear(c, open) {
    for (const key of ["go", "back"]) {
      if (!c[key]) continue;
      const rest = Object.entries(c[key]).filter(([id]) => open.has(id));
      if (rest.length) c[key] = Object.fromEntries(rest);
      else delete c[key];
      this.save();
    }
  }
  // For a press of a button: say in plain words why the VPS did not answer.
  async vps(op, args) {
    try {
      return await this.connector.rpc(op, args);
    } catch (e) {
      throw working(e)
        ? Error("AI đang làm việc trong dự án này. Thử lại khi xong.")
        : unreachable(e) && !e.crowded
          ? Error("Mất kết nối VPS. Thử lại khi có mạng.")
          : e;
    }
  }
  async view(project, path) {
    const c = this.cfg[this.id(project)];
    guard(c && typeof path === "string", "Chưa bật đồng bộ cho dự án này.");
    const data = await this.vps("download", { project });
    const local = this.read(c.folder, path);
    guard(!local.error, "Không đọc được tệp trên máy này.");
    const cloud = data.files.find((f) => low(f.path) === low(path))?.text;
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
    const k = this.id(project);
    await this.alone(k, () => this.choose(project, a));
    // The rest of a long list is still being chosen. One look afterwards is enough.
    if (!this.live.get(k)?.conflicts?.length) await this.pass(project);
  }
  async choose(project, a) {
    const k = this.id(project),
      c = this.cfg[k],
      id = low(String(a.path));
    const seen = this.live.get(k)?.conflicts?.find((f) => low(f.path) === id);
    guard(
      c &&
        seen &&
        a.confirm === true &&
        ["local", "cloud"].includes(a.keep) &&
        seen.local === (a.local ?? null) &&
        seen.cloud === (a.cloud ?? null),
      stale,
    );
    const data = await this.vps("download", { project });
    const cloud = data.files.find((f) => low(f.path) === id);
    const now = this.read(c.folder, seen.path);
    guard(!this.paused(project), localRun);
    guard(
      this.allowed(k, c) &&
        !now.error &&
        now.hash === seen.local &&
        (cloud ? digest(cloud.text) : null) === seen.cloud,
      stale,
    );
    if (a.keep === "cloud") {
      if (cloud) {
        this.replace(project, c.folder, now.hash ? seen.path : cloud.path, cloud.text, now, "Trước khi dùng bản VPS");
        this.agree(c, cloud.path, seen.cloud);
      } else this.forget(k, [seen.path]); // Gone from the VPS. Keep the disk copy.
    } else {
      const why = now.hash && textIssue(now.text),
        was = Object.keys(c.files).find((path) => low(path) === id),
        name = cloud?.path ?? was ?? naming(data.files)(seen.path);
      guard(!why, "Chưa gửi được " + seen.path + ". " + why + ".");
      // Keep what is about to be replaced on the VPS on this machine too.
      if (cloud) this.keep(project, [cloud], "Bản VPS trước khi thay");
      await this.vps("upload", {
        project,
        base: data.revision,
        confirm: true,
        files: now.hash ? [{ path: name, text: now.text }] : [],
        remove: cloud && !now.hash ? [cloud.path] : [],
      });
      if (this.cfg[k] !== c) return;
      this.agree(c, name, now.hash);
    }
    this.save();
    const live = this.live.get(k);
    this.live.set(k, { ...live, conflicts: live.conflicts.filter((f) => f !== seen) });
  }
  async act(project, a, view) {
    const k = this.id(project);
    switch (a.action) {
      case "mirrorOn":
        this.enable(project, a, view);
        await this.pass(project, { accept: true });
        return { ok: true };
      case "mirrorOff":
        // Without its folder the project leaves this machine altogether.
        if (!this.connector.root?.leave(project)) this.off(k);
        this.hub.ping();
        return { ok: true };
      case "mirrorNow":
        guard(this.cfg[k], "Chưa bật đồng bộ cho dự án này.");
        // Older pages show a large change as a number and confirm it here.
        return a.confirm === true && this.cfg[k].held?.length
          ? this.answer(project, { choice: "apply", confirm: true })
          : this.now(project);
      case "mirrorHeld":
        return this.answer(project, a);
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
