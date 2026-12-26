// One sync folder per machine. Every project gets its own subfolder and is kept
// equal on all machines. A new subfolder with files in it becomes a project.
import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, parse, relative, resolve, sep } from "node:path";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { clean } from "./log.mjs";
import { guard, pathIssue, scan } from "../server/files.mjs";
import { memoryIn, plain, projectsOf } from "./place.mjs";

const marker = ".finora-sync";
const noise = /^(?:desktop\.ini|thumbs\.db|\..*)$/i;
const low = (p) => resolve(p).toLowerCase();
const within = (folder, root) => low(folder).startsWith(low(root) + sep);
const overlaps = (a, b) => low(a) === low(b) || within(a, b) || within(b, a);
const owner = (folder) => {
  try {
    return readFileSync(join(folder, marker), "utf8").trim();
  } catch {
    return "";
  }
};
// No file in it or below, so nothing can be sent by mistake.
export const bare = (folder) =>
  readdirSync(folder, { withFileTypes: true }).every(
    (e) => noise.test(e.name) || (e.isDirectory() && bare(join(folder, e.name))),
  );
// Why a folder does not become a project.
const empty = "Thư mục trống";
const unfit = (name) =>
  pathIssue(name + "/a.txt") ||
  (name.length > 80 || name === "+" || clean(name) !== name ? "Tên này không dùng được cho dự án" : "");
function hollow(folder) {
  try {
    return scan(realpathSync(folder)).files.length
      ? ""
      : bare(folder)
        ? empty
        : "Chưa có tệp mã hoặc văn bản";
  } catch {
    return "Không đọc được thư mục này";
  }
}
// Windows forbids some characters and names that a project title may have.
export function folderName(project) {
  const name = project
    .normalize("NFC")
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "-")
    .replace(/^[\s.]+|[\s.]+$/g, "");
  return !name || /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(name)
    ? "_" + name
    : name;
}
// In the folder of the Hub every name is one that all programs can read.
const plainName = (project) => plain(folderName(project)) || "Project";
// An empty folder, or one that was the sync folder before, so nothing else is
// sent. `last` is known by its path, also when its mark was tidied away.
export function checkRoot(typed, home, id, last = "") {
  const path = String(typed || "")
    .trim()
    .replace(/^"(.*)"$/, "$1")
    .trim();
  guard(
    path.length <= 400 && isAbsolute(path) && /^[a-z]:[\\/]/i.test(path),
    "Chọn một thư mục trên máy này.",
  );
  if (!existsSync(path)) {
    guard(
      existsSync(dirname(resolve(path))),
      "Thư mục cha chưa có trên máy. Bấm Chọn thư mục rồi tạo mới trong hộp chọn.",
    );
    try {
      mkdirSync(path);
    } catch {
      throw Error("Không tạo được thư mục này. Chọn một nơi khác trên máy.");
    }
  }
  const folder = realpathSync(path);
  guard(
    statSync(folder).isDirectory() &&
      folder !== dirname(folder) &&
      !overlaps(folder, home) &&
      !folder.toLowerCase().split(sep).includes(".ssh"),
    "Chọn một thư mục trống dành riêng cho các dự án.",
  );
  const known = owner(folder);
  guard(
    !known || !id || known === id,
    "Thư mục này đang dùng cho một tài khoản Finora khác. Chọn thư mục trống khác.",
  );
  if (known || (last && low(folder) === low(last))) return folder;
  let clear;
  try {
    clear = bare(folder);
  } catch {
    throw Error("Không đọc được thư mục này. Chọn một nơi khác trên máy.");
  }
  guard(clear, "Thư mục này đã có tệp. Chọn một thư mục trống, rồi chép tệp vào sau.");
  return folder;
}
export function suggestRoot(home) {
  const beside = projectsOf(home);
  if (beside && !existsSync(beside)) return resolve(beside);
  for (const name of ["Finora", "Finora Sync", "Finora Hub"]) {
    const path = join(homedir(), name);
    if (!existsSync(path)) return path;
    try {
      return checkRoot(path, home);
    } catch {}
  }
  return "";
}
// The folder this PC synced most recently, also after its session has ended.
export function lastRoot(home) {
  let folder = "",
    newest = 0;
  for (const name of existsSync(home) ? readdirSync(home) : [])
    try {
      const apart = join(memoryIn(join(home, name)), "connector.json"), file = existsSync(apart) ? apart : join(home, name, "connector.json"),
        at = statSync(file).mtimeMs,
        cfg = JSON.parse(readFileSync(file, "utf8")),
        last = cfg.root || cfg.lastRoot;
      if (at > newest && last && existsSync(dirname(last))) [folder, newest] = [last, at];
    } catch {}
  return folder;
}
// After a damaged file nobody knows for certain what is synced here.
const unsure =
  "Hub không đọc được cài đặt thư mục trên máy này. Chọn lại thư mục để tiếp tục. Tệp của bạn vẫn giữ nguyên.";
export class Root {
  constructor(connector, id) {
    this.connector = connector;
    this.hub = connector.hub;
    this.id = id;
    this.issue = "";
    // Why the folder chosen while pairing was not taken.
    this.refused = "";
    this.loose = 0;
    this.ignored = [];
    this.seen = new Set();
    if (this.hub.damaged) this.doubt();
    // The power went while the folder moved.
    else if (connector.cfg.gather)
      try {
        this.gathered();
      } catch (e) {
        console.warn("gather", e.code || e.message);
      }
  }
  // Nothing moves until the owner chooses the folder again, also after the next
  // start. The files that are left tell which folder it was.
  doubt() {
    const { cfg } = this.connector;
    const one = [...Object.values(this.mirror.cfg), ...Object.values(this.hub.bindings)].find(
      (b) => b.auto || (b.folder && owner(dirname(b.folder))),
    );
    if (one) cfg.root ??= dirname(one.folder);
    cfg.damaged = true;
    try {
      this.connector.save();
    } catch {} // A full disk keeps no Hub from opening.
  }
  get folder() {
    return this.connector.cfg.root || "";
  }
  get mirror() {
    return this.connector.mirror;
  }
  get ours() {
    return !this.connector.cfg.damaged && owner(this.folder) === this.hub.member;
  }
  inside(folder) {
    return !!folder && !!this.folder && within(folder, this.folder);
  }
  describe() {
    const { bindings } = this.hub,
      { lastRoot } = this.connector.cfg;
    // A hidden project that syncs here can need the owner as well.
    const names = new Set([
      ...this.hub.projects(),
      ...Object.values(bindings)
        .filter((b) => b.project && this.inside(b.folder))
        .map((b) => b.project),
    ]);
    return {
      folder: this.folder,
      suggestion: this.folder
        ? ""
        : lastRoot && existsSync(lastRoot)
          ? lastRoot
          : suggestRoot(this.hub.dir),
      issue: this.connector.cfg.damaged ? unsure : this.folder ? this.issue : this.refused,
      busy: !!this.working || this.mirror.moving.size > 0,
      loose: this.loose,
      ignored: this.ignored,
      projects: [...names].map((name) => {
        const folder = bindings[this.id(name)]?.folder || "";
        return {
          name,
          folder,
          inside: this.inside(folder),
          missing: !!folder && !existsSync(folder),
          mirror: this.mirror.describe(name),
        };
      }),
    };
  }
  // A run works in one of the folders and its binding must stay.
  idle() {
    guard(![...this.hub.runs.values()].some((r) => r.folder), "Đợi lượt chạy trên máy này kết thúc.");
  }
  set(typed) {
    this.idle();
    const last = this.folder || this.connector.cfg.lastRoot;
    const folder = checkRoot(typed, this.hub.dir, this.hub.member, last);
    this.refused = "";
    if (!this.connector.cfg.damaged && this.folder && low(folder) === low(this.folder)) {
      this.mark();
      // Lost project folders come back empty and are filled from the VPS.
      for (const b of Object.values(this.hub.bindings))
        if (this.inside(b.folder) && !existsSync(b.folder) && this.mirror.enabled(b.project))
          this.fill(b.project, b.folder);
      return this.provision();
    }
    guard(
      !Object.values(this.hub.bindings).some(
        (b) => b.folder && !this.inside(b.folder) && overlaps(b.folder, folder),
      ),
      "Thư mục này đang gắn với một dự án. Chọn thư mục trống khác.",
    );
    this.mark(folder);
    this.release();
    this.connector.cfg.root = folder;
    this.connector.cfg.rootSkip = {};
    this.connector.save();
    this.provision();
  }
  mark(folder = this.folder) {
    if (owner(folder) === this.hub.member) return;
    try {
      writeFileSync(join(folder, marker), this.hub.member + "\n");
    } catch {
      throw Error("Không ghi được vào thư mục này. Kiểm tra quyền ghi hoặc chọn thư mục khác.");
    }
  }
  fill(project, folder) {
    if (!existsSync(folder)) mkdirSync(folder);
    this.mirror.adopt(project, folder);
  }
  // The folder of the projects can lie with the rest of the Hub, once the owner
  // gave that a place. `to`: "" when it is there, or when it cannot go there.
  beside() {
    const at = projectsOf(this.hub.dir), { folder } = this;
    if (!at || !folder || !existsSync(folder)) return;
    const to = resolve(at), there = low(folder) === low(to), far = low(parse(folder).root) !== low(parse(to).root);
    return { folder, there, far, to: there || far ? "" : to };
  }
  // All of it moves at once and only gets another name, so nothing is copied.
  gather() {
    this.idle();
    const { folder: from, to, far } = this.beside() || {};
    guard(!far, "Thư mục dự án ở ổ đĩa khác nên Hub không gộp được.");
    guard(to && this.ready(), this.issue || "Chưa có thư mục dự án để gộp.");
    guard(!this.mirror.moving.size && !this.working, "Hub đang đồng bộ thư mục dự án. Đợi một lát rồi gộp.");
    if (existsSync(to)) {
      guard(lstatSync(to).isDirectory() && !readdirSync(to).length, "Trong thư mục Hub đã có “" + basename(to) + "” chứa tệp khác.");
      rmdirSync(to);
    }
    const names = {}, taken = new Set(readdirSync(from).map((n) => n.toLowerCase()));
    for (const b of Object.values(this.hub.bindings)) {
      const was = b.folder && low(dirname(b.folder)) === low(from) && basename(b.folder), want = was && plain(was);
      if (!want || want === was || !existsSync(b.folder)) continue;
      let name = want;
      for (let n = 2; taken.has(name.toLowerCase()); n++) name = want + " (" + n + ")";
      taken.add(name.toLowerCase());
      names[was] = name;
    }
    this.connector.cfg.gather = { from, to, names };
    this.connector.save();
    this.gathered();
  }
  // What `gather` began. It can be done again after it was cut off anywhere.
  gathered() {
    const { cfg } = this.connector, { from, to, names } = cfg.gather;
    if (existsSync(from) && !existsSync(to))
      try {
        renameSync(from, to);
      } catch {
        delete cfg.gather;
        this.connector.save();
        throw Error("Chưa gộp được vì có chương trình đang mở thư mục dự án. Đóng chương trình đó rồi thử lại. Chưa có gì thay đổi.");
      }
    // Its drive is away, or somebody made both. The folder that is known stays.
    if (existsSync(from) || !existsSync(to)) return;
    for (const [was, now] of Object.entries(names))
      if (existsSync(join(to, was)) && !existsSync(join(to, now)))
        try {
          renameSync(join(to, was), join(to, now));
        } catch {} // It keeps its name.
    const moved = (folder) => {
      if (!folder || !within(folder, from)) return folder;
      const [first, ...rest] = relative(resolve(from), resolve(folder)).split(sep), was = Object.keys(names).find((n) => n.toLowerCase() === first.toLowerCase());
      return join(to, was && existsSync(join(to, names[was])) ? names[was] : first, ...rest);
    };
    const told = [];
    for (const b of Object.values(this.hub.bindings)) {
      const now = moved(b.folder);
      if (now !== b.folder) told.push({ project: b.project, from: b.folder, to: now });
      b.folder = now;
    }
    this.hub.saveBindings();
    for (const c of Object.values(this.mirror.cfg)) c.folder = moved(c.folder);
    this.mirror.past = Object.fromEntries(Object.entries(this.mirror.past).map(([folder, v]) => [low(moved(folder)), v]));
    this.mirror.save();
    this.mirror.save("mirror-off.json", this.mirror.past);
    cfg.root = to;
    // For whoever keeps something by the folder of a project. See storage.mjs.
    cfg.moved = told;
    delete cfg.lastRoot;
    delete cfg.gather;
    this.connector.save();
  }
  // Files stay on the disk and on the VPS. Only the link between them ends.
  release() {
    const inside = Object.values(this.hub.bindings).filter((b) => this.inside(b.folder));
    this.mirror.off(...inside.map((b) => this.id(b.project)));
    for (const b of inside) this.unbind(b.project);
    if (this.folder) this.connector.cfg.lastRoot = this.folder;
    delete this.connector.cfg.root;
    delete this.connector.cfg.damaged;
    this.issue = "";
    this.refused = "";
    this.loose = 0;
    this.ignored = [];
    this.connector.save();
  }
  unbind(project) {
    this.connector.revoke(project);
    delete this.hub.bindings[this.id(project)];
    this.hub.saveBindings();
  }
  // These projects are no more. Their files stay, and a folder here does not make
  // a project of itself again. One that is made anew by the same name takes it.
  forget(rows) {
    const { hub, connector } = this;
    for (const project of new Set(rows.map((e) => e.project))) {
      const k = this.id(project), folder = hub.bindings[k]?.folder;
      if (hub.log.rows(k).some((e) => e.type === "project" && !rows.includes(e))) continue;
      if (this.folder) (connector.cfg.rootSkip ??= {})[k] = "gone";
      if (folder !== undefined) this.unbind(project);
    }
    connector.save();
  }
  // The folder of this project is gone from this machine and the owner does not
  // want it back. The project stays on the VPS and on the other machines.
  leave(project) {
    const k = this.id(project),
      folder = this.hub.bindings[k]?.folder;
    if (!this.inside(folder) || existsSync(folder)) return false;
    this.unbind(project);
    (this.connector.cfg.rootSkip ??= {})[k] = true;
    this.connector.save();
    return true;
  }
  ready() {
    this.issue = this.ours
      ? ""
      : this.connector.cfg.damaged
        ? unsure
        : existsSync(this.folder)
          ? "Thư mục dự án thiếu tệp đánh dấu của Hub. Chọn lại thư mục để tiếp tục."
          : "Không thấy thư mục dự án. Kiểm tra ổ đĩa, hoặc chọn lại thư mục.";
    return !this.issue;
  }
  provision() {
    if (!this.folder || this.hub.suspended || !this.ready()) return;
    const { bindings } = this.hub;
    const projects = this.hub.projects();
    const taken = new Set(
      Object.values(bindings)
        .filter((b) => b.folder)
        .map((b) => low(b.folder)),
    );
    for (const project of projects.slice(0, 200)) {
      const k = this.id(project);
      if (bindings[k]?.folder || this.connector.cfg.rootSkip?.[k] === true) continue;
      const base = this.beside()?.there ? plainName(project) : folderName(project);
      let folder = join(this.folder, base);
      // The name can belong to another project, to a link or to a file.
      const used = () =>
        taken.has(low(folder)) || (existsSync(folder) && !lstatSync(folder).isDirectory());
      for (let n = 2; used(); n++) folder = join(this.folder, base + " (" + n + ")");
      taken.add(low(folder));
      try {
        if (!existsSync(folder)) mkdirSync(folder);
        this.join(project, realpathSync(folder));
        if (this.connector.cfg.rootSkip?.[k]) {
          delete this.connector.cfg.rootSkip[k];
          this.connector.save();
        }
      } catch {
        this.issue =
          "Không tạo được thư mục " + basename(folder) + ". Kiểm tra quyền ghi và dung lượng ổ đĩa.";
      }
    }
    this.discover(taken);
  }
  join(project, folder) {
    const { bindings } = this.hub,
      k = this.id(project);
    bindings[k] = { folder, capture: false, alias: "Chính", project };
    try {
      this.hub.saveBindings();
      this.mirror.adopt(project, folder);
    } catch (e) {
      // The next round tries again. Bound only by half it would stay off.
      delete bindings[k];
      throw e;
    }
  }
  // Folders the user made here. Wait for a second look and for the project list
  // from the VPS, so "New folder" or a known project never becomes a new one.
  discover(taken) {
    const next = new Set(),
      ignored = [],
      projects = [...this.hub.projects(), ...this.hub.hidden()];
    let loose = 0;
    for (const e of readdirSync(this.folder, { withFileTypes: true })) {
      const folder = join(this.folder, e.name);
      if (noise.test(e.name) || taken.has(low(folder))) continue;
      if (e.isFile()) loose++;
      if (!e.isDirectory() && !e.isSymbolicLink()) continue;
      // A project title can hold signs that its folder cannot.
      const typed = e.name.normalize("NFC").trim(),
        known = projects.find((p) => folderName(p).toLowerCase() === typed.toLowerCase()) ??
          (this.beside()?.there ? projects.find((p) => plainName(p).toLowerCase() === typed.toLowerCase()) : undefined),
        name = known ?? typed;
      const k = this.id(name);
      const why = e.isSymbolicLink()
        ? "Liên kết tới nơi khác"
        : this.hub.bindings[k]?.folder
          ? "Dự án này dùng một thư mục khác"
          : this.connector.cfg.rootSkip?.[k]
            ? this.hub.isHidden(name)
              ? "Dự án này đang ẩn. Hiện lại dự án trước rồi bật"
              : this.connector.cfg.rootSkip[k] === "gone"
                ? "Dự án đã xóa. Tạo lại dự án cùng tên để dùng thư mục này"
                : "Dự án này đang tắt trên máy này"
            : !known && (unfit(name) || hollow(folder));
      if (why) {
        if (why !== empty) ignored.push({ name: e.name, why });
        continue;
      }
      if (!this.hub.online) continue;
      next.add(e.name);
      if (!this.seen.has(e.name)) continue;
      if (!known) this.hub.log.add(k, { project: name, type: "project" }, { id: k });
      // A folder made for a hidden project brings it back. One that was synced
      // before is not new, so there the project stays hidden.
      else if (this.hub.isHidden(name) && !Object.keys(this.mirror.known(k, folder)).length)
        this.hub.log.add(k, { project: name, type: "project", hidden: false });
      this.join(name, realpathSync(folder));
    }
    this.seen = next;
    this.loose = loose;
    this.ignored = ignored;
  }
  async act(project, a) {
    const k = this.id(project),
      folder = this.hub.bindings[k]?.folder,
      { later } = this.hub;
    switch (a.action) {
      case "rootSet": {
        const asked = checkRoot(a.folder, this.hub.dir, this.hub.member, this.folder || this.connector.cfg.lastRoot);
        if (later.busy("root"))
          return { ...this.connector.describe(project), ...later.keep("root", "", { op: "hybrid", action: "rootSet", project, folder: a.folder }, "Hub dùng " + asked + " làm thư mục dự án ngay khi AI làm xong.") };
        later.drop("root");
        this.set(a.folder);
        break;
      }
      case "rootOff":
        guard(a.confirm === true, "Cần xác nhận trước khi dừng đồng bộ.");
        if (later.busy("root"))
          return { ...this.connector.describe(project), ...later.keep("root", "", { op: "hybrid", action: "rootOff", project, confirm: true }, "Hub thôi dùng thư mục dự án ngay khi AI làm xong.") };
        later.drop("root");
        this.release();
        break;
      case "rootOpen":
        guard(this.folder && existsSync(this.folder), "Không thấy thư mục dự án trên máy này.");
        // Always in quotes, because Explorer splits a bare path at a comma.
        spawn("explorer.exe", ['"' + this.folder + '"'], {
          detached: true,
          stdio: "ignore",
          windowsVerbatimArguments: true,
        })
          .on("error", () => {})
          .unref();
        return { ok: true };
      case "rootNow": {
        guard(this.folder, "Chọn thư mục dự án trước.");
        this.working = true;
        this.hub.ping();
        try {
          const result = await this.mirror.now();
          return { ok: true, ...(this.issue ? { done: false, text: this.issue } : result) };
        } finally {
          this.working = false;
          this.hub.ping();
        }
      }
      // Turn a project on again, or move it here from a folder of its own.
      case "rootJoin": {
        guard(this.folder, "Chọn thư mục dự án trước.");
        guard(this.ready(), this.issue);
        if (later.busy("folder", project))
          return { ...this.connector.describe(project), ...later.keep("folder", project, { op: "hybrid", action: "rootJoin", project }, "Hub chuyển " + project + " vào thư mục dự án ngay khi AI làm xong.") };
        later.drop("folder", project);
        if (this.inside(folder)) {
          this.fill(project, folder);
          break;
        }
        // Nothing in a folder that is gone could be lost by leaving it.
        if (this.mirror.enabled(project) && existsSync(folder)) {
          await this.mirror.pass(project);
          const m = this.mirror.describe(project);
          guard(
            !m.issue && !m.held && !m.conflicts.length && !m.blocked.length,
            "Thư mục cũ còn tệp chưa đồng bộ xong. Xử lý các tệp đó trước khi chuyển.",
          );
        }
        if (folder) this.unbind(project);
        if (this.connector.cfg.rootSkip) delete this.connector.cfg.rootSkip[k];
        this.connector.save();
        break;
      }
      default:
        throw Error("Thao tác đồng bộ không hợp lệ.");
    }
    // A round that is already under way does not know about this change.
    void Promise.resolve(this.mirror.ticking)
      .then(() => this.mirror.tick())
      .catch(() => {});
    this.hub.ping();
    return { ok: true, folder: this.folder && basename(this.folder) };
  }
}
