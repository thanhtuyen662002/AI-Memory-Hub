import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { guard, location } from "../server/files.mjs";
import { clean } from "./secrets.mjs";

export function copyAssets(dir, disk, allowed, actions) {
  if (!disk?.assetCache || !allowed) return;
  let total = 0;
  for (const [path, m] of disk.metadata) {
    if (
      !m.binary ||
      !allowed(path) ||
      !/\.(?:png|jpe?g|webp|gif|wav|mp3|ogg|mp4|webm|woff2?|ttf|otf|zip|pdf)$/i.test(
        path,
      )
    )
      continue;
    if (actions.some((a) => a.path === path)) continue;
    guard(
      (total += m.size) <= 400e6,
      "Tài nguyên quá 400 MB. Thu hẹp vùng kiểm thử.",
    );
    copyFileSync(
      location(disk.assetCache, path, false, true),
      location(dir, path, true, true),
      1,
    );
  }
}
export function prepareGame(dir, args, files) {
  const config = JSON.parse(args[1] || "{}");
  guard(
    config &&
      typeof config === "object" &&
      !Array.isArray(config) &&
      [config.width ?? 1280, config.height ?? 720].every(
        (n) => Number.isInteger(n) && n >= 200 && n <= 2400,
      ),
    "Kích thước thử từ 200 đến 2400.",
  );
  const pkg = JSON.parse(
    files.find((f) => f.path === "package.json")?.text || "{}",
  );
  config.dir ??= pkg.scripts?.build ? "dist" : ".";
  const runtime = join(dir, "hub-qa-runtime");
  mkdirSync(runtime);
  copyFileSync(
    new URL("./game-qa.cjs", import.meta.url),
    join(runtime, "run.cjs"),
  );
  copyFileSync(
    new URL("./game-assets.cjs", import.meta.url),
    join(runtime, "assets.cjs"),
  );
  mkdirSync(join(runtime, "playwright-core", "lib"), { recursive: true });
  for (const file of [
    "index.js",
    "package.json",
    "browsers.json",
    "lib/bootstrap.js",
    "lib/coreBundle.js",
    "lib/package.js",
    "lib/utilsBundle.js",
    "lib/serverRegistry.js",
  ])
    copyFileSync(
      new URL("../node_modules/playwright-core/" + file, import.meta.url),
      join(runtime, "playwright-core", file),
    );
  const commands = [];
  if (config.zip)
    commands.push(
      `node -e 'require("/input/hub-qa-runtime/assets.cjs").extract(JSON.parse(process.argv[1]).zip,"unpacked")' "$1"`,
    );
  if (
    files.some((f) => f.path === "tsconfig.json") &&
    (pkg.devDependencies?.typescript || pkg.dependencies?.typescript)
  )
    commands.push("./node_modules/.bin/tsc --noEmit");
  if (pkg.scripts?.test) commands.push("npm test");
  if (pkg.scripts?.build) commands.push("npm run build");
  return [
    "/bin/sh",
    "-ec",
    commands.map((c) => c + " >&2; ").join("") +
      'exec node /input/hub-qa-runtime/run.cjs "$1"',
    "qa",
    JSON.stringify(config),
  ];
}
export async function gameResult(result, media, signal) {
  const label = "QA · Chromium";
  if (!result.ok)
    return {
      ...result,
      label,
      text: clean(result.problem || "Không chạy được QA"),
    };
  const { frames, ...report } = JSON.parse(result.text);
  guard(
    Array.isArray(report.errors) &&
      Array.isArray(frames) &&
      frames.length > 0 &&
      frames.length <= 4,
    "Thiếu báo cáo Chromium.",
  );
  report.screenshots = [];
  for (const png of frames) {
    if (media) report.screenshots.push(await media.save(png, signal));
  }
  if (!media) report.errors.push("Không có nơi lưu ảnh trong phòng.");
  const ok = !report.errors.length;
  return {
    ok,
    exit: ok ? 0 : 1,
    label,
    text: clean(JSON.stringify(report)).slice(0, 24000),
  };
}
