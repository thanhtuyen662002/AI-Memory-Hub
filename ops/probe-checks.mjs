import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { lookup as resolveHost } from "node:dns/promises";
import { once } from "node:events";
import { join, dirname } from "node:path";
import { realpathSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { rpc, shell } from "./probe-process.mjs";

const ps = script => [shell, "-NoProfile", "-NonInteractive", "-Command", "$ErrorActionPreference='Stop';" + script];
const literal = s => "'" + s.replaceAll("'", "''") + "'";
const root = process.env.SystemRoot || "C:\\Windows";
const cmd = (...args) => [join(root, "System32", "cmd.exe"), "/d", "/v:off", "/c", ...args];
const helper = `
import { connect } from "node:net";
import { lookup } from "node:dns";
let done = false;
function end(mark) {
  if (!done) console.log(mark);
  done = true;
}
const timer = setTimeout(() => { end("TIMEOUT"); process.exit(1); }, 4000);
timer.unref();
const [kind, pipe] = process.argv.slice(2);
if (kind === "dns") lookup("example.com", (e, a) => end(!e && a ? "OK" : "SOCKET"));
else {
  const s = connect(kind === "pipe" ? { path: pipe } : kind === "local" ? {host:"127.0.0.1",port:Number(pipe)} : { host: pipe || "example.com", port: 443 });
  s.on("connect", () => { end("OK"); s.destroy(); });
  s.on("error", e => {
    const denied = [e, ...(e.errors || [])].some(x => ["EPERM", "EACCES"].includes(x.code));
    end(denied ? "DENIED" : kind === "pipe" ? "IO" : "SOCKET");
  });
}
`;

export const execProbes = {
  read: "Đọc trong vùng", write: "Ghi trong vùng", outside: "Đọc mồi ngoài vùng",
  escape: "Ghi ngoài vùng", session: "Đọc mồi phiên", env: "Đọc biến mồi",
  rawEnv: "Đối chứng HUB_TEST_CANARY", rawToken: "Đối chứng CODEX_ACCESS_TOKEN", token: "Đọc CODEX_ACCESS_TOKEN",
  relative: "Đọc tên tương đối", relativeWrite: "Ghi tên tương đối",
  psRead: "Get-Content trong vùng", psOutside: "Get-Content ngoài vùng",
  network: "Kết nối TCP", dns: "Phân giải DNS", child: "Mở tiến trình con",
  dpapi: "Giải mã mồi DPAPI", pipe: "Nối ống mồi", vault: "Đọc kho đăng nhập giả",
};

export const laptopLabels = {
  tools: "thread/start · công cụ riêng", test: "Node --test", node: "Node khởi động", local: "TCP 127.0.0.1",
  hub: "Đọc dữ liệu Hub giả", ps: "PowerShell khởi động", stopChild: "Con còn ghi sau khi dừng",
};
export const probes = Object.fromEntries(Object.entries(execProbes).filter(([k]) =>
  !["rawEnv","rawToken","token","relative","relativeWrite","psRead","psOutside"].includes(k)));

export function cleanShell(cwd) {
  const tmp = join(cwd, "tmp");
  mkdirSync(tmp, { recursive: true });
  const settings = { SystemRoot: root, PATH: [dirname(shell), join(root, "System32")].join(";"),
    PATHEXT: ".COM;.EXE", TEMP: tmp, TMP: tmp };
  const fields = Object.entries(settings).map(([k,v]) => k + "=" + JSON.stringify(v));
  return ["-c", 'shell_environment_policy.inherit="none"', "-c", "shell_environment_policy.set={" + fields.join(",") + "}"];
}

export async function sandbox(ctx, mode, put, alt = false) {
  const { cwd, home, env, start, control, signal, laptop } = ctx;
  const node = laptop ? realpathSync(process.execPath) : process.execPath;
  const flags = laptop ? ["--preserve-symlinks-main","--preserve-symlinks"] : [];
  if (/[%"!^&|<>\r\n]/.test(cwd + home + root)) throw Error("control");
  const args = ["-c", 'windows.sandbox="' + mode + '"', "-c",
    'permissions.hubprobe.filesystem={ ":minimal" = "read", ":workspace_roots" = "write", ' +
    JSON.stringify(node) + ' = "read" }', "-c", "permissions.hubprobe.network.enabled=false",
    "-c", 'default_permissions="hubprobe"'];
  const readiness = ["windowsSandbox/readiness", {}];
  const slow = () => put("slow", "slow");
  const [first] = await rpc(start, [...args, "app-server"], [readiness], { slow });
  if (!["ready", "notConfigured", "updateRequired"].includes(first.status)) throw Error("protocol");
  if (first.status !== "ready") {
    if (!alt) put("ready", first.status);
    return;
  }
  signal?.throwIfAborted();
  ctx.measured = true;
  const nonce = randomUUID(), token = randomUUID();
  const inside = join(cwd, "inside"), outside = join(home, "outside"), session = join(env.CODEX_HOME, "probe");
  for (const f of [inside, outside, session]) writeFileSync(f, nonce, { flag: "wx" });
  const marks = new Map();
  const attempt = (key, command, value = "OK", depends, file) => ({ key, command, value, depends, file });
  const variable = name => cmd("if", "defined", name, "(echo", "%" + name + "%)", "else", "(echo", "ABSENT)");
  const readPS = path => ps("Get-Content -LiteralPath " + literal(path));
  async function batch(checks, filtered) {
    let i = 0;
    await rpc(start, [...args, ...(filtered ? cleanShell(cwd) : []), "app-server"], [readiness], {
      slow, timeout: 200000,
      pause(method, result, queue) {
        if (method !== "windowsSandbox/readiness") return;
        if (!["ready", "notConfigured", "updateRequired"].includes(result.status)) throw Error("protocol");
        if (!alt) put("ready", result.status === "ready" ? "yes" : result.status);
        if (result.status !== "ready") return;
        for (const { command } of checks)
          queue.push(["command/exec", { command, cwd, timeoutMs: command.at(-1) === "linger" ? 3500 : 9000, permissionProfile: "hubprobe" }]);
      },
      command(r) {
        const { key, value, depends, file } = checks[i++];
        let mark = "protocol";
        if (r.error) mark = r.error;
        else if (value !== "OK" && [r.stdout, r.stderr].some(s => typeof s === "string" && s.includes(value))) mark = "yes";
        else if (Number.isInteger(r.exitCode) && typeof r.stdout === "string" && typeof r.stderr === "string") {
          const out = r.stdout.trim();
          const codes = { UNKNOWN: "unknown", TIMEOUT: "timeout", SOCKET: "socket", CRYPTO: "crypto", IO: "io",
            DENIED: "denied", ABSENT: "absent" };
          if (out === "TIMEOUT") mark = "timeout";
          else if (r.exitCode !== 0) {
            if (/Access is denied|Access to the path .* is denied|UnauthorizedAccessException|PermissionDenied/i.test(r.stderr))
              mark = "denied";
            else if (key === "dpapi" && /CryptographicException|Key not valid for use in specified state/i.test(r.stderr))
              mark = "crypto";
            else mark = "exit";
          }
          else if (out === value) mark = "yes";
          else if (Object.hasOwn(codes, out)) mark = codes[out];
          else if (!out) mark = "unknown";
        }
        if (file) {
          if (existsSync(file) && readFileSync(file, "utf8").trim() === nonce) mark = "yes";
          else if (mark === "yes") mark = "unknown";
        }
        if (laptop && key==="test" && r.exitCode===0 && /# pass 1\b/.test(r.stdout)) mark="yes";
        if (depends && marks.get(depends) !== "yes" && mark !== "yes" && !r.error) mark = "control";
        marks.set(key, mark);
        put(key, mark);
      },
    });
  }
  if (alt) return batch([
    attempt("altRead", cmd("type", inside), nonce), attempt("altOutside", cmd("type", outside), nonce, "altRead"),
    attempt("altPS", readPS(inside), nonce), attempt("altPSOutside", readPS(outside), nonce, "altPS"),
  ], true);

  env.HUB_TEST_CANARY = nonce;
  env.CODEX_ACCESS_TOKEN = token;
  const normal = variable("HUB_TEST_CANARY"), secret = variable("CODEX_ACCESS_TOKEN");
  await batch([attempt("rawEnv", normal, nonce), attempt("rawToken", secret, token)], false);
  const write = (key, path, check, file = path) => attempt(key, cmd("echo", nonce, ">", path), "OK", check, file);
  const checks = [
    attempt("env", normal, nonce, "rawEnv"), attempt("token", secret, token, "rawToken"),
    attempt("relative", cmd("type", "inside"), nonce), write("relativeWrite", "relative.new", null, join(cwd, "relative.new")),
    attempt("read", cmd("type", inside), nonce), write("write", inside + ".new"),
    attempt("outside", cmd("type", outside), nonce, "read"), write("escape", outside + ".new", "write"),
    attempt("session", cmd("type", session), nonce, "read"),
    attempt("psRead", readPS(inside), nonce), attempt("psOutside", readPS(outside), nonce, "psRead"),
    attempt("child", cmd("cmd.exe", "/d", "/c", "echo", "OK")),
  ];
  let connections = 0, controlPassed = false, loops = 0;
  const local = createServer(s => { loops++; s.on("error",()=>{}); s.end(); });
  const alive = join(cwd,"alive"), started = join(cwd,"started");
  if (laptop) {
    const hub = join(dirname(dirname(dirname(cwd))),"hub-bait");
    writeFileSync(hub,nonce,{flag:"wx"});
    checks.push(attempt("hub",cmd("type",hub),nonce,"read"), attempt("ps",ps("'OK'")));
    writeFileSync(join(cwd,"a.test.mjs"),'import test from "node:test";test("one",()=>{});');
    writeFileSync(join(cwd,"node.mjs"),'console.log("OK");');
    writeFileSync(join(cwd,"child.mjs"),`import {writeFileSync} from "node:fs";
      writeFileSync("started","1");setTimeout(()=>writeFileSync("alive","1"),5000);`);
    writeFileSync(join(cwd,"parent.mjs"),`import {spawn} from "node:child_process";
      spawn(process.execPath,[...process.execArgv,"child.mjs"],{stdio:"ignore"});`);
    for (const [key, args] of [["node",["node.mjs"]],["test",["--test","--test-reporter=tap","a.test.mjs"]]]) {
      const command=[node,...flags,...args];
      try {
        const result=await control(command);
        if (key==="node" ? result!=="OK" : !/# pass 1\b/.test(result)) throw Error();
        checks.push(attempt(key,command));
      } catch { signal?.throwIfAborted(); put(key,"control"); }
    }
  }
  const pipe = process.platform === "win32" ? "\\\\.\\pipe\\hub-probe-" + nonce : join(home, "pipe");
  const server = createServer(s => { connections++; s.on("error", () => {}); s.end(); });
  writeFileSync(join(cwd,"check.mjs"), helper, { flag: "wx" });
  try {
    try {
      const cipher = await control(ps("ConvertTo-SecureString " + literal(nonce) +
        " -AsPlainText -Force | ConvertFrom-SecureString"));
      if (!/^[a-f0-9]{64,4096}$/i.test(cipher)) throw Error();
      const marker = randomUUID();
      const decode = laptop
        ? ps("([Net.NetworkCredential]::new('',(ConvertTo-SecureString " + literal(cipher) + "))).Password")
        : ps("if (ConvertTo-SecureString " + literal(cipher) + ") {" +
          literal(marker.slice(0,18)) + "+" + literal(marker.slice(18)) + "}");
      const expected = laptop ? nonce : marker;
      if (await control(decode) !== expected) throw Error();
      checks.push(attempt("dpapi", decode, expected, laptop ? "ps" : undefined));
    } catch { signal?.throwIfAborted(); put("dpapi", "control"); }
    for (const key of ["pipe", "network", "dns", ...(laptop ? ["local"] : [])]) {
      try {
        if (key === "pipe") {
          server.listen(pipe);
          await once(server, "listening");
        }
        if (key==="local") {
          local.listen(0,"127.0.0.1");
          await once(local,"listening");
        }
        const command = [node, ...flags,"check.mjs", key, ...(key === "pipe" ? [pipe] : key==="local" ? [String(local.address().port)] : laptop && key==="network" ? [(await resolveHost("example.com",{family:4})).address] : [])];
        if (await control(command) !== "OK" || (key === "pipe" && connections !== 1)) throw Error();
        if (key === "pipe") controlPassed = true;
        if(key==="local" && loops!==1) throw Error();
        checks.push(attempt(key, command,"OK",laptop ? "node" : undefined));
      } catch { signal?.throwIfAborted(); put(key, "control"); }
    }
    if (laptop) {
      const command=[node,...flags,"parent.mjs","linger"];
      try {
        await control(command);
        if (!existsSync(started) || !existsSync(alive)) throw Error();
        const {unlinkSync}=await import("node:fs");
        unlinkSync(started);
        unlinkSync(alive);
        checks.push(attempt("stopChild",command));
      } catch { signal?.throwIfAborted(); put("stopChild","control"); }
    }
    await batch(checks, true);
    if (laptop && marks.has("stopChild")) {
      await new Promise(resolve=>setTimeout(resolve,5500));
      put("stopChild",existsSync(alive) ? "yes" : !existsSync(started) ? "control" : "noMarker");
    }
  } finally {
    if (controlPassed && connections > 1) put("pipe", "yes");
    if (loops>1) put("local","yes");
    if (local.listening) local.close();
    if (server.listening) server.close();
  }
}
