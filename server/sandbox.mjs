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
import { agyPlan, restrictedWriter, readerMode, requireRight } from "../agent/permissions.mjs";
import { parseEvent } from "../agent/runner.mjs";
import { preferences, modelArgs, reportedModel } from "../agent/models.mjs";
import { tokens, codexLimits, agyLimits } from "../agent/meter.mjs";
import { clean } from "../agent/log.mjs";
const node = "/opt/ai-memory-hub/node/bin/node";
// What must not leave memory travels beside the masked result: the reply as the
// AI wrote it, or the list of tests. A spread keeps it and JSON drops it, so it
// never reaches a poll, a file or the history.
export const RAW = Symbol("raw");
// One AI turn. A second limit ends the program when it does not end itself.
export const TURN = 480000;
const wrong = (kind, text, more) => Object.assign(Error(text), { kind, ...more });
// `kind` says what helps: another account for quota and login, one more try for
// busy, lost and empty, another model for model.
export function failure(text, { code = "", token = false } = {}) {
  const is = (codes, words) => codes.test(code) || words.test(text);
  if (is(/usageLimit|SpendLimit|sessionBudget/, /quota|usage.?limit|resource.?exhausted|credit balance/i)) return wrong("quota", "QUOTA");
  if (token && (code === "unauthorized" || tokenRejected(text))) return new TokenRejected();
  if (is(/^unauthorized$/, /\b401\b|unauthorized|authenticat|\blogin\b|\blog in (?:again|to)|logged in|api key not valid/i))
    return wrong("login", "Phiên không hợp lệ. Đăng nhập lại AI.");
  if (is(/^modelNotFound$/, /model\b[^.]*\bnot (?:supported|found|available)|unsupported model/i))
    return wrong("model", "Model không dùng được với tài khoản này.");
  if (code === "contextWindowExceeded") return wrong("lost", "Nội dung quá dài với model này. Hãy chia nhỏ yêu cầu.");
  if (is(/rateLimit|Overloaded|Capacity/, /rate.?limit|too many requests|\b(?:429|50[234]|529)\b|overloaded|unavailable|at capacity/i))
    return wrong("busy", "Nhà cung cấp đang bận.");
  if (is(/Disconnected|ConnectionFailed|FailedAttempts/, /time ?out|timed out|connection|network|ECONN|disconnected/i))
    return wrong("lost", "Kết nối với AI bị gián đoạn.");
}
export const empty = () => wrong("empty", "AI không trả lời.");
export const late = () => wrong("lost", "AI chưa trả lời kịp trong 8 phút.", { late: true });
// What may be shown while an answer is being written: masked as a whole, without
// the request to the Hub as server/reply.mjs knows it, and without a last long
// word, which may be half a key.
export function shown(text) {
  let end = text.length;
  while (end && !/\s/.test(text[end - 1])) end--;
  return clean(text.length - end < 8 ? text : text.slice(0, end))
    .split(/^[ \t]*```(?:hub\b|(?:json)?[ \t]*\r?\n\s*\{\s*(?:"title"\s*:\s*"(?:[^"\\]|\\.)*"\s*,\s*)?(?:"(?:send|spawn|edit|remember)"\s*:\s*(?:[[{]|(?![^]))|(?![^])))|```hub[ \t]*\r?\n/m)[0]
    .replace(/\n?[ \t]*`{1,3}(?:hu?)?$/, "").trimEnd();
}
// Masking reads the whole text each time, so it runs only a few times a second.
export function painter(draw) {
  let timer;
  return {
    ask: () => { timer ||= setTimeout(() => { timer = undefined; draw(); }, 120); },
    stop: () => { clearTimeout(timer); timer = undefined; },
  };
}
// Antigravity asks for a Google account, unless its settings name the key.
export function byKey(home) {
  if (existsSync(join(home, ".gemini"))) return;
  const d = join(home, ".gemini", "antigravity-cli");
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, "settings.json"), JSON.stringify({ modelProvider: "gemini" }), { flag: "wx" });
}
// What Codex runs by itself never sees the token.
export const unseen = ["-c", 'shell_environment_policy.inherit="core"', "-c", 'shell_environment_policy.exclude=["CODEX_ACCESS_TOKEN"]', "--disable", "shell_snapshot"];
export function box({
  project, operation,
  bin,
  home,
  work,
  id,
  key,
  verifying = false,
  accessToken,
  params,
  timeout = 360000,
}) {
  const service = operation==="login" || operation==="limits";
  const action = service ? "account" : operation==="test" ? "vpsTest" : operation==="cli" ? "read" : undefined;
  requireRight({project:service ? "account" : project, machine:"vps", ai:id, action});
  const test = id === "test";
  const file = test ? node : join(bin, id, current(bin, id), names[id]);
  guard(existsSync(file), "VPS chưa cài chương trình của AI này. Quản trị viên cài trên web, trong Cài đặt → Máy chủ.");
  const ephemeral = verifying || accessToken !== undefined;
  guard(!ephemeral || (id === "codex" && !key));
  if (!ephemeral) mkdirSync(home, { recursive: true, mode: 0o700 });
  if (id === "antigravity" && key) byKey(home);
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
    ...(verifying ? ["--dir","/work"] : ["--ro-bind",work,"/work"]),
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
    ...(accessToken ? unseen : []),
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
// The usual TAP text, then one line with every test: TAP does not say which file
// a passing test is in, and a comparison with an earlier run needs that.
const reporter = `import { tap } from "node:test/reporters";
import { relative } from "node:path";
import { inspect } from "node:util";
export default async function* (source) {
  const tests = [], names = [], said = {};
  const path = (f) => f ? relative(process.cwd(), f).replaceAll("\\\\", "/") : "";
  async function* watch() {
    for await (const e of source) {
      const d = e.data;
      if (e.type === "test:start") names[d.nesting] = d.name;
      if (e.type === "test:stderr") said[path(d.file)] = ((said[path(d.file)] || "") + d.message).slice(0, 9000);
      // A group of tests has no result of its own, unless it breaks by itself.
      const group = d.details?.type === "suite" && (e.type === "test:pass" || d.details.error?.failureType === "subtestsFailed");
      if ((e.type === "test:pass" || e.type === "test:fail") && !group) {
        const error = d.details?.error, cause = error?.cause ?? error, own = Object(cause) === cause;
        // A file that does not load fails with "test failed". Its own output says why.
        const load = error?.message === "test failed" && said[path(d.file)]?.match(/^\\S*:\\d+$|^\\w*Error\\b.*(?:\\n(?! +at |Require stack).+){0,2}/gm)?.slice(0, 2).join("\\n");
        const value = (k) => own && k in cause && { [k]: inspect(cause[k], { depth: 4 }).slice(0, 200) };
        tests.push({
          file: path(d.file), line: d.line, name: [...names.slice(0, d.nesting), d.name].join(" › ").replaceAll("\\\\", "/"),
          state: d.skip !== undefined ? "skip" : d.todo !== undefined ? "todo" : e.type === "test:pass" ? "pass" : "fail",
          ...(e.type === "test:fail" && d.todo === undefined && error?.failureType !== "subtestsFailed" && {
            error: (load || String(own ? cause.message : cause)).slice(0, 500),
            ...value("expected"), ...value("actual"),
          }),
        });
      }
      yield e;
    }
  }
  yield* tap(watch());
  yield "hub: " + JSON.stringify(tests) + "\\n";
}`;
// A test that never ends costs the others nothing.
export const reporterUrl = "data:text/javascript," + encodeURIComponent(reporter);
export const testArgs = ["--test", "--test-timeout=120000", "--test-reporter=" + reporterUrl];
// For a file that leaves something open: it ends with its last known test. A test
// that comes after an `await` may go unseen then, so this is only the second try.
export const endArgs = [...testArgs, "--test-force-exit"];
// `report.failures` names what failed and where. `[RAW]` lists every test as
// {file, line, name, state}, undefined when the run did not reach its end.
export function testReport(out, code) {
  // The Hub's line is the last one, and what a test prints has a "# " in front.
  // Without it the run was cut off, and the totals may be the words of a test.
  const at = out.lastIndexOf("\nhub: ");
  let tests;
  try { tests = at >= 0 && [0, 1].includes(code) ? JSON.parse(out.slice(at + 6)) : undefined; } catch {}
  if (tests) out = out.slice(0, at + 1);
  const count = key => tests ? Number([...out.matchAll(new RegExp("^# "+key+" (\\d+)\\s*$","gm"))].at(-1)?.[1] ?? -1) : -1;
  const passed=count("pass"), failed=count("fail");
  const complete=count("tests")===passed && passed>0 && failed===0 &&
    ["cancelled","skipped","todo"].every(k=>count(k)===0);
  return {
    text: clean(out).slice(-24000) || "Không có kết quả kiểm thử.",
    ok: code===0 && passed>0 && failed===0,
    report: {
      passed, failed, exit: code, complete,
      ...(tests && { failures: tests.filter((t) => t.error !== undefined).slice(0, 12).map(({ state, ...t }) =>
        ({ ...t, error: clean(t.error), ...(t.expected && { expected: clean(t.expected) }), ...(t.actual && { actual: clean(t.actual) }) })) }),
    },
    [RAW]: tests?.map(({ file, line, name, state, error }) => ({ file, line, name, state, ...(error !== undefined && { error: clean(error) }) })),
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
      bad(wrong("lost", "Không khởi động được môi trường tách biệt.")),
    );
    p.on("close", (code) => ok({ code, log, out }));
    if (!interactive) p.stdin.end(input);
  });
}
export class TokenRejected extends Error {
  kind = "login";
  constructor() {
    super("OpenAI từ chối truy cập. Kiểm tra quyền Codex Local hoặc thay token trong Cài đặt → Tài khoản AI.");
  }
}
export function tokenRejected(message) {
  return /\b(?:401|403)\b|unauthorized|forbidden|(?:invalid|revoked|expired) (?:access )?token|(?:access )?token (?:is )?(?:expired|revoked|invalid)/i.test(message);
}
export async function cloudLimits(opts, launch = box) {
  const { id } = opts;
  if (id === "antigravity") {
    const { out } = await execute(
      launch({ ...opts, operation:"limits", params: ["usage", "--json"], timeout: 20000 }),
    );
    return agyLimits(JSON.parse(out));
  }
  if (id !== "codex") return [];
  const p = launch({ ...opts, operation:"limits", params: ["app-server"], timeout: 22000 });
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
async function gemini({ key }, job, prompt, model, draw) {
  job.abort = new AbortController();
  let text = "", rest = "", cut = false, usage, reported;
  const read = (line) => {
    if (!line.startsWith("data:")) return;
    const v = JSON.parse(line.slice(5)), part = v.candidates?.[0];
    if (v.error) throw failure(v.error.code + " " + v.error.message) || empty();
    text += (part?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("");
    cut ||= part?.finishReason === "MAX_TOKENS";
    usage = tokens("gemini", v.usageMetadata) || usage;
    reported = reportedModel("gemini", v) || reported;
    draw(text);
  };
  try {
    const r = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":streamGenerateContent?alt=sse",
      {
        method: "POST",
        headers: { "x-goog-api-key": key, "content-type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        signal: AbortSignal.any([job.abort.signal, AbortSignal.timeout(TURN)]),
      },
    );
    if (!r.ok) throw failure(r.status + " " + (await r.text()).slice(0, 2000), { code: [401, 403].includes(r.status) ? "unauthorized" : "" }) ||
      wrong("lost", "Gemini không trả kết quả. Kiểm tra quyền và model.");
    const decoder = new TextDecoder();
    for await (const chunk of r.body) {
      const lines = (rest + decoder.decode(chunk, { stream: true })).split(/\r?\n/);
      rest = lines.pop();
      lines.forEach(read);
    }
    read(rest);
  } catch (e) {
    if (e.kind) throw e;
    if (!text || !job.whole) throw e.name === "TimeoutError" ? late() : wrong("lost", "Kết nối với AI bị gián đoạn.");
    cut = true;
  }
  if (!text) throw empty();
  if (cut && !job.whole) throw wrong("lost", "AI dừng giữa chừng.");
  return { text: clean(text), usage, reported, ...(cut && { cut }), [RAW]: text };
}
// The name of the session a program works in, and how much of its room is used.
export function follow(id, e, session, tell) {
  const name = id === "claudecode" ? e.session_id : e.conversation_id || e.result?.conversation_id;
  if (!session.id && typeof name === "string" && /^[\w-]{8,64}$/.test(name) && !(e.type === "result" && e.is_error) && e.result?.status !== "ERROR") tell?.((session.id = name));
  if (id === "claudecode") {
    const u = e.type === "assistant" && !e.parent_tool_use_id && e.message?.usage;
    if (u) session.used = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.output_tokens || 0);
    const room = Math.max(0, ...Object.values(e.modelUsage || {}).map((m) => m.contextWindow || 0));
    if (room && session.used) session.full = session.used / room;
  } else {
    // Antigravity only gives the sum of all its calls. The last one is larger than the middle.
    if (e.step_update?.state === "DONE" && e.step_update.step_type !== "user_input") session.calls++;
    const u = e.event === "result" && e.result?.usage;
    if (u) session.full = (1.5 * ((u.input_tokens || 0) + (u.cache_read_tokens || 0))) / Math.max(1, session.calls) / 1e6;
  }
}
// `job.whole`: a room shows all of the text and keeps what was written when time
// runs out. A draft needs a complete reply, so there half an answer is an error.
export async function perform(opts, job, prompt, launch = box) {
  const { id } = opts;
  const models = preferences(opts.models);
  const flags = modelArgs(id, models);
  const mode = id === "test" ? undefined : readerMode(opts);
  const cmd =
    id === "codex"
      ? [
          "exec",
          ...flags,
          "--json",
          ...(typeof opts.web==="boolean"?["-c",opts.web?'web_search="live"':'web_search="disabled"']:[]),
          "--no-subagents",
          "--ephemeral",
          "--skip-git-repo-check",
          "--sandbox",
          mode,
          "-",
        ]
      : id === "claudecode"
        ? [
            "-p",
            ...flags,
            "--verbose",
            "--output-format",
            "stream-json",
            "--include-partial-messages",
            ...(opts.hubTools ? restrictedWriter(id) : ["--permission-mode",mode]),
            "--max-turns",
            "20",
            ...(opts.resume ? ["--resume", opts.resume.id] : []),
            "--setting-sources",
            "user",
            "--disallowedTools",
            ...(opts.web===true && !opts.hubTools ? ["Bash,Write,Edit,Agent,WebFetch","--allowedTools","WebSearch"] : ["Bash,Write,Edit,Agent,WebFetch,WebSearch"]),
          ]
        : id === "antigravity"
          ? [
              ...flags,
              // With its shared server it often stops without an answer.
              "--no-server",
              "--input-format",
              "stream-json",
              "--output-format",
              "stream-json",
              ...agyPlan,
              "--print-timeout",
              opts.budget?.mode==="long"?"480m":"8m",
              ...(opts.resume ? ["--conversation", opts.resume.id] : []),
            ]
          : opts.force ? endArgs : testArgs;
  let text = "",
    reported,
    partial = "",
    usage,
    done = false,
    problem = "";
  const session = { calls: 0 };
  const paint = painter(() => { job.partial = job.whole ? shown(partial) : clean(partial).slice(-3000); });
  const draw = (t) => {
    if (t) job.wrote ||= Date.now();
    partial = t;
    paint.ask();
  };
  if (id === "gemini") return gemini(opts, job, prompt, models.gemini?.model || "gemini-3.5-flash", draw).finally(paint.stop);
  const began = Date.now();
  if(opts.budget && opts.budget.left()<=0)throw wrong("lost","Đã hết thời gian của việc.");
  const p = (job.child = launch({ ...opts, operation: id === "test" ? "test" : "cli", params: cmd, ...(id !== "test" && { timeout: Math.max(1,opts.budget?.left() ?? TURN + 30000) }) }));
  if(opts.budget){opts.budget.touch();p.stdout.on("data",opts.budget.touch);p.stderr.on("data",opts.budget.touch);}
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
      if (opts.keep) follow(id, e, session, opts.onSession);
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
      // Claude also talks between its steps. Only its last message is the answer.
      if (e.event?.type === "message_start") partial = "";
      if (v.delta) draw(partial + v.delta);
      if (v.usage) usage = tokens(id, v.usage);
      if (v.answer) text = v.answer;
      if (v.done) done = true;
      if (v.problem) problem = String(v.problem);
    },
  });
  paint.stop();
  if (id === "test") {
    return testReport(out, code);
  }
  const said = (text || partial).slice(0, 400000), whole = code === 0 && done && said;
  if (!whole) {
    const token = opts.accessToken !== undefined, warned = failure(log, { token });
    // The provider's own words come first. The program's log is full of warnings,
    // so after a normal end without a word it only counts when it names the account.
    const silent = code === 0 && !said && !problem && !["quota", "login", "model"].includes(warned?.kind);
    if (silent) console.warn("CLI notice", id, "ended without an answer.", clean(log).replace(/[\s\p{Cc}]+/gu, " ").slice(-300));
    const error = /print.?timeout|deadline/i.test(problem) || (code === null && Date.now() - began >= TURN) ||
      // Antigravity ends as usual when its time is over, and says so only in a file of its own.
      (silent && id === "antigravity" && !opts.budget && Date.now() - began >= TURN - 5000) ? late()
      : silent ? empty() : failure(problem, { token }) || warned || wrong("lost", "AI dừng giữa chừng.");
    if (!job.whole || !said || !["lost", "busy"].includes(error.kind)) throw error;
  }
  return { text: clean(said), usage, reported, ...(session.id && { session }), ...(!whole && { cut: true }), [RAW]: said };
}
