// node handoff/tools/build-local.mjs   (from the repository root)
// Builds the page of the local Hub into a folder of its own, then moves it into
// dist without a moment in which files are missing, so suites of others go on.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
const out = ".local/build-" + process.pid;
try {
  execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--outDir", out, "--emptyOutDir", "--logLevel", "warn"], { stdio: "inherit", windowsHide: true });
  mkdirSync("dist/assets", { recursive: true });
  for (const n of readdirSync(join(out, "assets"))) copyFileSync(join(out, "assets", n), join("dist/assets", n));
  for (const e of readdirSync(out, { withFileTypes: true }))
    if (e.isFile() && e.name !== "index.html") copyFileSync(join(out, e.name), join("dist", e.name));
  copyFileSync(join(out, "index.html"), "dist/index.next");
  renameSync("dist/index.next", "dist/index.html");
  console.log("dist is up to date");
} finally {
  rmSync(out, { recursive: true, force: true });
}
