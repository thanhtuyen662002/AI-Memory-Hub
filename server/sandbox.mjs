import { spawn } from "node:child_process";
import { basename, join } from "node:path";
import {
  mkdirSync,
  writeFileSync,
  existsSync,
  realpathSync,
  lstatSync,
} from "node:fs";
import { createInterface } from "node:readline";
import { names, current, helpersOf } from "./arm.mjs";
import { guard } from "./files.mjs";
import { parseEvent } from "../agent/runner.mjs";
import { preferences, modelArgs, reportedModel } from "../agent/models.mjs";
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
  verifying = false,
  accessToken,
  params,
  timeout = 360000,
}) {
  const test = id === "test";
  const file = test ? node : join(bin, id, current(bin, id), names[id]);
  guard(existsSync(file), "Hãy cài CLI trên Oracle trước.");
  const ephemeral = verifying || accessToken !== undefined;
  guard(!ephemeral || (id === "codex" && !key));
  if (!ephemeral) mkdirSync(home, { recursive: true, mode: 0o700 });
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
    if (!ephemeral) mkdirSync(join(home, ".codex"), { recursive: true });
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
    ...(test ? [] : helpersOf(bin, id).flatMap((f) => ["--ro-bind", f, "/tools/" + basename(f)])),
    ...(ephemeral ? ["--tmpfs","/profile","--dir","/profile/.codex"] : ["--bind",home,"/profile"]),
    ...(verifying ? ["--dir","/work"] : [write ? "--bind" : "--ro-bind",work,"/work"]),
    ...(accessToken ? ["--file","3","/run/codex-input"] : []),
    "--chdir",
    "/work",
    "--",
    // Only the isolated CLI receives the credential. Never pass it on argv
    // or to the outer bwrap process. Consume the private tmpfs file before exec.
    ...(accessToken ? ["/bin/sh","-ec",
      'IFS= read -r CODEX_ACCESS_TOKEN < /run/codex-input; rm /run/codex-input; export CODEX_ACCESS_TOKEN; exec "$@"',
      "codex-entry"] : []),
    "/tools/" + cmd,
    ...(accessToken ? ["-c",'shell_environment_policy.inherit="core"',
      "-c",'shell_environment_policy.exclude=["CODEX_ACCESS_TOKEN"]',"--disable","shell_snapshot"] : []),
    ...params,
  ];
  const p = spawn("/usr/bin/bwrap", args, {
    env,
    stdio: accessToken ? ["pipe","pipe","pipe","pipe"] : ["pipe","pipe","pipe"],
    timeout,
    killSignal: "SIGKILL",
  });
  p.stdin.on("error", () => {});
  if (accessToken) {
    p.stdio[3].on("error",()=>{});
    p.stdio[3].end(accessToken+"\n");
  }
  return p;
}
export function testReport(out, code) {
  const count = key => Number([...out.matchAll(new RegExp("^# "+key+" (\\d+)\\s*$","gm"))].at(-1)?.[1] ?? -1);
  const passed=count("pass"), failed=count("fail");
  const complete=count("tests")===passed && passed>0 && failed===0 &&
    ["cancelled","skipped","todo"].every(k=>count(k)===0);
  return {
    text: clean(out).slice(-24000) || "Không có kết quả kiểm thử.",
    ok: code===0 && passed>0 && failed===0,
    report: { passed, failed, exit: code, complete },
  };
}

export function execute(
  p,
  { input = "", onChunk, onLine, interactive = false, meter = { size: 0 } } = {},
) {
  let log = "",
    out = "";
  return new Promise((ok, bad) => {
    const add = (s, err) => {
      meter.size += s.length;
      if (meter.size > 9000000) {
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
export class TokenRejected extends Error {
  constructor() {
    super("OpenAI từ chối truy cập. Kiểm tra quyền Codex Local hoặc thay token trong Trung tâm Hybrid → Tài khoản AI.");
  }
}
export function tokenRejected(message) {
  return /\b(?:401|403)\b|unauthorized|forbidden|(?:invalid|revoked|expired) (?:access )?token|(?:access )?token (?:is )?(?:expired|revoked|invalid)/i.test(message);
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
  let limits = [], rejected = false;
  const done = execute(p, {
    interactive: true,
    onLine: (e) => {
      if (e.id === 1) {
        send({ method: "initialized" });
        send({ id: 2, method: "account/rateLimits/read" });
      }
      if (e.id === 2) {
        rejected = tokenRejected(e.error?.message || "");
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
  const {log} = await done;
  if (opts.accessToken && !limits.length && (rejected || tokenRejected(log)))
    throw new TokenRejected();
  return limits;
}
export async function perform(opts, job, prompt) {
  const { id, write, key } = opts;
  const models = preferences(opts.models);
  const flags = modelArgs(id, models);
  const cmd =
    id === "codex"
      ? [
          "exec",
          ...flags,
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
            ...flags,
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
              ...flags,
              ...(job.structured ? ["--no-server", "--disable-slash-commands"] : []),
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
      "https://generativelanguage.googleapis.com/v1beta/models/" +
        (models.gemini?.model || "gemini-3.5-flash") + ":generateContent",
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
    return { text: clean(text), usage: tokens(id, v.usageMetadata), reported: reportedModel(id, v) };
  }
  const p = (job.child = box({ ...opts, params: cmd }));
  let text = "",
    reported,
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
      reported = reportedModel(id, e) || reported;
      const v = parseEvent(id, e);
      if (v.step) {
        job.step = clean(v.step).slice(0, 110);
        job.steps.push(job.step);
        if (job.steps.length > 60) job.steps.shift();
      }
      // Kept in the service log only, with secrets hidden and on one line.
      if (v.note)
        console.warn(
          "CLI notice",
          id,
          clean(v.note).replace(/[\s\p{Cc}]+/gu, " ").slice(0, 300),
        );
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
    return testReport(out, code);
  }
  if (code !== 0 || !done || !(text || partial)) {
    if (opts.accessToken && tokenRejected(problem+" "+log)) throw new TokenRejected();
    if (
      /(?:quota|rate.limit|usage limit|429\b|resource.exhausted)/i.test(
        problem + " " + log,
      )
    )
      throw Error("QUOTA");
    if (/login|unauthorized|authenticat|401\b/i.test(problem + " " + log))
      throw Error("Phiên không hợp lệ. Đăng nhập lại AI.");
    if(job.structured) {
      const detail=problem+" "+log;
      const reason=/unavailable|overloaded|capacity|50[234]\b/i.test(detail) ? "Nhà cung cấp đang bận."
        : /timeout|timed out|connection|network|ECONN/i.test(detail) ? "Kết nối bị gián đoạn."
        : code===null ? "Phiên đã dừng." : "Thiếu kết quả hoàn chỉnh.";
      throw Error(id+" · "+reason+" Chưa lưu bản nháp.");
    }
    throw Error(
      "CLI trên VPS chưa trả kết quả hoàn chỉnh. Kiểm tra tài khoản, kết nối và quyền.",
    );
  }
  return { text: clean(text || partial).slice(0, 400000), usage, reported };
}
