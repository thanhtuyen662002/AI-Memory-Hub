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
};
const yes = new Set(["yes", "imageEvent", "searchEvent"]);
const no = new Set(["denied", "notConfigured", "updateRequired", "missing", "old"]);
const reason = (e) => Object.hasOwn(notes, e.message) && !yes.has(e.message) ? e.message : "unknown";
const version = (s) => /^(?:(?:codex-cli|codex|agy|antigravity|claude)[ \t]+)?v?(\d{1,5}\.\d{1,5}\.\d{1,5})(?: \(Claude Code\))?$/i.exec(s)?.[1];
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
export async function probe({ find, real = false, laptop = false, secrets = {}, signal, timeout,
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
    return { cwd, home, env, start: (args, options) => launch(files[id], args, options),
      control: ([file, ...args]) => launch(file, args) };
  }
  try {
    for (const [id, name] of Object.entries(vendors)) {
      const g = group(name, { version: "Nhận diện phiên bản" }, "missing");
      versions[name] = "chưa thử";
      try {
        try { files[id] = find(id); } catch { throw Error("missing"); }
        const v = version(await context(id).start(["--version"]));
        if (!v) throw Error("protocol");
        versions[name] = v;
        g.put("version", "yes");
      } catch (e) { g.fail(e); }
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
      } catch (e) { g.fail(e); }
      rows.push(...g.rows());
    }
    for (const [id, name] of Object.entries(vendors)) {
      const agy = id === "antigravity", labels = { ...probes, ...extras, ...(agy && agyExtras) };
      const g = group(id === "codex" ? "Codex turn/start" : name, labels, real ? "lab" : "waiting");
      const key = secrets[credentials[id][0]];
      if (real && versions[name] !== "chưa thử") {
        if (!key) g.fail(Error("auth"));
        else {
          try {
            const ctx = context(id);
            if (agy) {
              const help = await ctx.start(["--help"]);
              if (!["--mode", "plan", "--sandbox", "--no-server", "--input-format", "--output-format"].every((s) => help.includes(s)))
                throw Error("flags");
              g.put("modes", "yes");
            }
            await account(ctx, id, key, g.put);
            if (agy && /^(?:gemini|claude)-[\w.-]+\s/m.test(await ctx.start(["models"]))) g.put("models", "yes");
          } catch (e) { g.fail(e); }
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
    if (process.platform !== "win32" || flags.some((s) => !["--real", "--laptop"].includes(s)))
      throw Error("flags");
    const report = await probe({ find: locate, real: flags.includes("--real"), laptop: flags.includes("--laptop"),
      secrets: process.env, signal: controller.signal });
    console.log(JSON.stringify(report, null, 2));
    console.error(summary(report));
  } catch {
    console.error("Dò bị ngắt hoặc không dọn được vùng tạm. Chỉ dùng trên Windows với --real hoặc --laptop khi phù hợp.");
    process.exitCode = 1;
  }
}
