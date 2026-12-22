// Keep one paired session on this Windows account, and open the Hub at sign-in.
// Windows encrypts the session (DPAPI), so another account or PC cannot read it.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { replaceFile } from "./member.mjs";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const name = "session.dpapi";
const startup = () =>
  join(
    process.env.APPDATA || "",
    "Microsoft",
    "Windows",
    "Start Menu",
    "Programs",
    "Startup",
    "Finora Hub.vbs",
  );
// Secrets travel through stdin and stdout, never through the command line.
function dpapi(way, input) {
  const script = [
    "$ErrorActionPreference='Stop'",
    "$env:PSModulePath=Join-Path $PSHOME 'Modules'",
    "Add-Type -AssemblyName System.Security",
    "$b=[Convert]::FromBase64String([Console]::In.ReadToEnd())",
    "[Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::" +
      way +
      "($b,$null,'CurrentUser')))",
  ].join(";");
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
