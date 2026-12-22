// First import of every trial that creates a Hub, a connector or a runner.
// Nothing in here may start a real AI program or reach the internet. Only git,
// `node --test` and the browser of the pictures are allowed.
import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { promisify } from "node:util";
const fine = (file, args) =>
  /(^|[\\/])(git|msedge|taskkill)(\.exe)?$/i.test(file) ||
  /^taskkill /i.test(file) ||
  (file === process.execPath && args.includes("--test"));
const check = (file, args) => {
  if (!fine(String(file), Array.isArray(args) ? args : [])) {
    console.log("BLOCKED " + file);
    throw Error("Không được chạy trong bản thử.");
  }
};
for (const name of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"]) {
  const real = cp[name];
  cp[name] = (file, args, ...rest) => {
    check(file, args);
    return real(file, args, ...rest);
  };
  if (real[promisify.custom])
    cp[name][promisify.custom] = (file, args, ...rest) => {
      check(file, args);
      return real[promisify.custom](file, args, ...rest);
    };
}
syncBuiltinESMExports();
const real = globalThis.fetch;
globalThis.fetch = (url, ...rest) => {
  if (!/^http:\/\/127\.0\.0\.1[:/]/.test(String(url?.url || url))) {
    console.log("BLOCKED " + (url?.url || url));
    throw Error("Không có mạng trong bản thử.");
  }
  return real(url, ...rest);
};
