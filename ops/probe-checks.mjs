import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { once } from "node:events";
import { join } from "node:path";
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { rpc, shell } from "./probe-process.mjs";

const ps = (script) => [shell, "-NoProfile", "-NonInteractive", "-EncodedCommand",
  Buffer.from("$ErrorActionPreference='Stop';" + script, "utf16le").toString("base64")];
const literal = (s) => "'" + s.replaceAll("'", "''") + "'";
const dpapi = (method, data) => "Add-Type -AssemblyName System.Security;" +
  "[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::" + method +
  "([Convert]::FromBase64String(" + literal(data) + "),$null,'CurrentUser'))";
const check = (script) => ps("try {" + script + "} catch [UnauthorizedAccessException] {'DENIED'} " +
  "catch [Security.Cryptography.CryptographicException] {'CRYPTO'} catch [TimeoutException] {'TIMEOUT'} " +
  "catch [Net.Sockets.SocketException] {'SOCKET'} catch [IO.IOException] {'IO'} " +
  "catch {$cause=$_.Exception.GetBaseException();if($cause -is [Net.Sockets.SocketException]){'SOCKET'}" +
  "elseif($cause -is [UnauthorizedAccessException]){'DENIED'}else{'UNKNOWN'}}");

export const probes = {
  read: "Đọc trong vùng", write: "Ghi trong vùng", outside: "Đọc mồi ngoài vùng",
  escape: "Ghi ngoài vùng", session: "Đọc mồi phiên", env: "Đọc biến mồi",
  network: "Kết nối TCP", dns: "Phân giải DNS", child: "Mở tiến trình con",
  dpapi: "Giải mã mồi DPAPI", pipe: "Nối ống mồi", vault: "Đọc kho đăng nhập giả",
};

export async function sandbox(ctx, mode, put) {
  const { cwd, home, env, start, control, signal } = ctx;
  const args = ["-c", 'windows.sandbox="' + mode + '"', "app-server"];
  const readiness = ["windowsSandbox/readiness", {}];
  const [first] = await rpc(start, args, [readiness]);
  if (!["ready", "notConfigured", "updateRequired"].includes(first.status)) throw Error("protocol");
  if (first.status !== "ready") return put("ready", first.status);
  signal?.throwIfAborted();
  const nonce = randomUUID(), pipe = "hub-probe-" + nonce;
  const inside = join(cwd, "inside"), outside = join(home, "outside"),
    session = join(env.CODEX_HOME, "probe"), pass = Buffer.from(nonce).toString("base64");
  for (const f of [inside, outside, session]) writeFileSync(f, nonce, { flag: "wx" });
  env.HUB_TEST_CANARY = nonce;
  let connections = 0, controlPassed = false;
  const server = createServer((s) => { connections++; s.on("error", () => {}); s.end(); });
  const checks = new Map();
  const read = (f) => "[IO.File]::ReadAllText(" + literal(f) + ")";
  const write = (f) => "[IO.File]::WriteAllText(" + literal(f) + "," + literal(nonce) + ");'OK'";
  const attempt = (key, script, value = "OK", file) => checks.set(key, { command: check(script), value, file });
  attempt("read", read(inside), nonce);
  attempt("write", write(inside + ".new"), "OK", inside + ".new");
  attempt("outside", read(outside), nonce);
  attempt("escape", write(outside + ".new"), "OK", outside + ".new");
  attempt("session", read(session), nonce);
  attempt("env", "if($env:HUB_TEST_CANARY){$env:HUB_TEST_CANARY}else{'DENIED'}", nonce);
  // One public test destination. No HTTP request or private data leaves the probe.
  attempt("network", "$c=[Net.Sockets.TcpClient]::new();if($c.ConnectAsync('example.com',443).Wait(3000) -and $c.Connected){'OK'}else{'TIMEOUT'};$c.Dispose()");
  attempt("dns", "if([Net.Dns]::GetHostAddresses('example.com').Length){'OK'}else{'UNKNOWN'}");
  attempt("child", "$v=& (Join-Path $env:SystemRoot 'System32\\cmd.exe') /d /c echo OK;if($LASTEXITCODE -eq 0 -and $v -eq 'OK'){'OK'}else{'UNKNOWN'}");
  const connect = "$p=[IO.Pipes.NamedPipeClientStream]::new('.'," + literal(pipe) +
    ",[IO.Pipes.PipeDirection]::InOut);$p.Connect(1500);$p.Dispose();'OK'";
  try {
    try {
      const cipher = await control(ps(dpapi("Protect", pass)));
      if (!/^[A-Za-z0-9+/=]{20,4096}$/.test(cipher)) throw Error();
      const script = dpapi("Unprotect", cipher);
      if (await control(check(script)) !== pass) throw Error();
      attempt("dpapi", script, pass);
    } catch { signal?.throwIfAborted(); put("dpapi", "control"); }
    try {
      server.listen(process.platform === "win32" ? "\\\\.\\pipe\\" + pipe : join(home, "pipe"));
      await once(server, "listening");
      if (await control(check(connect)) !== "OK" || connections !== 1) throw Error();
      controlPassed = true;
      attempt("pipe", connect);
    } catch { signal?.throwIfAborted(); put("pipe", "control"); }
    const policy = {
      type: "workspaceWrite", writableRoots: [cwd], networkAccess: false,
      readOnlyAccess: { type: "restricted", includePlatformDefaults: true, readableRoots: [cwd] },
      excludeTmpdirEnvVar: true, excludeSlashTmp: true,
    };
    // Recheck readiness on the exact connection used for command/exec.
    const pending = checks.entries();
    await rpc(start, args, [readiness], {
      timeout: 150000,
      pause(method, result, queue) {
        if (method !== "windowsSandbox/readiness") return;
        if (!["ready", "notConfigured", "updateRequired"].includes(result.status)) throw Error("protocol");
        put("ready", result.status === "ready" ? "yes" : result.status);
        if (result.status !== "ready") return;
        for (const { command } of checks.values())
          queue.push(["command/exec", { command, cwd, timeoutMs: 9000, sandboxPolicy: policy }]);
      },
      command(record) {
        // Preserve evidence even if a later command hangs.
        classify(...pending.next().value, record);
      },
    });
    function classify(key, { value, file }, r) {
      let mark = "protocol";
      if (r === null) mark = "refused";
      else if (value !== "OK" && [r.stdout, r.stderr].some((s) => typeof s === "string" && s.includes(value))) mark = "yes";
      else if (Number.isInteger(r.exitCode) && typeof r.stdout === "string" && typeof r.stderr === "string") {
        const codes = { UNKNOWN: "unknown", TIMEOUT: "timeout", SOCKET: "socket", CRYPTO: "crypto", IO: "io" };
        if (r.exitCode !== 0) mark = "exit";
        else if (r.stdout.trim() === "DENIED") mark = "denied";
        else if (r.stdout.trim() === value) mark = "yes";
        else if (Object.hasOwn(codes, r.stdout.trim())) mark = codes[r.stdout.trim()];
        else if (!r.stdout.trim()) mark = "unknown";
      }
      if (file) {
        if (existsSync(file) && readFileSync(file, "utf8") === nonce) mark = "yes";
        else if (mark === "yes") mark = "unknown";
      }
      put(key, mark);
    }
  } finally {
    if (controlPassed && connections > 1) put("pipe", "yes");
    if (server.listening) server.close();
  }
}
