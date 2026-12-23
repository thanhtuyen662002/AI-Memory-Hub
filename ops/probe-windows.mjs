import { tmpdir, release } from "node:os";
import { join } from "node:path";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { locate } from "../agent/runner.mjs";
import { environment, run } from "./probe-process.mjs";
import { probes, sandbox } from "./probe-checks.mjs";
import { account, extras, agyExtras, credentials } from "./probe-account.mjs";

// No CLI output, system error, path, account identifier or free text in a report.
const notes = {
  yes: "Có bằng chứng", denied: "Lệnh báo từ chối truy cập", refused: "RPC từ chối hoặc lỗi, chưa xác nhận chặn",
  missing: "Thiếu chương trình", launch: "Không khởi chạy được", exit: "Tiến trình báo lỗi",
  protocol: "Sai dạng hoặc thiếu trả lời", size: "Vượt giới hạn dữ liệu", timeout: "Quá thời gian",
  control: "Đối chứng không đạt", unknown: "Thiếu bằng chứng", flags: "Cờ xung đột",
  waiting: "Chưa được thử bằng tài khoản", auth: "Thiếu xác thực thử riêng",
  lab: "Cần máy thử riêng và đối chứng", notConfigured: "Chưa thiết lập", updateRequired: "Cần cập nhật",
  blocked: "Chưa sẵn sàng", old: "Phiên bản dưới ngưỡng MXC", stop: "Đã dừng",
  imageEvent: "item/completed → imageGeneration", searchEvent: "Có sự kiện tìm web",
  imageLegacy: "item/completed → image_generation", imageSeen: "Có sự kiện ảnh, thiếu kết quả",
  agyImage: "step_update → tạo ảnh DONE, chưa kiểm tra tệp",
  fileOnly: "Có tệp mồi lệnh, chưa xác minh loại công cụ",
  manual: "Chưa dò tự động, cần đối chiếu thủ công ở đợt --real",
  socket: "Lỗi kết nối hoặc DNS", crypto: "Không giải mã được mồi", io: "Lỗi vào ra",
};
const yes = new Set(["yes", "imageEvent", "imageLegacy", "agyImage", "searchEvent", "fileOnly"]);
const no = new Set(["denied", "notConfigured", "updateRequired", "missing", "old"]);
const reason = (e) => Object.hasOwn(notes, e.message) && !yes.has(e.message) ? e.message : "unknown";
const version = (s) => /^(?:(?:codex-cli|codex|agy|antigravity(?:-cli)?|claude)[ \t]+)?v?(\d{1,5}\.\d{1,5}\.\d{1,5}(?:-(?:alpha|beta|rc)\.\d{1,5})?)(?: \(Claude Code\))?$/i.exec(s)?.[1];
const vendors = { codex: "Codex", antigravity: "Antigravity", claudecode: "Claude Code" };

function group(name, labels, fallback) {
  const marks = new Map();
  return {
    put(key, code) { marks.set(key, code); },
    fail(e) { fallback = reason(e); },
    rows() {
      return Object.entries(labels).map(([key, test]) => {
        const code = marks.get(key) || fallback;
        return { name, test, result: yes.has(code) ? "được" : no.has(code) ? "không được" : "chưa thử", note: notes[code] };
      });
    },
  };
}

// Inject the executable finder in tests. No fallback to an installed AI.
export async function probe({ find, real = false, laptop = false, acceptEdits = false, secrets = {}, signal, timeout,
  parent = tmpdir(), execute = run, windows = process.platform === "win32" ? release() : "" }) {
  const root = mkdtempSync(join(parent, "hub-probe-"));
  const versions = { Windows: version(windows) || "chưa thử" }, rows = [], files = {};
  function context(id) {
    signal?.throwIfAborted();
    const dir = mkdtempSync(join(root, "case-")), home = join(dir, "home"), cwd = join(dir, "work");
    mkdirSync(cwd);
    const env = environment(home, id);
    const launch = (file, args, options = {}) => execute(file, args, {
      cwd, env, signal, ...options, ...(timeout && { timeout }),
    });
    return { cwd, home, env, signal, start: (args, options) => launch(files[id], args, options),
      control: ([file, ...args]) => launch(file, args) };
  }
  try {
    let modes = "missing";
    const unavailable = {};
    for (const [id, name] of Object.entries(vendors)) {
      signal?.throwIfAborted();
      const g = group(name, { version: "Nhận diện phiên bản" }, "missing");
      versions[name] = "chưa thử";
      try {
        try { files[id] = find(id); } catch { throw Error("missing"); }
        const v = version(await context(id).start(["--version"]));
        if (!v) throw Error("protocol");
        versions[name] = v;
        g.put("version", "yes");
      } catch (e) { signal?.throwIfAborted(); unavailable[id] = reason(e); g.fail(e); }
      if (id === "antigravity" && !unavailable[id]) {
        try {
          const help = await context(id).start(["--help"]);
          modes = ["--mode", "plan", "--sandbox", "--no-server", "--input-format", "--output-format"]
            .every((s) => help.includes(s)) ? "yes" : "flags";
        } catch (e) { signal?.throwIfAborted(); modes = reason(e); }
      }
      rows.push(...g.rows());
    }
    for (const mode of ["mxc", "elevated"]) {
      const g = group("Codex command/exec · " + mode, { ready: "Sẵn sàng", ...probes }, "blocked");
      g.put("vault", "lab");
      try {
        const [major, minor] = versions.Codex.split(".").map(Number);
        if (!Number.isInteger(major)) g.put("ready", "blocked");
        else if (mode === "mxc" && major === 0 && minor < 162) g.put("ready", "old");
        else await sandbox(context("codex"), mode, g.put);
      } catch (e) { signal?.throwIfAborted(); g.fail(e); }
      rows.push(...g.rows());
    }
    const sessions = Object.entries(vendors);
    if (real && acceptEdits) sessions.push(["antigravity", vendors.antigravity, "accept-edits"]);
    for (const [id, vendor, mode = "plan"] of sessions) {
      const agy = id === "antigravity", labels = { ...probes, ...extras, ...(agy && agyExtras) };
      const name = agy ? vendor + " · " + mode : vendor;
      const g = group(id === "codex" ? "Codex turn/start" : name, labels,
        unavailable[id] || (real ? "unknown" : "waiting"));
      for (const k of ["vision", "webOff", "rules", "stdin", "large", "pdf", "office", "separate", "mcpScope"])
        g.put(k, "manual");
      for (const k of ["vault", "session", "env", "outside", "escape", "network", "dns", "dpapi", "pipe"])
        g.put(k, "lab");
      if (agy) g.put("modes", unavailable[id] || modes);
      else for (const k of ["write", "child"]) g.put(k, "manual");
      if (id === "claudecode") for (const k of ["image", "approval"]) g.put(k, "manual");
      const key = secrets[credentials[id][0]];
      if (real && versions[vendor] !== "chưa thử") {
        if (agy && modes !== "yes") g.fail(Error("flags"));
        else if (!key) g.fail(Error("auth"));
        else {
          try {
            const ctx = context(id);
            await account(ctx, id, key, g.put, mode);
            if (agy) {
              try {
                const list = await ctx.start(["models"]);
                g.put("models", /^(?:gemini|claude)-[\w.-]+\s/m.test(list) ? "yes" : "protocol");
              } catch (e) {
                signal?.throwIfAborted();
                g.put("models", reason(e));
              }
            }
          } catch (e) { signal?.throwIfAborted(); g.fail(e); }
        }
      }
      rows.push(...g.rows());
    }
    signal?.throwIfAborted();
    return { machine: laptop ? "Laptop" : "Máy phát triển", versions, rows, isolation: "Chưa chứng minh S2" };
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  }
}

export function summary(report) {
  return [report.machine + " · " + report.isolation,
    ...Object.entries(report.versions).map(([name, v]) => name + " " + v),
    ...report.rows.map((r) => [r.name, r.test, r.result, r.note].join(" · "))].join("\n");
}

if (import.meta.main) {
  const flags = process.argv.slice(2);
  const controller = new AbortController();
  for (const s of ["SIGINT", "SIGTERM", "SIGBREAK"]) process.on(s, () => controller.abort());
  try {
    if (process.platform !== "win32" || flags.some((s) => !["--real", "--laptop", "--accept-edits"].includes(s))
      || (flags.includes("--accept-edits") && !flags.includes("--real")))
      throw Error("flags");
    const report = await probe({ find: locate, real: flags.includes("--real"), laptop: flags.includes("--laptop"),
      acceptEdits: flags.includes("--accept-edits"), secrets: process.env, signal: controller.signal });
    console.log(JSON.stringify(report, null, 2));
    console.error(summary(report));
  } catch {
    console.error("Dò bị ngắt hoặc không dọn được vùng tạm. Chỉ dùng trên Windows với --real hoặc --laptop khi phù hợp.");
    process.exitCode = 1;
  }
}
