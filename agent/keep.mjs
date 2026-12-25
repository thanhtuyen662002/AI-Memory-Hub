// Keep one paired session on this Windows account, and open the Hub at sign-in.
// Windows encrypts the session (DPAPI), so another account or PC cannot read it.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { replaceFile } from "./member.mjs";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const name = "session.dpapi";
const menu = () => join(process.env.APPDATA || "", "Microsoft", "Windows", "Start Menu", "Programs");
const startup = () => join(menu(), "Startup", "Finora Hub.vbs");
// One Hub per Windows account. Whoever opens it again asks the running one here.
export const pipe = () =>
  "\\\\.\\pipe\\finora-" +
  createHash("sha256")
    .update(process.env.LOCALAPPDATA.toLowerCase())
    .digest("hex")
    .slice(0, 32);
// The program an installed Hub has. One that was unpacked by hand has the other.
export const program = "Hub Windows.exe";
export const opener = (from = root) => join(from, existsSync(join(from, program)) ? program : "Finora-Windows.cmd");
// Secrets travel through stdin and stdout, never through the command line.
const dpapi = (way, input) => powershell([
  "Add-Type -AssemblyName System.Security",
  "$b=[Convert]::FromBase64String([Console]::In.ReadToEnd())",
  "[Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::" +
    way +
    "($b,$null,'CurrentUser')))",
], input);
export function powershell(lines, input) {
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
// Whether the Hub in this folder, or any, opens with Windows.
export const opensAtSignIn = (from = "") => existsSync(startup()) && readFileSync(startup(), "utf16le").includes(from);
// "Hub Windows" in the Start menu, the way back into the program. The first
// call of Windows for this knows no Vietnamese letters in a path, the second does.
export const listInStart = (from = root) => link(menu(), from);
// Windows writes a path without accents in single bytes, and any other in two.
export const leads = (file, to) => existsSync(file) && ["utf16le", "latin1"].some((how) => readFileSync(file).includes(Buffer.from(to, how)));
export function link(folder, from = root) {
  const to = opener(from);
  if (leads(join(folder, "Hub Windows.lnk"), to)) return;
  mkdirSync(folder, { recursive: true });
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
    "$icon=Join-Path $in 'windows\\hub.ico'",
    "if(Test-Path -LiteralPath $icon){$link.SetIconLocation($icon,0)}",
    "$link.Save()",
  ], Buffer.from([folder, to, from].join("\n")).toString("base64"));
}
// Only the entry of the Hub in this folder. Another Hub may have its own.
export function unlink(folder = menu(), from = root) {
  const file = join(folder, "Hub Windows.lnk");
  if (leads(file, join(from, program))) rmSync(file, { force: true });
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
