import { join, basename, relative, isAbsolute, sep } from "node:path";
import { homedir } from "node:os";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  readdirSync,
  lstatSync,
  realpathSync,
  mkdirSync,
} from "node:fs";
import { open } from "node:fs/promises";
import { setImmediate as yieldNow } from "node:timers/promises";
import { clean, stable } from "./log.mjs";
import { readArchive } from "./archive.mjs";
import { Desktop, desktopSources } from "./desktop.mjs";
import { commit, parseExport } from "./memory.mjs";
export const sources = [
  "claudecode",
  "codex",
  "antigravity",
  "claude",
  "openai",
  "gemini",
];
export const webSources = sources.slice(3);
export function inside(root, path) {
  const rel = relative(root, path);
  return !!rel && !rel.startsWith("..") && !isAbsolute(rel);
}
function list(root, depth, accept) {
  const files = [];
  function visit(dir, n) {
    if (!existsSync(dir) || lstatSync(dir).isSymbolicLink()) return;
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, ent.name);
      if (ent.isDirectory() && n > 0) visit(p, n - 1);
      if (!ent.isFile() || !accept(p)) continue;
      const s = lstatSync(p);
      if (s.nlink !== 1 || !inside(realpathSync(root), realpathSync(p)))
        continue;
      files.push({
        path: p,
        size: s.size,
        mtime: s.mtimeMs,
        ino: String(s.ino),
        birth: s.birthtimeMs,
      });
    }
  }
  visit(root, depth);
  return files;
}
export function discover(home, dir, id) {
  if (id === "claudecode")
    return list(
      join(home, ".claude", "projects"),
      1,
      (p) => p.endsWith(".jsonl") && !basename(p).startsWith("agent-"),
    );
  if (id === "codex")
    return ["sessions", "archived_sessions"].flatMap((group) =>
      list(join(home, ".codex", group), 3, (p) => p.endsWith(".jsonl")),
    );
  if (id === "antigravity") {
    const found = new Map();
    for (const app of ["antigravity-cli", "antigravity", "antigravity-ide"]) {
      const root = join(home, ".gemini", app, "brain");
      for (const f of list(root, 3, (p) =>
        /^(transcript_full|transcript)\.jsonl$/.test(basename(p)),
      )) {
        const session = relative(root, f.path).split(sep)[0];
        if (!found.has(session) || basename(f.path) === "transcript_full.jsonl")
          found.set(session, { ...f, session });
      }
    }
    return [...found.values()];
  }
  if (webSources.includes(id))
    return list(join(dir, "inbox", id), 0, (p) => /\.(jsonl?|zip)$/i.test(p));
  throw Error("Nguồn không hợp lệ.");
}
export function extract(x, source, index) {
  if (!x || typeof x !== "object") return;
  let role, content;
  if (source === "antigravity") {
    if (!["USER_INPUT", "PLANNER_RESPONSE"].includes(x.type)) return;
    role = x.type === "USER_INPUT" ? "user" : "assistant";
    content = x.content;
    if (role === "user" && typeof content === "string") {
      content =
        content.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/)?.[1] ??
        content.split("<ADDITIONAL_METADATA>")[0];
    }
  } else {
    if (
      source === "codex" &&
      (x.type !== "response_item" || x.payload?.type !== "message")
    )
      return;
    if (
      source === "claudecode" &&
      (!["assistant", "user"].includes(x.type) ||
        x.isSidechain ||
        x.isMeta ||
        x.isCompactSummary)
    )
      return;
    const msg = x.message || x.payload;
    if (!msg || !["user", "assistant", "human"].includes(msg.role)) return;
    role = msg.role;
    content = msg.content;
  }
  let text =
    typeof content === "string"
      ? content
      : Array.isArray(content)
        ? content
            .filter(
              (c) =>
                ["text", "input_text", "output_text"].includes(c?.type) &&
                typeof c.text === "string",
            )
            .map((c) => c.text)
            .join("\n")
        : "";
  text = text.trim();
  if (
    !text ||
    /^<(?:environment_context|system-reminder|permissions instructions|app-context|skills_instructions|turn_aborted|subagent_notification|local-command-|command-name|ADDITIONAL_METADATA|USER_SETTINGS_CHANGE|system_instruction|user_instructions)\b/i.test(
      text,
    ) ||
    /^# AGENTS\.md instructions(?: for |\s*<INSTRUCTIONS>)/i.test(text)
  )
    return;
  if (
    text.includes(
      "Chỉ làm theo yêu cầu hiện tại. Thông tin lịch sử, tệp và kết quả trước",
    )
  )
    return { managed: true };
  return {
    id: x.uuid || String(x.step_index ?? index),
    role,
    text: clean(text),
    timestamp: x.timestamp || x.created_at,
  };
}
export function captureRows(source, alias, project, session, messages) {
  if (!messages.length) return [];
  const { rows } = parseExport(
    JSON.stringify(messages),
    source,
    alias,
    project,
  );
  const task = stable(JSON.stringify([project, alias, source, session]));
  return rows.map((e) => ({ ...e, task, id: stable(session + e.id) }));
}
export const getSession = (id, f) =>
  stable(
    id +
      (f.session ||
        (id === "antigravity" &&
          f.path.split(sep).find((t) => /^[a-f0-9-]{36}$/i.test(t))) ||
        basename(f.path).replace(/^rollout-.*?([0-9a-f-]{36})\.jsonl$/i, "$1")),
  );
export class Inbox {
  constructor(dir, log, home = homedir()) {
    this.dir = dir;
    this.home = home;
    this.log = log;
    this.file = join(dir, "source-settings.json");
    this.settings = existsSync(this.file)
      ? JSON.parse(readFileSync(this.file, "utf8"))
      : {};
    this.running = new Set();
    this.desktop = new Desktop(this);
    // The project whose folder this is, when the Hub knows one.
    this.owner = () => "";
  }
  save() {
    writeFileSync(this.file + ".tmp", JSON.stringify(this.settings), {
      mode: 0o600,
    });
    renameSync(this.file + ".tmp", this.file);
  }
  files(id) {
    const files = discover(this.home, this.dir, id),
      s = this.settings[id];
    if (!webSources.includes(id) || !s?.enabled || !s.downloads) return files;
    const filesInDownloads = list(join(this.home, "Downloads"), 0, (p) =>
      /^(?:[a-f0-9-]{32,}|data-|claude|chatgpt|conversations|takeout|gemini).*\.zip$/i.test(
        basename(p),
      ),
    );
    return files.concat(
      filesInDownloads
        .filter((f) => f.birth >= s.downloads && Date.now() - f.mtime > 5000)
        .map((f) => ({ ...f, download: true })),
    );
  }
  option(id, key, on) {
    const s = this.settings[id];
    if (
      !webSources.includes(id) ||
      !s?.enabled ||
      !["desktop", "downloads"].includes(key) ||
      (key === "desktop" && !desktopSources.includes(id))
    )
      throw Error("Bật nguồn phù hợp trước.");
    s[key] = on ? (key === "downloads" ? Date.now() : true) : false;
    delete this.desktop.last[id];
    delete this.desktop.status[id];
    this.save();
  }
  status() {
    return sources.map((id) => {
      const s = this.settings[id] || {};
      let files = null,
        issue = s.issue;
      try {
        files = this.files(id).length;
      } catch {
        issue = "Không đọc được danh sách tệp.";
      }
      return {
        id,
        files,
        enabled: !!s.enabled,
        alias: s.alias,
        project: s.project,
        mode: s.mode,
        issue,
        added: s.added || 0,
        checked: s.checked || 0,
        webAt: s.webAt || 0,
        desktop: s.desktop === true,
        desktopAt: s.desktopAt || 0,
        desktopStatus: this.desktop.status[id] || "",
        downloads: !!s.downloads,
        processed: s.processed || 0,
        busy: this.running.has(id),
      };
    });
  }
  async configure(id, project, alias, mode) {
    if (
      !sources.includes(id) ||
      !["all", "new", "off", "resume"].includes(mode)
    )
      throw Error("Chọn nguồn và chế độ đồng bộ.");
    const prev = this.settings[id];
    if (mode === "off") {
      if (prev) {
        if (prev.enabled) prev.off = Date.now();
        prev.enabled = false;
        prev.desktop = false;
        prev.downloads = false;
        delete this.desktop.last[id];
        delete this.desktop.status[id];
      }
      this.save();
      return;
    }
    if (this.running.has(id))
      throw Error("Nguồn đang hoàn tất lượt quét trước.");
    if (mode === "resume") {
      if (!prev || prev.project !== project)
        throw Error("Chọn đúng dự án đã cấu hình.");
      if (!prev.enabled && !webSources.includes(id)) this.pass(id, prev);
      prev.enabled = true;
    } else {
      if (prev?.enabled)
        throw Error("Hãy tạm dừng nguồn trước khi đổi cấu hình.");
      if (webSources.includes(id))
        mkdirSync(join(this.dir, "inbox", id), { recursive: true });
      const s = { enabled: true, project, alias, mode, offsets: {}, added: 0 };
      if (mode === "new")
        for (const f of this.files(id))
          s.offsets[
            webSources.includes(id) ? stable(f.path) : getSession(id, f)
          ] = {
            pos: f.size,
            size: f.size,
            mtime: f.mtime,
            ino: f.ino,
            birth: f.birth,
            skip: f.size > 0,
            preexisting: true,
          };
      this.settings[id] = s;
    }
    this.save();
    void this.scan(id).catch(() => {
      this.settings[id].issue = "Không thể lưu tiến độ quét.";
    });
  }
  // What was said while it was off stays out, also in a talk that goes on later.
  pass(id, s) {
    const since = s.off ?? s.checked ?? 0;
    for (const f of this.files(id)) {
      if (f.mtime <= since) continue;
      const key = getSession(id, f);
      // Nothing of a new one is stored yet, so its folder still decides.
      s.offsets[key] = { ...(s.offsets[key] || { preexisting: true }), pos: f.size, size: f.size, mtime: f.mtime, ino: f.ino, birth: f.birth, skip: f.size > 0 };
    }
  }
  async tick() {
    for (const id of sources)
      if (this.settings[id]?.enabled) await this.scan(id);
  }
  async scan(id) {
    const s = this.settings[id];
    if (!s?.enabled || this.running.has(id)) return;
    this.running.add(id);
    try {
      const files = this.files(id).sort((a, b) => b.mtime - a.mtime);
      s.processed = 0;
      s.issue = "";
      let errors = 0;
      for (const f of files) {
        if (!s.enabled) break;
        try {
          const key = webSources.includes(id)
            ? stable(f.path)
            : getSession(id, f);
          const old = s.offsets[key];
          if (
            old?.size === f.size &&
            old.mtime === f.mtime &&
            old.ino === f.ino &&
            old.birth === f.birth
          ) {
            if (old.warn || old.incomplete) errors++;
            s.processed++;
            continue;
          }
          const mark = {
            size: f.size,
            mtime: f.mtime,
            ino: f.ino,
            birth: f.birth,
            preexisting: old?.preexisting,
            project: old?.project,
          };
          if (webSources.includes(id) && old?.preexisting) {
            s.processed++;
            continue;
          }
          if (webSources.includes(id) && /\.zip$/i.test(f.path)) {
            mark.warn = await readArchive(f, id, s, this.log);
            if (f.download && !s.downloads) continue;
          } else if (webSources.includes(id)) {
            if (f.size > 12000000) throw Error("large");
            const { rows, report } = parseExport(
              readFileSync(f.path, "utf8"),
              id,
              s.alias,
              s.project,
            );
            s.added += commit(this.log, rows).count;
            if (report.missing || report.skipped) mark.warn = true;
          } else {
            const same =
              old &&
              old.ino === f.ino &&
              old.birth === f.birth &&
              old.size < f.size;
            if (old && s.mode === "new" && !same) {
              mark.pos = f.size;
              mark.skip = true;
              mark.warn = true;
              s.offsets[key] = mark;
              errors++;
              s.processed++;
              continue;
            }
            const start = same ? old.pos : 0;
            await this.read(f, id, s, mark, start, same ? old : null);
          }
          if (!s.enabled) break;
          if (mark.warn || mark.incomplete) errors++;
          s.offsets[key] = mark;
        } catch {
          errors++;
        }
        s.processed++;
        await yieldNow();
      }
      if (errors)
        s.issue =
          errors +
          " tệp thiếu nội dung hoặc chưa đọc được. Kiểm tra định dạng, kích thước và quyền.";
      if (s.enabled) s.checked = Date.now();
    } catch {
      s.issue = "Không thể quét nguồn trên máy này.";
    } finally {
      this.running.delete(id);
      this.save();
    }
  }
  async read(f, id, s, mark, start, old) {
    const handle = await open(f.path, "r");
    try {
      let cursor = start,
        tail = Buffer.alloc(0),
        overflow = false,
        skip = old?.skip;
      if (skip && cursor) {
        const prev = Buffer.alloc(1);
        await handle.read(prev, 0, 1, cursor - 1);
        skip = prev[0] !== 10;
      }
      let messages = [];
      const session = getSession(id, f);
      const flush = () => {
        if (!s.enabled || !messages.length) return;
        // A conversation stays in the project it began in.
        mark.project ??= s.project;
        const rows = captureRows(id, s.alias, mark.project, session, messages);
        s.added += commit(this.log, rows).count;
        messages = [];
      };
      mark.pos = start;
      const before = s.offsets[session];
      mark.project = before?.project ?? (before && !before.preexisting ? s.project : undefined);
      mark.managed = old?.managed;
      mark.line = old?.line || 0;
      mark.warn = old?.warn;
      if (mark.managed) {
        mark.pos = f.size;
        return;
      }
      const line = (bytes, partial = false) => {
        if (skip || overflow) {
          skip = false;
          overflow = false;
          return true;
        }
        if (!bytes.length) return true;
        let obj;
        try {
          obj = JSON.parse(bytes.toString("utf8").replace(/^\uFEFF/, ""));
        } catch {
          if (!partial) mark.warn = true;
          return !partial;
        }
        const cwd = !mark.project && (obj?.cwd ?? obj?.payload?.cwd);
        if (typeof cwd === "string") mark.project = this.owner(cwd) || undefined;
        const msg = extract(obj, id, obj.ordinal ?? mark.line);
        if (msg?.managed) {
          mark.managed = true;
          return true;
        }
        if (msg?.text?.length > 1000000) {
          mark.warn = true;
          return true;
        }
        if (msg) messages.push(msg);
        return true;
      };
      while (s.enabled && cursor < f.size) {
        const buf = Buffer.allocUnsafe(Math.min(262144, f.size - cursor));
        const { bytesRead } = await handle.read(buf, 0, buf.length, cursor);
        if (!bytesRead) throw Error("changed");
        const chunk = Buffer.concat([tail, buf.subarray(0, bytesRead)]);
        const base = cursor - tail.length;
        cursor += bytesRead;
        let from = 0,
          to;
        while ((to = chunk.indexOf(10, from)) !== -1) {
          line(chunk.subarray(from, to));
          from = to + 1;
          mark.pos = base + from;
          mark.line++;
          if (mark.managed) {
            mark.pos = f.size;
            return;
          }
          if (messages.length >= 32) flush();
        }
        tail = chunk.subarray(from);
        if (tail.length > 16000000) {
          tail = Buffer.alloc(0);
          overflow = true;
          mark.warn = true;
        }
        flush();
        await yieldNow();
      }
      if (tail.length && !skip && !overflow && line(tail, true)) {
        mark.pos = cursor;
        mark.line++;
      } else if (tail.length || overflow) {
        mark.skip = skip;
        mark.incomplete = true;
      }
      flush();
    } finally {
      await handle.close();
    }
  }
}
