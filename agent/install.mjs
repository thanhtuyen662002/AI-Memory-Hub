// What Windows knows of an installed Hub: its icons and its entry in the list of
// programs. The installer runs `in`, the uninstaller runs `out`.
// Data, projects and the sign-in lie elsewhere and stay.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, rmSync } from "node:fs";
import { connect } from "node:net";
import { join, normalize } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { link, listInStart, openAtSignIn, opensAtSignIn, pipe, powershell, program, root, stayClosed, unlink } from "./keep.mjs";

const folder = normalize(root);
// A folder has an entry of its own, so a second one never removes the first.
const entry = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\HubWindows-" +
  createHash("sha256").update(folder.toLowerCase()).digest("hex").slice(0, 8);
const reg = (...args) => execFileSync(join(process.env.SystemRoot, "System32", "reg.exe"), args, { windowsHide: true, stdio: "ignore" });
// OneDrive may have moved it.
const desktop = () => process.env.HUB_DESKTOP ||
  powershell(["[Console]::OutputEncoding=[Text.Encoding]::UTF8", "[Console]::Write([Environment]::GetFolderPath('Desktop'))"], "");

function enter() {
  const exe = join(folder, program), quoted = '"' + exe + '"';
  for (const [name, type, value] of [
    ["DisplayName", "REG_SZ", "Hub Windows"],
    ["DisplayIcon", "REG_SZ", join(folder, "windows", "hub.ico")],
    ["Publisher", "REG_SZ", "AI Memory Hub"],
    ["InstallLocation", "REG_SZ", folder],
    ["UninstallString", "REG_SZ", quoted + " --uninstall"],
    ["QuietUninstallString", "REG_SZ", quoted + " --uninstall --quiet"],
    ["NoModify", "REG_DWORD", "1"],
    ["NoRepair", "REG_DWORD", "1"],
  ])
    reg("add", entry, "/v", name, "/t", type, "/d", value, "/f");
  listInStart();
  const at = desktop();
  if (at) link(at);
  // The Hub that opened with Windows until now may lie in another folder.
  if (opensAtSignIn()) openAtSignIn();
}
// Asks the running Hub to end. False while an AI works in it.
const ask = () =>
  new Promise((ok) => {
    let busy = false;
    const c = connect(pipe(), () => c.write(JSON.stringify({ close: root }) + "\n"));
    c.setTimeout(4000, () => c.destroy());
    c.on("data", () => (busy = true));
    c.on("error", () => ok(true));
    c.on("close", () => ok(!busy));
  });
async function leave() {
  if (!(await ask())) {
    console.error("Một AI đang làm việc trong Hub. Chờ xong rồi gỡ lại.");
    process.exit(3);
  }
  await delay(1200);
  if (opensAtSignIn(root)) stayClosed();
  unlink();
  const at = desktop();
  if (at) unlink(at);
  try {
    reg("delete", entry, "/f");
  } catch {} // Not there any more.
  // The files of the package. The uninstaller takes its own program and Node.js.
  for (const name of ["agent", "dist", "docs", "extension", "node_modules", "ops", "server", "src", "windows", "Finora-Windows.cmd", "package.json", "package-lock.json", ".hub-place"])
    rmSync(join(folder, name), { recursive: true, force: true, maxRetries: 5 });
}
if (!existsSync(join(folder, program))) throw Error("Not an installed Hub");
if (process.argv[2] === "in") enter();
else if (process.argv[2] === "out") await leave();
else throw Error("in or out");
