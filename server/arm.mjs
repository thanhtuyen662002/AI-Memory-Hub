import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { basename, join, relative } from "node:path";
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
// Codex reads files and runs commands through these. Without the first, every
// tool call its current models make fails.
export const helpers = {
  codex: { "codex-code-mode-host": "bin", rg: "codex-path" },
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
export async function manifest(id, pinned) {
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
    const info = await (await get(prefix + (pinned || "latest"))).json();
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
export function helpersOf(dir, id) {
  const folder = join(dir, id, current(dir, id));
  return Object.keys(helpers[id] || {}).map((n) => join(folder, n)).filter((f) => existsSync(f));
}
// Older installs kept only the main program. Add what it is missing, from the
// same version and checked against the same published hash.
export async function repairArm(dir, updates = {}, install = installArm) {
  for (const id of Object.keys(helpers)) {
    const version = current(dir, id);
    if (!version || helpersOf(dir, id).length >= Object.keys(helpers[id]).length) continue;
    // Share the owner's update lock, so a repair never undoes an upgrade.
    if (Object.values(updates).includes("Đang cài…")) return;
    updates[id] = "Đang cài…";
    try {
      await install(dir, id, version, version);
    } finally {
      delete updates[id];
    }
  }
}
export async function installArm(dir, id, expected, pinned) {
  if (process.arch !== "arm64" || process.platform !== "linux")
    throw Error("Linux ARM64 required");
  const { version, url, sha512 } = await manifest(id, pinned);
  if (expected && expected !== version) throw Error("Version changed");
  const parent = join(dir, id);
  mkdirSync(parent, { recursive: true });
  const extras = Object.entries(helpers[id] || {});
  if (current(dir, id) === version && helpersOf(dir, id).length === extras.length)
    return version;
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
    for (const [name, folder] of extras) {
      const file = join(bin, "..", "..", folder, name);
      if (!statSync(file).isFile() || realpathSync(file) !== join(realpathSync(tmp), relative(tmp, file)))
        throw Error("Missing helper " + name);
      chmodSync(file, 0o700);
      renameSync(file, join(parent, version, name));
    }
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
