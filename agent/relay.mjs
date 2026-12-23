// Opens the new Hub after an update, from the copy of the old one. When the new
// Hub has taken over and then does not work, nobody else could help any more:
// this puts the old files back and opens the old Hub.
import { spawn } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { back, endAll, release } from "./update.mjs";

const [root, wait = "90000"] = process.argv.slice(2), dir = join(import.meta.dirname, "..", "..");
const has = (name) => existsSync(join(dir, name));
function open() {
  const child = spawn(process.execPath, [join(root, "agent", "finora.mjs"), "--background"], { cwd: root, detached: true, windowsHide: true, stdio: "ignore" });
  child.on("error", () => {});
  child.unref();
  return child;
}
const child = open();
let over = false;
child.on("exit", () => (over = true));
for (let i = 0; i < Number(wait) / 200 && !over && !has("up"); i++) await delay(200);
// Without `given` the old Hub still runs. It cleans up by itself.
if (!has("up") && has("given")) {
  if (!over) await endAll(child);
  writeFileSync(join(dir, "failed.json"), JSON.stringify({ at: release(join(dir, "new"))?.at }));
  await back(root, dir);
  open();
}
process.exit();
