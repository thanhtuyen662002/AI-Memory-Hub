// Keep one paired session on this Windows account, and open the Hub at sign-in.
// Windows encrypts the session (DPAPI), so another account or PC cannot read it.
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { linkSync, unlinkSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { replaceFile } from "./member.mjs";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const name = "session.dpapi";
const menu = () => join(process.env.APPDATA || "", "Microsoft", "Windows", "Start Menu", "Programs");
const startup = () => join(menu(), "Startup", "Finora Hub.vbs");
const shortcut = () => join(menu(), "Hub Windows.lnk");
// Secrets travel through stdin and stdout, never through the command line.
const dpapi = (way, input) => powershell([
  "Add-Type -AssemblyName System.Security",
  "$b=[Convert]::FromBase64String([Console]::In.ReadToEnd())",
  "[Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::" +
    way +
    "($b,$null,'CurrentUser')))",
], input);
function powershell(lines, input) {
  const script = ["$ErrorActionPreference='Stop'", "$env:PSModulePath=Join-Path $PSHOME 'Modules'", ...lines].join(";");
  return execFileSync(
    join(
      process.env.SystemRoot,
      "System32",
      "WindowsPowerShell",
      "v1.0",
      "powershell.exe",
    ),
    ["-NoProfile", "-NonInteractive", "-Command", script],
    { input, encoding: "utf8", windowsHide: true, timeout: 60000, stdio: ["pipe", "pipe", "ignore"] },
  ).trim();
}
// Only the Hub's Windows account may open this per-installation secret.
// Exclusive creation prevents a second launcher replacing the first key.
export function controlKey(dir) {
  mkdirSync(dir, { recursive:true });
  const file = join(dir, "control.dpapi");
  if (!existsSync(file)) {
    const raw = randomBytes(32), temp = file + "." + randomBytes(12).toString("hex");
    try {
      writeFileSync(temp, dpapi("Protect",raw.toString("base64")), { flag:"wx", mode:0o600, flush:true });
      linkSync(temp,file);
      return raw;
    } catch (e) { if (e.code !== "EEXIST") throw e; }
    finally { if (existsSync(temp)) unlinkSync(temp); }
  }
  const key = Buffer.from(dpapi("Unprotect", readFileSync(file,"utf8")), "base64");
  if (key.length!==32) throw Error("Không xác minh được Hub Windows.");
  return key;
}

export const whole = (s) =>
  /^[a-f0-9-]{36}$/.test(s?.id) &&
  /^[a-f0-9-]{36}$/.test(s?.sid) &&
  typeof s?.email === "string" &&
  [s.access, s.vault].every((v) => /^[0-9a-f]{64}$/.test(v));
export function saveSession(dir, { id, sid, email, access, vault }) {
  const raw = JSON.stringify({ id, sid, email, access, vault });
  replaceFile(dir, name, dpapi("Protect", Buffer.from(raw).toString("base64")));
}
export function loadSession(dir) {
  const file = join(dir, name);
  if (!existsSync(file)) return null;
  const s = JSON.parse(
    Buffer.from(dpapi("Unprotect", readFileSync(file, "utf8")), "base64"),
  );
  return whole(s) ? s : null;
}
export const dropSession = (dir) => rmSync(join(dir, name), { force: true });
export const stayClosed = () => rmSync(startup(), { force: true });
// "Hub Windows" in the Start menu, the way back into the program. The first
// call of Windows for this knows no Vietnamese letters in a path, the second does.
export function listInStart(from = root) {
  const file = shortcut(), to = join(from, "Finora-Windows.cmd");
  if (existsSync(file) && readFileSync(file).includes(Buffer.from(to, "utf16le"))) return;
  mkdirSync(menu(), { recursive: true });
  powershell([
    "$dir,$to,$in=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd())).Split([char]10)",
    "$tmp=Join-Path $env:TEMP ('hub-'+[guid]::NewGuid()+'.lnk')",
    "$new=(New-Object -ComObject WScript.Shell).CreateShortcut($tmp)",
    "$new.TargetPath=Join-Path $env:SystemRoot 'explorer.exe'",
    "$new.Save()",
    "Move-Item -LiteralPath $tmp -Destination (Join-Path $dir 'Hub Windows.lnk') -Force",
    "$link=(New-Object -ComObject Shell.Application).NameSpace($dir).ParseName('Hub Windows.lnk').GetLink",
    "$link.Path=$to",
    "$link.WorkingDirectory=$in",
    "$link.Save()",
  ], Buffer.from([menu(), to, from].join("\n")).toString("base64"));
}
export function openAtSignIn() {
  const q = (x) => '"' + x.replaceAll('"', '""') + '"';
  const file = startup();
  mkdirSync(dirname(file), { recursive: true });
  // A removed folder must not raise a script error at every sign-in.
  writeFileSync(
    file,
    "\uFEFF" +
      'On Error Resume Next\r\nSet sh = CreateObject("WScript.Shell")\r\nsh.CurrentDirectory = ' +
      q(root) +
      "\r\nIf Err.Number = 0 Then sh.Run " +
      q('"' + process.execPath + '" agent\\finora.mjs --background') +
      ", 0, False\r\n",
    "utf16le",
  );
}
