import { modeFor, requireRight } from "./permissions.mjs";
import { managed } from "./cli.mjs";
import { tokens, recordClaude } from "./meter.mjs";
import { spawn, execFile, execFileSync } from "node:child_process";
import { createInterface } from "node:readline";
import { existsSync, readdirSync } from "node:fs";
import { readFile, realpath, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, basename, resolve } from "node:path";
import { createHash } from "node:crypto";
import { clean } from "./log.mjs";
export const claudePath = fileURLToPath(
  new URL(
    "../node_modules/@anthropic-ai/claude-code-win32-x64/claude.exe",
    import.meta.url,
  ),
);
export function installed(id) {
  try {
    return existsSync(locate(id));
  } catch {
    return false;
  }
}
export function locate(id) {
  const file = managed(id);
  if (file) return file;
  if (id === "claudecode" && existsSync(claudePath)) return claudePath;
  if (id === "antigravity") {
    const file = join(process.env.LOCALAPPDATA, "agy", "bin", "agy.exe");
    if (existsSync(file)) return file;
  }
  if (id === "codex") {
    const app = join(process.env.ProgramFiles, "WindowsApps");
    const file = (process.env.PATH || "")
      .split(";")
      .map((d) => join(d, "codex.exe"))
      .find((p) => p.startsWith(app + "\\OpenAI.Codex_") && existsSync(p));
    if (file) return file;
    const folder = execFileSync(
      join(
        process.env.SystemRoot,
        "System32",
        "WindowsPowerShell",
        "v1.0",
        "powershell.exe",
      ),
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "(Get-AppxPackage OpenAI.Codex).InstallLocation",
      ],
      { timeout: 8000, encoding: "utf8", windowsHide: true },
    ).trim();
    if (folder.startsWith(join(app, "OpenAI.Codex_")))
      return join(folder, "app", "resources", "codex.exe");
  }
  throw Error(({ codex: "Codex", claudecode: "Claude", antigravity: "Antigravity" }[id] || "Chương trình này") + " chưa cài trên máy này. Mở Cài đặt → Công cụ AI trên máy để cài, hoặc chọn AI khác.");
}
// The CLIs add step types over time. Never show a raw one as the status, and
// no command either: whoever reads it wants to know what goes on.
const labels = {
  tool_call: "dùng công cụ",
  command_execution: "xem dự án bằng lệnh",
  file_change: "sửa tệp",
  mcp_tool_call: "dùng ứng dụng kết nối",
  image_generation: "tạo ảnh",
  web_search: "tìm trên web",
  todo_list: "xếp việc cần làm",
};
const labelOf = (type) =>
  Object.hasOwn(labels, type) ? labels[type] : "xử lý";
export function parseEvent(id, e) {
  if (id === "codex") {
    if (e.type === "thread.started") return { step: "Đã mở phiên Codex" };
    if (e.type === "item.completed" && e.item?.type === "agent_message")
      return { answer: e.item.text };
    if (e.item?.type === "reasoning") return {};
    // An error item is a warning. A failed turn arrives as its own event below.
    if (e.item?.type === "error")
      return {
        step: "Codex có lưu ý, vẫn đang chạy",
        note: String(e.item.message || ""),
      };
    if (e.item?.type) {
      return { step: (e.type === "item.completed" ? "Vừa " : "Đang ") + labelOf(e.item.type) };
    }
    if (e.type === "turn.failed" || e.type === "error")
      return { problem: e.error?.message || e.message || "Codex báo lỗi" };
    if (e.type === "turn.completed") return { done: true, usage: e.usage };
  } else if (id === "antigravity") {
    if (e.event === "init") return { step: "Đã mở phiên Antigravity" };
    if (e.event === "step_update") {
      const u = e.step_update;
      if (u.step_type === "agent_response")
        return { delta: u.text_delta || "" };
      if (u.step_type === "thinking" || u.step_type === "reasoning") return {};
      if (u.state === "DONE")
        return {
          step:
            u.step_type === "user_input"
              ? "Đã nhận yêu cầu"
              : "Vừa " + labelOf(u.step_type),
        };
    }
    if (e.event === "result")
      return {
        done: e.result.status === "SUCCESS",
        answer: e.result.response,
        problem: e.result.error || undefined,
        usage: e.result.usage,
      };
  } else if (id === "claudecode") {
    if (e.type === "system" && e.subtype === "init")
      return { step: "Đã mở phiên Claude Code" };
    if (e.type === "stream_event" && e.event?.delta?.type === "text_delta")
      return { delta: e.event.delta.text };
    if (e.type === "assistant")
      return {
        step: e.message.content.find((c) => c.type === "tool_use")?.name,
      };
    if (e.type === "result")
      return {
        done: !e.is_error,
        answer: e.result,
        problem: e.is_error ? e.result || "Claude báo lỗi" : undefined,
        usage: e.usage,
      };
  }
  return {};
}
const git = (cwd, ...args) =>
  new Promise((done, fail) =>
    execFile(
      join(process.env.ProgramFiles, "Git", "cmd", "git.exe"),
      ["-C", cwd, ...args],
      { encoding: "buffer", windowsHide: true, timeout: 10000, maxBuffer: 10000000 },
      (e, out) => (e ? fail(e) : done(out)),
    ),
  );
// One mark for everything in a Git folder: another mark means that a file changed.
// Git runs beside the Hub. A page, a button and the sync wait for this same process.
export async function revision(cwd) {
  try {
    const [head, others, stage] = await Promise.all([
      git(cwd, "rev-parse", "--verify", "HEAD").then(
        (id) => String(id).trim(),
        () => git(cwd, "rev-parse", "--git-dir").then(() => "unborn"),
      ),
      git(cwd, "ls-files", "--others", "--exclude-standard", "-z"),
      git(cwd, "ls-files", "--stage"),
    ]);
    const diff = await git(cwd, "diff", "--no-ext-diff", "--binary", ...(head === "unborn" ? [] : ["HEAD"]));
    const hash = createHash("sha256").update(head).update(diff).update(stage),
      inside = (await realpath(cwd)) + "\\";
    let size = 0;
    for (const name of String(others).split("\0").filter(Boolean)) {
      const p = join(cwd, name);
      if (!(await realpath(p)).startsWith(inside) || (size += (await stat(p)).size) > 50000000) return null;
      hash.update(name).update(await readFile(p));
    }
    return hash.digest("hex");
  } catch {
    return null;
  }
}
export function resultOfTest(report) {
  return report.exit === 0 &&
    !report.denied &&
    report.revision &&
    report.after === report.revision &&
    report.tests > 0 &&
    report.passed > 0 &&
    report.failed === 0
    ? "passed"
    : "unverified";
}
import { modelArgs, preferences, reportedModel } from "./models.mjs";
export async function run({
  models,
  id,
  prompt,
  cwd,
  signal,
  onStep,
  onDelta,
  write = false, project, machine, draft,
}) {
  // The original folder workflow has its own approval and revision checks in Hub.
  if (draft !== undefined) requireRight({ project, machine, ai:id, action:write ? "write" : id==="test" ? "test" : "cli" });
  if (!cwd || !signal) throw Error("Thiếu thư mục hoặc phiên chạy.");
  const flags = modelArgs(id, models);
  if (id === "gemini") {
    const token = process.env.GEMINI_API_KEY;
    if (!token) throw Error("Chưa đặt GEMINI_API_KEY cho máy Windows.");
    const model = preferences(models).gemini?.model || process.env.HUB_GEMINI_MODEL || "gemini-3.5-flash";
    if (!/^[a-z0-9.-]+$/.test(model))
      throw Error("Tên mô hình Gemini không hợp lệ.");
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" +
        model +
        ":generateContent",
      {
        method: "POST",
        headers: {
          "x-goog-api-key": token,
          "content-type": "application/json",
        },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(120000)]),
      },
    );
    const gem = await res.json();
    const text = gem.candidates?.[0]?.content?.parts
      ?.filter((p) => !p.thought)
      .map((p) => p.text)
      .join("\n");
    if (!text)
      throw Error("Gemini không trả kết quả. Kiểm tra model và quyền API.");
    return { text: clean(text), usage: tokens(id, gem.usageMetadata), reported: reportedModel(id, gem) };
  }
  const isTest = id === "test";
  const before = isTest ? await revision(cwd) : null;
  const bin = isTest ? process.execPath : locate(id);
  const args =
    id === "codex"
      ? [
          "exec",
          ...flags,
          "--json",
          "--no-subagents",
          "--skip-git-repo-check",
          "--ephemeral",
          "--sandbox",
          write ? "workspace-write" : modeFor(id),
          "-",
        ]
      : id === "antigravity"
        ? [
            ...flags,
            "--input-format",
            "stream-json",
            "--output-format",
            "stream-json",
            "--mode",
            modeFor(id),
            "--sandbox",
            "--print-timeout",
            "5m",
          ]
        : id === "claudecode"
          ? [
              "-p",
              ...flags,
              "--verbose",
              "--include-partial-messages",
              "--output-format",
              "stream-json",
              "--permission-mode",
              modeFor(id),
              "--max-turns",
              "6",
              "--disallowedTools",
              "Bash,Write,Edit,Agent,WebFetch,WebSearch",
            ]
          : ["--test", "--test-reporter=tap"];
  if (isTest && !existsSync(join(cwd, "package.json")))
    throw Error("Chỉ chạy kiểm thử trong dự án Node đã chọn.");
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) =>
      /^(path|systemroot|windir|localappdata|appdata|programfiles|programfiles\(x86\)|temp|tmp|userprofile|homedrive|homepath|pathext|psmodulepath|codex_home|comspec|os|processor_architecture|lang|term|systemdrive|allusersprofile|programdata|home)$/i.test(
        k,
      ),
    ),
  );
  env.HUB_MANAGED = "1";
  if (id === "claudecode" && process.env.ANTHROPIC_API_KEY)
    env.ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
  const child = spawn(bin, args, {
    cwd,
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"],
    env,
  });
  child.stdin.on("error", () => {});
  child.stdin.end(
    isTest
      ? ""
      : id === "antigravity"
        ? JSON.stringify({ event: "user", message: { content: prompt } }) + "\n"
        : prompt,
  );
  let denied = false,
    reported,
    done = false,
    answer = "",
    partial = "",
    problem = "",
    diag = "",
    tap = "",
    timed = false,
    usage,
    volume = 0;
  const cancel = () => {
    if (child.pid && child.exitCode === null)
      spawn(
        join(process.env.SystemRoot, "System32", "taskkill.exe"),
        ["/PID", String(child.pid), "/T", "/F"],
        { windowsHide: true, stdio: "ignore" },
      ).on("error", () => child.kill());
  };
  const timer = setTimeout(() => {
    timed = true;
    cancel();
  }, 360000);
  signal.addEventListener("abort", cancel, { once: true });
  const code = await new Promise((ok, fail) => {
    child.on("error", () =>
      fail(Error("Không mở được chương trình. Kiểm tra cài đặt và quyền.")),
    );
    child.stderr.on("data", (buf) => {
      diag = (diag + buf.toString()).slice(-4096);
      if (
        /permission denied|not allowed|was denied|permission required|needs approval|not permitted|soft.denied/i.test(
          diag,
        )
      )
        denied = true;
    });
    createInterface({ input: child.stdout }).on("line", (line) => {
      volume += line.length;
      if (volume > 8000000) {
        if (!timed) cancel();
        timed = true;
        return;
      }
      if (isTest) {
        tap = (tap + line + "\n").slice(-64000);
        if (/^(not )?ok \d+ /.test(line)) onStep(clean(line.slice(0, 150)));
        return;
      }
      let ev;
      try {
        const raw = JSON.parse(line);
        reported = reportedModel(id, raw) || reported;
        if (id === "claudecode" && raw.type === "rate_limit_event")
          recordClaude(raw);
        ev = parseEvent(id, raw);
      } catch {
        return;
      }
      if (ev.step) onStep(clean(ev.step).slice(0, 120));
      if (ev.delta) {
        partial += ev.delta;
        onDelta(clean(partial).slice(-8000));
      }
      if (ev.answer) answer = ev.answer;
      if (ev.problem) problem = ev.problem;
      if (ev.done) done = true;
      if (ev.usage) usage = tokens(id, ev.usage);
    });
    child.once("exit", (exit) => {
      const grace = setTimeout(() => {
        child.stdout.destroy();
        child.stderr.destroy();
        ok(exit);
      }, 1400);
      grace.unref();
      child.once("close", () => clearTimeout(grace));
    });
    child.on("close", ok);
  }).finally(() => {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  });
  if (signal.aborted) throw Error("Đã dừng theo yêu cầu.");
  if (timed) throw Error("Đã dừng do vượt thời gian hoặc dung lượng đầu ra.");
  if (isTest) {
    const number = (k) =>
      Number(tap.match(new RegExp("^# " + k + " (\\d+)", "m"))?.[1] ?? -1);
    const report = {
      revision: before,
      after: await revision(cwd),
      exit: code,
      denied,
      tests: number("tests"),
      passed: number("pass"),
      failed: number("fail"),
    };
    return { text: clean(tap), report, ok: resultOfTest(report) === "passed" };
  }
  if (denied)
    throw Error("Có công cụ bị từ chối quyền. Kết quả chưa được xác minh.");
  if (code !== 0 || !done || !(answer || partial)) {
    if (id === "antigravity" && !problem) {
      if (/quota|rate.limit|exhausted/i.test(diag))
        throw Error("Antigravity đã hết hạn mức.");
      if (/permission|denied|approval/i.test(diag))
        throw Error("Antigravity cần duyệt quyền.");
      throw Error(
        "Antigravity chưa trả đủ dữ liệu (mã thoát " +
          String(code) +
          "). Chọn riêng bước Antigravity để đối chiếu kết quả đã có.",
      );
    }
    if (
      id === "claudecode" &&
      /login|logged in|auth|api key/i.test([problem, answer, diag].join(" "))
    )
      throw Error(
        "Claude Code chưa đăng nhập. Mở Cài đặt → Công cụ AI trên máy để đăng nhập.",
      );
    throw Error(
      clean(
        problem ||
          "CLI không trả kết quả hoàn chỉnh. Kiểm tra đăng nhập, hạn mức hoặc quyền.",
      ).slice(0, 400),
    );
  }
  const text = clean(answer || partial);
  if (text.length > 1000000)
    throw Error("Kết quả vượt giới hạn một triệu ký tự.");
  return { text, usage, reported };
}
