// Runs the tests of a draft on this PC. Each test file gets a process of its own
// that reads and writes only its work folder and starts no other program.
import { run } from "node:test";
import { realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { reporterUrl } from "../server/sandbox.mjs";

const folders = [process.cwd(), tmpdir()].map((dir) => realpathSync(dir).replaceAll("\\", "/") + "/");
const { default: report } = await import(reporterUrl);
const tests = run({
  cwd: process.cwd(),
  concurrency: true,
  timeout: 120000,
  forceExit: process.argv.includes("--test-force-exit"),
  execArgv: ["--permission", ...folders.flatMap((dir) => ["--allow-fs-read=" + dir, "--allow-fs-write=" + dir])],
});
tests.on("test:fail", (e) => {
  if (e.todo === undefined) process.exitCode = 1;
});
for await (const text of report(tests)) process.stdout.write(text);
