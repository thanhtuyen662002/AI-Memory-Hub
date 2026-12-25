// Runs tests in one temporary folder and takes that folder away afterwards, with
// all that the tests, their browsers and their programs left in it.
//   node tests/run.mjs                      all *.test.mjs
//   node tests/run.mjs tests/log.test.mjs   some of them
//   node tests/run.mjs tests/desk-ui.mjs    a test of the pages, with its arguments
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

const name = /^hkt-(\d+)-/, base = tmpdir();
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
};
const drop = (dir) => {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch (e) {
    console.error("Chưa dọn được " + dir + ": " + e.code);
  }
};
// One that was stopped in the middle could not do it itself.
for (const n of readdirSync(base)) if (name.test(n) && !alive(+n.match(name)[1])) drop(join(base, n));

const dir = mkdtempSync(join(base, "hkt-" + process.pid + "-")), [first, ...rest] = process.argv.slice(2);
const page = first && !basename(first).endsWith(".test.mjs") && !first.startsWith("-");
const args = page ? [first, ...rest] : ["--test", ...(first ? [first, ...rest] : ["tests/*.test.mjs"])];
const child = spawn(process.execPath, args, { stdio: "inherit", env: { ...process.env, TEMP: dir, TMP: dir, TMPDIR: dir } });
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => child.kill());
child.on("close", (code) => {
  drop(dir);
  process.exitCode = code ?? 1;
});
