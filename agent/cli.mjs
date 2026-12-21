import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { join, dirname, basename, resolve, sep } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
const exec = promisify(execFile);
const home = () => join(process.env.LOCALAPPDATA, "AI-Memory-Hub", "cli");
export const cliIds = ["codex", "antigravity", "claudecode"];
const pkg = {
  claudecode: "@anthropic-ai/claude-code-win32-x64",
  codex: "@openai/codex",
};
const exe = {
  codex: "codex.exe",
  antigravity: "agy.exe",
  claudecode: "claude.exe",
};
const setup = { windowsHide: true, timeout: 16000, maxBuffer: 128000 };
const match = /^\d+\.\d+\.\d+$/;
export function managed(id, root = home()) {
  if (!cliIds.includes(id)) return;
  try {
    const folder = join(root, id);
    const file = resolve(folder, readFileSync(join(folder, "active"), "utf8"));
    if (
      file.startsWith(folder + sep) &&
      basename(file) === exe[id] &&
      existsSync(file)
    )
      return file;
  } catch {}
}
export async function release(id) {
  if (
    !cliIds.includes(id) ||
    process.arch !== "x64" ||
    process.platform !== "win32"
  )
    throw Error("Cần Windows x64.");
  const address =
    id === "antigravity"
      ? "https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/windows_amd64.json"
      : "https://registry.npmjs.org/" + pkg[id].replace("/", "%2f") + "/latest";
  const r = await fetch(address, {
    signal: AbortSignal.timeout(12000),
    redirect: "error",
  });
  const v = await r.json();
  if (!r.ok || !match.test(v.version))
    throw Error("Chưa xác nhận được phiên bản CLI.");
  return v;
}
export async function version(file) {
  const { stdout, stderr } = await exec(file, ["--version"], setup);
  const v = (stdout + stderr).match(/\b\d+\.\d+\.\d+(?:-[a-z0-9.]+)?/i)?.[0];
  if (!v) throw Error("Không đọc được phiên bản.");
  return v;
}
async function agy(v, folder) {
  const f = join(folder, exe.antigravity);
  if (
    !/^https:\/\/storage\.googleapis\.com\/antigravity-public\/antigravity-cli\/[\w./-]+\.exe$/.test(
      v.url,
    ) ||
    !/^[a-f0-9]{128}$/.test(v.sha512)
  )
    throw Error("Nguồn tải chưa được xác minh.");
  const res = await fetch(v.url, {
    redirect: "error",
    signal: AbortSignal.timeout(180000),
  });
  if (!res.ok || Number(res.headers.get("content-length")) > 400000000)
    throw Error("Tải CLI thất bại.");
  const data = Buffer.from(await res.arrayBuffer());
  if (createHash("sha512").update(data).digest("hex") !== v.sha512)
    throw Error("Tệp tải về sai mã kiểm tra.");
  writeFileSync(f, data, { flag: "wx" });
  const ps = join(
    process.env.SystemRoot,
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  await exec(
    ps,
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "$env:PSModulePath=Join-Path $PSHOME 'Modules'; $s=Get-AuthenticodeSignature -LiteralPath $env:HUB_VERIFY_FILE; if($s.Status -ne 'Valid' -or $s.SignerCertificate.Subject -notmatch 'CN=Google LLC,'){exit 1}",
    ],
    { ...setup, timeout: 100000, env: { ...process.env, HUB_VERIFY_FILE: f } },
  );
  return f;
}
export async function install(id, expected, root = home()) {
  const v = await release(id);
  if (v.version !== expected)
    throw Error("Phiên bản vừa thay đổi. Hãy kiểm tra lại.");
  const parent = join(root, id);
  mkdirSync(parent, { recursive: true });
  const dir = mkdtempSync(join(parent, v.version + "-"));
  try {
    let file;
    if (id === "antigravity") file = await agy(v, dir);
    else {
      const npm = join(
        dirname(process.execPath),
        "node_modules",
        "npm",
        "bin",
        "npm-cli.js",
      );
      writeFileSync(join(dir, "package.json"), '{"private":true}');
      await exec(
        process.execPath,
        [
          npm,
          "install",
          "--prefix",
          dir,
          "--registry=https://registry.npmjs.org",
          "--ignore-scripts",
          "--include=optional",
          "--no-fund",
          "--no-audit",
          "--no-save",
          pkg[id] + "@" + v.version,
        ],
        { ...setup, cwd: dir, timeout: 250000 },
      );
      const found = readdirSync(join(dir, "node_modules"), {
        recursive: true,
      }).filter((x) => basename(x) === exe[id]);
      if (found.length !== 1)
        throw Error("Không tìm được chương trình trong gói cài đặt.");
      file = join(dir, "node_modules", found[0]);
    }
    if ((await version(file)) !== v.version)
      throw Error("Phiên bản không khớp.");
    writeFileSync(join(parent, "active.next"), file.slice(parent.length + 1));
    renameSync(join(parent, "active.next"), join(parent, "active"));
    return { version: v.version };
  } catch (e) {
    if (dirname(dir) === parent)
      rmSync(dir, { recursive: true, force: true, maxRetries: 2 });
    throw Error(
      "Cài đặt hoặc xác minh CLI thất bại. Kiểm tra mạng, dung lượng và npm. Bản cũ vẫn được giữ.",
      { cause: e },
    );
  }
}
