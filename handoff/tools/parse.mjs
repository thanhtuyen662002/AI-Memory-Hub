// node handoff/tools/parse.mjs: syntax of every .mjs file, eight at a time.
import { execFile, execFileSync } from "node:child_process";
const list = [["ls-files", "*.mjs"], ["ls-files", "-o", "--exclude-standard", "*.mjs"]]
  .flatMap((a) => execFileSync("git", a, { encoding: "utf8" }).split("\n").filter(Boolean));
let bad = 0;
const one = (f) => new Promise((ok) => execFile(process.execPath, ["--check", f], { windowsHide: true }, (e, _o, err) => {
  if (e && !/ENOENT|Cannot find module/.test(err)) { bad++; console.log(f + "\n" + err.split("\n").slice(0, 4).join("\n")); }
  ok();
}));
await Promise.all(Array.from({ length: 8 }, async () => { while (list.length) await one(list.shift()); }));
console.log(bad ? bad + " broken" : "all parse");
process.exitCode = bad ? 1 : 0;
