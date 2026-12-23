import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { deskEnv } from "../agent/desk-box.mjs";

export const shell = join(process.env.SystemRoot || "", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
const quote = (s) => '"' + s.replace(/(\\*)"/g, '$1$1\\"').replace(/\\+$/, "$&$&") + '"';
export function environment(home, id) {
  const env = deskEnv({ home, id, apart: true });
  for (const k of Object.keys(env))
    if (/^(username|userdomain|psmodulepath|path)$/i.test(k)) delete env[k];
  env.PATH = [dirname(process.execPath), dirname(shell), join(process.env.SystemRoot || "", "System32")].join(";");
  env.AGY_CLI_FORCE_FILE_TOKEN_STORAGE = "1";
  env.CODEX_HOME = join(home, ".codex");
  for (const dir of [env.TEMP, env.APPDATA, env.LOCALAPPDATA, env.CODEX_HOME, env.CLAUDE_CONFIG_DIR])
    if (dir) mkdirSync(dir, { recursive: true });
  return env;
}

// Only commands supplied by this module's callers, never strings from an AI.
export function run(file, args, { cwd, env, signal, input = "", event, help, slow, timeout = 20000 }) {
  if (!file) return Promise.reject(Error("missing"));
  if (signal?.aborted) return Promise.reject(Error("stop"));
  if (process.platform === "win32") {
    env = { ...env, HUB_PROBE_PROGRAM: file, HUB_PROBE_ARGS: args.map(quote).join(" ") };
    file = shell;
    env.HUB_PROBE_PARENT = String(process.pid);
    args = ["-NoProfile", "-NonInteractive", "-Command",
      "& ([scriptblock]::Create([IO.File]::ReadAllText($env:HUB_PROBE_WRAPPER)))"];
    env.HUB_PROBE_WRAPPER = join(import.meta.dirname, "probe-job.ps1");
  }
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { cwd, env, windowsHide: true });
    let closeTimer, delayed = false, stderr = "", out = "", bytes = 0, problem, ended = false, warning = "";
    function stop(why) {
      problem ||= why;
      child.kill("SIGKILL");
    }
    const cancel = () => stop("stop");
    signal?.addEventListener("abort", cancel, { once: true });
    const timer = setTimeout(() => stop("timeout"), timeout);
    function cleanup() {
      clearTimeout(timer);
      clearTimeout(closeTimer);
      signal?.removeEventListener("abort", cancel);
    }
    child.once("error", () => {
      cleanup();
      reject(Error(problem || "launch"));
    });
    child.stdin.on("error", () => {});
    child.stderr.on("data", (chunk) => {
      if ((bytes += chunk.length) > 16e6) stop("size");
      if (help) stderr += chunk.toString();
      warning += chunk.toString();
      if (warning.includes("--mode plan has no effect")) stop("flags");
      warning = warning.slice(-64);
    });
    function send(msg) {
      if (ended) return;
      if (msg === null) {
        ended = true;
        child.stdin.end();
        if (slow) {
          clearTimeout(timer);
          closeTimer = setTimeout(() => {
            delayed = true;
            child.kill("SIGKILL");
          }, 1200);
        }
      } else child.stdin.write(JSON.stringify(msg) + "\n");
    }
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      if (ended && slow) return;
      if (problem || (bytes += Buffer.byteLength(chunk)) > 16e6) return stop("size");
      out += chunk;
      if (!event) return;
      let i;
      while (!(ended && slow) && (i = out.indexOf("\n")) >= 0) {
        const line = out.slice(0, i).trim();
        out = out.slice(i + 1);
        if (!line) continue;
        try { event(JSON.parse(line), send); }
        catch { return stop("protocol"); }
      }
    });
    child.once("close", (code) => {
      cleanup();
      if (!problem && ended && slow) {
        if (delayed || code !== 0 || out.trim()) slow();
        resolve("");
      } else if (problem || code !== 0 || (event && out.trim()))
        reject(Error(problem || (process.platform === "win32" && code === 125 ? "launch" :
          process.platform === "win32" && code === 124 ? "timeout" : code ? "exit" : "protocol")));
      else resolve((out + "\n" + stderr).trim());
    });
    if (typeof input === "function") input(send);
    else child.stdin.end(input);
  });
}

export async function rpc(start, args, requests, options = {}) {
  const results = [], queue = [["initialize", { capabilities: { experimentalApi: true }, clientInfo: { name: "hub_probe", version: "1.0.0" } }], ...requests];
  let step = 0, failure;
  function next(send) {
    if (step === queue.length) return send(null);
    const [method, params] = queue[step];
    send({ jsonrpc: "2.0", id: step + 1, method, params });
  }
  await start(args, {
    input: next, slow: options.slow || (() => {}),
    timeout: options.timeout || 90000,
    event(e, send) {
      if (e.method && e.id !== undefined) {
        if (/requestApproval$/i.test(e.method)) options.approval?.();
        send({ jsonrpc: "2.0", id: e.id, error: { code: -32601, message: "Denied" } });
        return;
      }
      if (e.method) return options.notify?.(e, send);
      if (e.id !== step + 1 || !queue[step]) throw Error();
      const [method] = queue[step++];
      if (e.error) {
        const code = Number.isSafeInteger(e.error.code) ? "rpc:" + e.error.code : "refused";
        if (method !== "command/exec") {
          failure = Error(code);
          return send(null);
        }
        results.push({ error: code });
        options.command?.({ error: code });
      } else {
        if (!e.result || typeof e.result !== "object" || Array.isArray(e.result)) throw Error();
        if (method === "initialize") send({ jsonrpc: "2.0", method: "initialized" });
        else results.push(e.result);
        if (method === "command/exec") options.command?.(e.result);
        if (options.pause?.(method, e.result, queue)) return;
      }
      next(send);
    },
  }).catch(e => {
    throw failure && e.message !== "stop" ? failure : e;
  });
  if (failure) throw failure;
  if (step !== queue.length) throw Error("protocol");
  return results;
}
