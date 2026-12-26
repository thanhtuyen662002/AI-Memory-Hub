// Owner-only CLI for trusted, already built games. No shell or npm scripts.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { resolve, join } from "node:path";
import { guard } from "../server/files.mjs";
const [file, out] = process.argv.slice(2);
guard(
  process.platform === "win32" && file && out,
  "node agent/desktop-qa.mjs config.json output",
);
const config = JSON.parse(readFileSync(file, "utf8"));
const root = resolve(config.dir || "dist");
guard(
  statSync(join(root, "index.html")).isFile(),
  "Thiếu index.html trong bản build.",
);
const { stdout } = await promisify(execFile)(
  process.execPath,
  [
    join(import.meta.dirname, "game-qa.cjs"),
    JSON.stringify({ ...config, dir: root }),
  ],
  { timeout: 180000, windowsHide: true, maxBuffer: 34e6 },
);
const { frames, video, ...report } = JSON.parse(stdout);
mkdirSync(out, { recursive: true });
const save = (name, data) =>
  writeFileSync(join(out, name), data, { flag: "wx" });
frames.forEach((data, i) =>
  save("frame-" + (i + 1) + ".png", Buffer.from(data, "base64")),
);
if (video) save("capture.webm", Buffer.from(video, "base64"));
save("report.json", JSON.stringify(report, null, 2));
console.log({
  images: frames.length,
  video: !!video,
  performance: report.performance,
  errors: report.errors,
});
if (report.errors.length) process.exitCode = 1;
