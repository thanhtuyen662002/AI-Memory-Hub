// Starts one AI program on this PC for the engine, as server/sandbox.mjs does on
// the VPS. Windows has no such closed box. So a program gets a copy of the
// project instead of its folder, a home of its own instead of the owner's, and
// only the settings it needs. What it may do is set by its own arguments.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { byKey, unseen } from "../server/sandbox.mjs";
import { windowsEnv } from "./permissions.mjs";
import { locate } from "./runner.mjs";

const kept =
  /^(?:path|pathext|systemroot|windir|systemdrive|comspec|programfiles|programfiles\(x86\)|programw6432|programdata|allusersprofile|psmodulepath|os|processor_architecture|number_of_processors)$/i;
const tests = fileURLToPath(new URL("./desk-run.mjs", import.meta.url));

export function deskEnv({ id, home, key, accessToken, apart }, from = process.env) {
  const env = windowsEnv(from, kept);
  Object.assign(env, {
    USERPROFILE: home,
    HOME: home,
    APPDATA: join(home, "AppData", "Roaming"),
    LOCALAPPDATA: join(home, "AppData", "Local"),
    TEMP: join(home, "tmp"),
    TMP: join(home, "tmp"),
    NO_COLOR: "1",
    TERM: "dumb",
    CI: "1",
    HUB_MANAGED: "1",
  });
  if (id === "codex") {
    env.CODEX_HOME = join(home, ".codex");
    if (accessToken) env.CODEX_ACCESS_TOKEN = accessToken;
  }
  if (id === "claudecode") {
    env.CLAUDE_CONFIG_DIR = join(home, ".claude");
    env.DISABLE_AUTOUPDATER = "1";
    if (key) env.ANTHROPIC_API_KEY = key;
  }
  if (id === "antigravity" && key) env.GEMINI_API_KEY = key;
  // Its sign-in in a file of this home, not in the store Windows has for the whole PC.
  if (id === "antigravity" && apart) env.AGY_CLI_FORCE_FILE_TOKEN_STORAGE = "1";
  return env;
}
// Ends the program and what it started. Windows ends only the one it is told.
function end(child, plain) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return false;
  spawn(join(process.env.SystemRoot, "System32", "taskkill.exe"), ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" })
    .on("error", () => plain.call(child));
  return true;
}
export function deskBox(opts, start = spawn, find = locate) {
  const { id, home, work, timeout = 360000 } = opts,
    params = [...(opts.accessToken ? unseen : []), ...opts.params],
    env = deskEnv(opts);
  const file = id === "test" ? process.execPath : find(id);
  for (const dir of [env.TEMP, env.APPDATA, env.LOCALAPPDATA, env.CODEX_HOME, env.CLAUDE_CONFIG_DIR]) if (dir) mkdirSync(dir, { recursive: true });
  if (id === "antigravity" && opts.key) byKey(home);
  if (opts.fixedDraft && id==="test") {
    for (const key of Object.keys(env)) if (/^(username|userdomain|path|psmodulepath)$/i.test(key)) delete env[key];
  }
  const child = start(file, id === "test" ? [tests, ...(opts.fixedDraft ? ["--draft-offline"] : []), ...params.filter((x) => x === "--test-force-exit")] : params, {
    cwd: work,
    env,
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"],
  });
  child.stdin.on("error", () => {});
  const plain = child.kill;
  child.kill = () => end(child, plain);
  const timer = setTimeout(() => child.kill(), timeout);
  child.once("close", () => clearTimeout(timer));
  child.once("error", () => clearTimeout(timer));
  return child;
}

// The window with full rights works like a terminal of the owner: Git, NuGet,
// Unity and the rest find their usual settings. Only the sign-in is the one of
// the chosen account. Antigravity keeps that in its home, so it keeps its own.
export function nativeEnv(opts,from=process.env){
  const own=deskEnv(opts,from);
  if(!["codex","claudecode"].includes(opts.id))return own;
  const env=Object.fromEntries(Object.entries(from).filter(([k])=>
    !/^(?:HUB_|CODEX|CLAUDE|ANTHROPIC_|OPENAI_|GEMINI_|GOOGLE_|AGY_|NODE_OPTIONS$|NODE_PATH$|CI$|TERM$|NO_COLOR$)/i.test(k)));
  for(const k of ["CODEX_HOME","CLAUDE_CONFIG_DIR"])if(own[k])env[k]=own[k];
  return env;
}
// An interactive console exclusively for the owner. No shell fragment,
// executable name, extra arguments or prompt can come from a plan or a page.
export function openInteractive(opts,job){
  const {id,work}=opts;
  const switches={codex:"--ask-for-approval on-request",claudecode:"--permission-mode manual",antigravity:"--no-server"};
  if(!Object.hasOwn(switches,id) || opts.key || opts.accessToken)throw Error("Tài khoản không phù hợp.");
  const exe=locate(id);
  const notice="Chờ người dùng giao việc. Luôn hỏi trước khi sửa hoặc xóa dữ liệu thật, gửi, đăng, mua, thanh toán, git push hoặc xóa ngoài dự án. Chủ máy tự nhập mật khẩu, mã xác minh và xác nhận quản trị.";
  const args=switches[id]+(id==="claudecode"?' --append-system-prompt "'+notice+'"':"");
  const env={...nativeEnv(opts),HUB_PROGRAM:exe,HUB_NATIVE_ARGS:args,HUB_WORK:work};
  for(const dir of [env.TEMP,env.APPDATA,env.LOCALAPPDATA,env.CODEX_HOME,env.CLAUDE_CONFIG_DIR])
    if(dir)mkdirSync(dir,{recursive:true});
  delete env.CI;
  delete env.TERM;
  const script=[
    '$ErrorActionPreference="Stop"',
    '$file=$env:HUB_PROGRAM','$folder=$env:HUB_WORK','$arguments=$env:HUB_NATIVE_ARGS',
    '$env:HUB_PROGRAM=$null','$env:HUB_WORK=$null','$env:HUB_NATIVE_ARGS=$null',
    '$app=Start-Process -FilePath $file -WorkingDirectory $folder -ArgumentList $arguments -WindowStyle Normal -Wait -PassThru',
    'exit $app.ExitCode'
  ].join("\n");
  return new Promise((resolve,reject)=>{
    const ps=join(process.env.SystemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe");
    const child=spawn(ps,["-NoProfile","-NonInteractive","-Command",script],{cwd:process.env.SystemRoot,env,windowsHide:true,stdio:"ignore"});
    job.halt=()=>end(child,child.kill);
    const failed=()=>reject(Error("AI đã dừng. Hãy xem lại tệp và mốc hoàn tác."));
    child.once("error",failed);
    child.once("close",code=>[0,130,3221225786,-1073741510].includes(code)?resolve():failed());
  });
}
