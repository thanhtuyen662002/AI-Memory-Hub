import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { basename, join } from "node:path";
import {
  readdirSync,
  mkdirSync,
  existsSync,
  statSync,
  readFileSync,
  writeFileSync,
  renameSync,
  mkdtempSync,
  rmSync,
  chmodSync,
  realpathSync,
} from "node:fs";
const exec = promisify(execFile);
export const names = {
  codex: "codex",
  claudecode: "claude",
  antigravity: "agy",
};
export const arm = Object.keys(names);
const registry = "https://registry.npmjs.org/";
const get = async (url) => {
  const r = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(160000),
  });
  if (!r.ok) throw Error("HTTP " + r.status);
  return r;
};
export async function manifest(id) {
  if (!arm.includes(id)) throw Error("Unknown CLI");
  let version, url, sha512;
  if (id === "antigravity") {
    ({ version, url, sha512 } = await (
      await get(
        "https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/linux_arm64.json",
      )
    ).json());
    if (
      !/^https:\/\/storage\.googleapis\.com\/antigravity-public\/antigravity-cli\/[\w./-]+\.tar\.gz$/.test(
        url,
      )
    )
      throw Error("Invalid host");
  } else {
    const codex = id === "codex";
    const prefix =
      registry +
      (codex ? "@openai%2fcodex" : "@anthropic-ai%2fclaude-code-linux-arm64") +
      "/";
    const info = await (await get(prefix + "latest")).json();
    version = info.version;
    const { dist } = codex
      ? await (await get(prefix + version + "-linux-arm64")).json()
      : info;
    if (
      !dist.tarball.startsWith(registry) ||
      !dist.integrity?.startsWith("sha512-")
    )
      throw Error("Invalid registry");
    url = dist.tarball;
    sha512 = Buffer.from(dist.integrity.substring(7), "base64").toString("hex");
  }
  if (!/^\d+\.\d+\.\d+$/.test(version) || !/^[a-f0-9]{128}$/.test(sha512))
    throw Error("Invalid release");
  return { version, url, sha512 };
}
export function current(dir, id) {
  try {
    const version = readFileSync(join(dir, id, "active"), "utf8").trim();
    if (
      arm.includes(id) &&
      /^\d+\.\d+\.\d+$/.test(version) &&
      existsSync(join(dir, id, version, names[id]))
    )
      return version;
  } catch {}
  return "";
}
export async function installArm(dir, id, expected) {
  if (process.arch !== "arm64" || process.platform !== "linux")
    throw Error("Linux ARM64 required");
  const { version, url, sha512 } = await manifest(id);
  if (expected && expected !== version) throw Error("Version changed");
  const parent = join(dir, id);
  mkdirSync(parent, { recursive: true });
  if (current(dir, id) === version) return version;
  const tmp = mkdtempSync(join(parent, "setup-"));
  try {
    const file = join(tmp, "archive.tar.gz");
    const b = Buffer.from(await (await get(url)).arrayBuffer());
    if (createHash("sha512").update(b).digest("hex") !== sha512)
      throw Error("SHA512 mismatch");
    writeFileSync(file, b);
    await exec(
      "/usr/bin/tar",
      ["--no-same-owner", "--no-same-permissions", "-xzf", file, "-C", tmp],
      { timeout: 80000 },
    );
    const found = readdirSync(tmp, { recursive: true }).filter(
      (n) =>
        (basename(n) === names[id] ||
          (id === "antigravity" && basename(n) === "antigravity")) &&
        statSync(join(tmp, n)).isFile(),
    );
    if (found.length !== 1) throw Error("Invalid binary count " + found.length);
    const bin = join(tmp, found[0]);
    if (realpathSync(bin) !== join(realpathSync(tmp), found[0]))
      throw Error("Invalid path");
    chmodSync(bin, 0o700);
    const { stdout, stderr } = await exec(bin, ["--version"], {
      env: { HOME: tmp, PATH: "/usr/bin:/bin" },
      timeout: 30000,
    });
    if (!(stdout + stderr).includes(version)) throw Error("Version mismatch");
    mkdirSync(join(parent, version), { recursive: true });
    renameSync(bin, join(parent, version, names[id]));
    writeFileSync(join(parent, "active.next"), version);
    renameSync(join(parent, "active.next"), join(parent, "active"));
    return version;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
// This module can also be bundled into the hosted engine entry point.
if (import.meta.main && import.meta.url.endsWith("/arm.mjs"))
  for (const id of arm) console.log(id, await installArm(process.argv[2], id));
