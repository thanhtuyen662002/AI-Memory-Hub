import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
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
    join(runtime, "game-assets.cjs"),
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
  copyFileSync(
    new URL("./game-audio.cjs", import.meta.url),
    join(runtime, "game-audio.cjs"),
  );
  const commands = [];
  if (config.zip)
    commands.push(
      `node -e 'require("/input/hub-qa-runtime/game-assets.cjs").extract(JSON.parse(process.argv[1]).zip,"unpacked")' "$1"`,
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
import { visual } from "./document.mjs";
export function approvedWav({ disk, allowed, config }) {
  const name = config.audioFile;
  if (!name) return;
  const meta = disk?.metadata.get(name);
  guard(
    typeof name === "string" &&
      /\.wav$/i.test(name) &&
      meta?.binary &&
      meta.size <= 1000000 &&
      allowed(name),
    "WAV ngoài vùng duyệt hoặc lớn hơn 1 MB.",
  );
  const b = readFileSync(location(disk.assetCache, name, false, true));
  // Only canonical PCM16, no extra chunks or metadata.
  const channels = b.length >= 44 ? b.readUInt16LE(22) : 0,
    rate = channels ? b.readUInt32LE(24) : 0;
  guard(
    [1, 2].includes(channels) &&
      rate >= 8000 &&
      rate <= 96000 &&
      b.length === meta.size &&
      b.toString("ascii", 0, 4) === "RIFF" &&
      b.toString("ascii", 8, 16) === "WAVEfmt " &&
      b.readUInt32LE(4) === b.length - 8 &&
      b.readUInt32LE(16) === 16 &&
      b.readUInt16LE(20) === 1 &&
      b.readUInt16LE(34) === 16 &&
      b.readUInt16LE(32) === 2 * channels &&
      b.readUInt32LE(28) === 2 * channels * rate &&
      b.toString("ascii", 36, 40) === "data" &&
      b.readUInt32LE(40) === b.length - 44 &&
      (b.length - 44) % (channels * 2) === 0,
    "Cần WAV PCM16 chuẩn, không có siêu dữ liệu.",
  );
  return "data:audio/wav;base64," + b.toString("base64");
}
export async function gameResult(result, media, signal, share) {
  const label = "QA · Chromium";
  if (!result.ok)
    return {
      ...result,
      label,
      text: clean(result.problem || "Không chạy được QA"),
    };
  const { frames, video, ...report } = JSON.parse(result.text);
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
  if (video && media) report.recording = await media.video(video, signal);
  const content = [];
  if (share && media) {
    const imageUrl = await visual(
      "image.png",
      Buffer.from(frames.at(-1), "base64"),
      ({ bytes }) => "data:image/png;base64," + bytes.toString("base64"),
      signal,
    );
    content.push({ type: "inputImage", imageUrl });
    const audioUrl = approvedWav(share);
    if (audioUrl) content.push({ type: "inputAudio", audioUrl });
  }
  const ok = !report.errors.length;
  return {
    ok,
    exit: ok ? 0 : 1,
    ...(content.length && { content }),
    label,
    text: clean(
      JSON.stringify({
        errors: report.errors,
        performance: report.performance,
        metrics: report.metrics,
        audio: report.audio,
        visual: report.visual,
        recording: report.recording,
        screenshots: report.screenshots,
        ...report,
      }),
    ).slice(0, 24000),
  };
}
