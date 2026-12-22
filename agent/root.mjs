// One sync folder per machine. Every project gets its own subfolder and is kept
// equal on all machines. A new subfolder with files in it becomes a project.
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve, sep } from "node:path";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { clean } from "./log.mjs";
import { guard, scan, validPath } from "../server/files.mjs";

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
// An empty folder, or one this account already used, so nothing else is sent.
export function checkRoot(typed, home, id) {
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
    mkdirSync(path);
  }
  const folder = realpathSync(path);
  guard(
    statSync(folder).isDirectory() &&
      folder !== dirname(folder) &&
      !overlaps(folder, home) &&
      !folder.toLowerCase().split(sep).includes(".ssh"),
    "Chọn một thư mục trống dành riêng cho đồng bộ.",
  );
  const known = owner(folder);
  guard(
    !known || !id || known === id,
    "Thư mục này đang dùng cho một tài khoản Finora khác. Chọn thư mục trống khác.",
  );
  guard(
    known || readdirSync(folder).every((n) => noise.test(n)),
    "Thư mục này đã có tệp. Chọn một thư mục trống, rồi chép tệp vào sau.",
  );
  return folder;
}
export function suggestRoot(home) {
  for (const name of ["Finora", "Finora Sync", "Finora Hub"]) {
    const path = join(homedir(), name);
    if (!existsSync(path)) return path;
    try {
      return checkRoot(path, home);
    } catch {}
  }
  return "";
}
export class Root {
  constructor(connector, id) {
    this.connector = connector;
    this.hub = connector.hub;
    this.id = id;
    this.issue = "";
    this.loose = 0;
    this.seen = new Set();
  }
  get folder() {
    return this.connector.cfg.root || "";
  }
  get mirror() {
    return this.connector.mirror;
  }
  inside(folder) {
    return !!folder && !!this.folder && within(folder, this.folder);
  }
  describe() {
    const { bindings } = this.hub;
    return {
      folder: this.folder,
      suggestion: this.folder ? "" : suggestRoot(this.hub.dir),
      issue: this.issue,
      loose: this.loose,
      projects: this.hub.projects().map((name) => {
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
  set(typed) {
    guard(!this.hub.runs.size, "Đợi các lượt đang chạy kết thúc.");
    const folder = checkRoot(typed, this.hub.dir, this.hub.member);
    if (this.folder && low(folder) === low(this.folder)) return this.provision();
    guard(
      !Object.values(this.hub.bindings).some(
        (b) => b.folder && !this.inside(b.folder) && overlaps(b.folder, folder),
      ),
      "Thư mục này đang gắn với một dự án. Chọn thư mục trống khác.",
    );
    this.release();
    writeFileSync(join(folder, marker), this.hub.member + "\n");
    this.connector.cfg.root = folder;
    this.connector.cfg.rootSkip = {};
    this.connector.save();
    this.provision();
  }
  // Files stay on the disk and on the VPS. Only the link between them ends.
  release() {
    for (const b of Object.values(this.hub.bindings))
      if (this.inside(b.folder)) this.unbind(b.project);
    delete this.connector.cfg.root;
    this.issue = "";
    this.loose = 0;
    this.connector.save();
  }
  unbind(project) {
    this.connector.revoke(project);
    delete this.hub.bindings[this.id(project)];
    this.hub.saveBindings();
  }
  ready() {
    this.issue =
      existsSync(this.folder) && owner(this.folder) === this.hub.member
        ? ""
        : "Không thấy thư mục đồng bộ. Kiểm tra ổ đĩa, hoặc chọn lại thư mục.";
    return !this.issue;
  }
  provision() {
    if (!this.folder || this.hub.suspended || this.hub.runs.size) return;
    if (!this.ready()) return;
    const { bindings } = this.hub;
    const projects = this.hub.projects();
    const taken = new Set(
      Object.values(bindings)
        .filter((b) => b.folder)
        .map((b) => low(b.folder)),
    );
    for (const project of projects.slice(0, 200)) {
      const k = this.id(project);
      if (bindings[k]?.folder || this.connector.cfg.rootSkip?.[k]) continue;
      const base = folderName(project);
      let folder = join(this.folder, base);
      for (let n = 2; taken.has(low(folder)); n++)
        folder = join(this.folder, base + " (" + n + ")");
      if (!existsSync(folder)) mkdirSync(folder);
      if (!lstatSync(folder).isDirectory()) continue;
      taken.add(low(folder));
      this.join(project, realpathSync(folder));
    }
    this.discover(taken);
  }
  join(project, folder) {
    this.hub.bindings[this.id(project)] = {
      folder,
      capture: false,
      alias: "Chính",
      project,
    };
    this.hub.saveBindings();
    this.mirror.adopt(project, folder);
  }
  // Folders the user made here. Wait for a second look and for the project list
  // from the VPS, so "New folder" or a known project never becomes a new one.
  discover(taken) {
    const next = new Set();
    let loose = 0;
    for (const e of readdirSync(this.folder, { withFileTypes: true })) {
      if (noise.test(e.name) || e.isSymbolicLink()) continue;
      if (e.isFile()) loose++;
      if (!e.isDirectory()) continue;
      const folder = join(this.folder, e.name),
        name = e.name.normalize("NFC").trim();
      if (
        taken.has(low(folder)) ||
        name.length > 80 ||
        name === "+" ||
        clean(name) !== name ||
        !validPath(name + "/a.txt")
      )
        continue;
      if (!this.hub.online || !scan(realpathSync(folder)).files.length) continue;
      next.add(e.name);
      if (!this.seen.has(e.name)) continue;
      const k = this.id(name);
      if (this.hub.bindings[k]?.folder || this.connector.cfg.rootSkip?.[k])
        continue;
      if (!this.hub.projects().includes(name))
        this.hub.log.add(k, { project: name, type: "project" }, { id: k });
      this.join(name, realpathSync(folder));
    }
    this.seen = next;
    this.loose = loose;
  }
  async act(project, a) {
    const k = this.id(project),
      folder = this.hub.bindings[k]?.folder;
    switch (a.action) {
      case "rootSet":
        this.set(a.folder);
        break;
      case "rootOff":
        guard(a.confirm === true && !this.hub.runs.size);
        this.release();
        break;
      case "rootNow":
        guard(this.folder, "Chọn thư mục đồng bộ trước.");
        guard(!this.hub.runs.size, "Đợi lượt chạy trên máy này kết thúc.");
        break;
      // Turn a project on again, or move it here from a folder of its own.
      case "rootJoin": {
        guard(this.folder && !this.hub.runs.size, "Chọn thư mục đồng bộ trước.");
        guard(this.ready(), this.issue);
        if (this.inside(folder)) {
          if (!existsSync(folder)) mkdirSync(folder);
          this.mirror.adopt(project, folder);
          break;
        }
        if (this.mirror.enabled(project)) {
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
    const round = this.mirror.tick().catch(() => {});
    if (a.action === "rootNow") await round;
    this.hub.ping();
    return { ok: true, folder: this.folder && basename(this.folder) };
  }
}
