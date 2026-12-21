import { spawn } from "node:child_process";
import { join } from "node:path";
import {
  mkdirSync,
  writeFileSync,
  existsSync,
  realpathSync,
  lstatSync,
} from "node:fs";
import { createInterface } from "node:readline";
import { names, current } from "./arm.mjs";
import { guard } from "./files.mjs";
import { parseEvent } from "../agent/runner.mjs";
import { tokens, codexLimits, agyLimits } from "../agent/meter.mjs";
import { clean } from "../agent/log.mjs";
const node = "/opt/ai-memory-hub/node/bin/node";
export function box({
  bin,
  home,
  work,
  id,
  write = false,
  key,
  params,
  timeout = 360000,
}) {
  const test = id === "test";
  const file = test ? node : join(bin, id, current(bin, id), names[id]);
  guard(existsSync(file), "Hãy cài CLI trên Oracle trước.");
  mkdirSync(home, { recursive: true, mode: 0o700 });
  if (id === "antigravity" && key) {
    const d = join(home, ".gemini", "antigravity-cli");
    if (!existsSync(join(home, ".gemini"))) {
      mkdirSync(d, { recursive: true });
      writeFileSync(
        join(d, "settings.json"),
        JSON.stringify({ modelProvider: "gemini" }),
        { flag: "wx" },
      );
    }
  }
  const env = {
    PATH: "/tools:/usr/bin:/bin",
    HOME: "/profile",
    LANG: "C.UTF-8",
    USER: "hub",
    NO_COLOR: "1",
    TERM: "dumb",
    CI: "1",
    TMPDIR: "/tmp",
    XDG_CONFIG_HOME: "/profile/.config",
    XDG_CACHE_HOME: "/profile/.cache",
    HUB_MANAGED: "1",
  };
  if (id === "codex") {
    mkdirSync(join(home, ".codex"), { recursive: true });
    env.CODEX_HOME = "/profile/.codex";
  }
  if (id === "claudecode") {
    env.ANTHROPIC_API_KEY = key;
    env.DISABLE_AUTOUPDATER = "1";
  }
  if (id === "antigravity" && key) env.GEMINI_API_KEY = key;
  const cmd = test ? "node" : names[id];
  const args = [
    "--unshare-user",
    "--unshare-pid",
    "--unshare-ipc",
    "--unshare-uts",
    "--new-session",
    "--die-with-parent",
    ...(test ? ["--unshare-net"] : []),
    "--ro-bind",
    "/usr",
    "/usr",
    "--symlink",
    "usr/lib",
    "/lib",
    "--symlink",
    "usr/lib64",
    "/lib64",
    "--symlink",
    "usr/bin",
    "/bin",
    "--proc",
    "/proc",
    "--dev",
    "/dev",
    "--tmpfs",
    "/tmp",
    "--tmpfs",
    "/run",
    ...[
      "/etc/resolv.conf",
      "/etc/nsswitch.conf",
      "/etc/hosts",
      "/etc/pki",
      "/etc/crypto-policies",
      "/etc/ssl",
      "/etc/os-release",
    ].flatMap((p) => (existsSync(p) ? ["--ro-bind", p, p] : [])),
    "--ro-bind",
    file,
    "/tools/" + cmd,
    ...(test ? [] : ["--ro-bind", node, "/tools/node"]),
    "--bind",
    home,
    "/profile",
    write ? "--bind" : "--ro-bind",
    work,
    "/work",
    "--chdir",
    "/work",
    "--",
    "/tools/" + cmd,
    ...params,
  ];
  const p = spawn("/usr/bin/bwrap", args, {
    env,
    stdio: ["pipe", "pipe", "pipe"],
    timeout,
    killSignal: "SIGKILL",
  });
  p.stdin.on("error", () => {});
  return p;
}
export function execute(
  p,
  { input = "", onChunk, onLine, interactive = false } = {},
) {
  let log = "",
    out = "",
    size = 0;
  return new Promise((ok, bad) => {
    const add = (s, err) => {
      size += s.length;
      if (size > 9000000) {
        p.kill("SIGKILL");
        return;
      }
      if (err) log = (log + s).slice(-4096);
      else out = (out + s).slice(-1000000);
      onChunk?.(s);
    };
    p.stdout.setEncoding("utf8");
    p.stderr.setEncoding("utf8");
    p.stderr.on("data", (s) => add(s, true));
    p.stdout.on("data", (s) => add(s, false));
    if (onLine)
      createInterface({ input: p.stdout }).on("line", (l) => {
        try {
          onLine(JSON.parse(l));
        } catch {}
      });
    p.on("error", () =>
      bad(Error("Không khởi động được môi trường tách biệt.")),
    );
    p.on("close", (code) => ok({ code, log, out }));
    if (!interactive) p.stdin.end(input);
  });
}
export async function cloudLimits(opts) {
  const { id } = opts;
  if (id === "antigravity") {
    const { out } = await execute(
      box({ ...opts, params: ["usage", "--json"], timeout: 20000 }),
    );
    return agyLimits(JSON.parse(out));
  }
  if (id !== "codex") return [];
  const p = box({ ...opts, params: ["app-server"], timeout: 22000 });
  const send = (x) =>
    p.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...x }) + "\n");
  let limits = [];
  const done = execute(p, {
    interactive: true,
    onLine: (e) => {
      if (e.id === 1) {
        send({ method: "initialized" });
        send({ id: 2, method: "account/rateLimits/read" });
      }
      if (e.id === 2) {
        limits = codexLimits(e.result);
        p.stdin.end();
      }
    },
  });
  send({
    method: "initialize",
    id: 1,
    params: { clientInfo: { name: "memory_hub", version: "2.0.0" } },
  });
  await done;
  return limits;
}
export async function perform(opts, job, prompt) {
  const { id, write, key } = opts;
  const cmd =
    id === "codex"
      ? [
          "exec",
          "--json",
          "--no-subagents",
          "--ephemeral",
          "--skip-git-repo-check",
          "--sandbox",
          write ? "workspace-write" : "read-only",
          "-",
        ]
      : id === "claudecode"
        ? [
            "-p",
            "--verbose",
            "--output-format",
            "stream-json",
            "--permission-mode",
            "plan",
            "--max-turns",
            "6",
            "--setting-sources",
            "user",
            "--disallowedTools",
            "Bash,Write,Edit,Agent,WebFetch,WebSearch",
          ]
        : id === "antigravity"
          ? [
              "--input-format",
              "stream-json",
              "--output-format",
              "stream-json",
              "--mode",
              "plan",
              "--sandbox",
              "--print-timeout",
              "5m",
            ]
          : ["--test", "--test-reporter=tap"];
  if (id === "gemini") {
    job.abort = new AbortController();
    const r = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent",
      {
        method: "POST",
        headers: { "x-goog-api-key": key, "content-type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        signal: AbortSignal.any([
          job.abort.signal,
          AbortSignal.timeout(120000),
        ]),
      },
    );
    if (r.status === 429) throw Error("QUOTA");
    const v = await r.json();
    const text = v.candidates?.[0]?.content?.parts
      ?.filter((p) => !p.thought)
      .map((p) => p.text)
      .join("\n");
    guard(text, "Gemini không trả kết quả. Kiểm tra quyền và model.");
    return { text: clean(text), usage: tokens(id, v.usageMetadata) };
  }
  const p = (job.child = box({ ...opts, params: cmd }));
  let text = "",
    partial = "",
    usage,
    done = false,
    problem = "";
  const { code, log, out } = await execute(p, {
    input:
      id === "test"
        ? ""
        : id === "antigravity"
          ? JSON.stringify({ event: "user", message: { content: prompt } }) +
            "\n"
          : prompt,
    onLine: (e) => {
      const v = parseEvent(id, e);
      if (v.step) {
        job.step = clean(v.step).slice(0, 110);
        job.steps.push(job.step);
        if (job.steps.length > 60) job.steps.shift();
      }
      if (v.delta) {
        partial += v.delta;
        job.partial = clean(partial).slice(-3000);
      }
      if (v.usage) usage = tokens(id, v.usage);
      if (v.answer) text = v.answer;
      if (v.done) done = true;
      if (v.problem) problem = String(v.problem);
    },
  });
  if (id === "test") {
    const passed = Number(out.match(/^# pass (\d+)/m)?.[1] || 0),
      failed = Number(out.match(/^# fail (\d+)/m)?.[1] || 0);
    return {
      text: clean(out).slice(-24000) || "Không có kết quả kiểm thử.",
      ok: code === 0 && passed > 0 && !failed,
      report: { passed, failed, exit: code },
    };
  }
  if (code !== 0 || !done || !(text || partial)) {
    if (
      /(?:quota|rate.limit|usage limit|429\b|resource.exhausted)/i.test(
        problem + " " + log,
      )
    )
      throw Error("QUOTA");
    if (/login|unauthorized|authenticat|401\b/i.test(problem + " " + log))
      throw Error("Phiên không hợp lệ. Đăng nhập lại AI.");
    throw Error(
      "CLI trên VPS chưa trả kết quả hoàn chỉnh. Kiểm tra tài khoản, kết nối và quyền.",
    );
  }
  return { text: clean(text || partial).slice(0, 400000), usage };
}
