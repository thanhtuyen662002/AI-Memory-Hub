import { managed } from "./cli.mjs";
import { claudePath } from "./runner.mjs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { valid } from "../server/schema.mjs";
const exec = promisify(execFile);
const home = homedir();
const system = join(process.env.SystemRoot || "C:\\Windows", "System32");
const ps = join(system, "WindowsPowerShell", "v1.0", "powershell.exe");
const env = Object.fromEntries(
  Object.entries(process.env).filter(([k]) =>
    /^(path|systemroot|windir|localappdata|appdata|programfiles|temp|tmp|userprofile|homedrive|homepath|pathext|psmodulepath|codex_home)$/i.test(
      k,
    ),
  ),
);
async function run(file, args) {
  try {
    const { stdout, stderr } = await exec(file, args, {
      timeout: 10000,
      maxBuffer: 512 * 1024,
      windowsHide: true,
      cwd: home,
      env,
    });
    return stdout + " " + stderr;
  } catch (e) {
    if (args[0] === "auth" && /"loggedIn"\s*:\s*false/.test(e.stdout || ""))
      return '"loggedIn":false';
    return e.code === 1 && /not logged in/i.test(e.stderr || "")
      ? "Not logged in"
      : "";
  }
}
const empty = () => ({
  version: null,
  found: false,
  login: "unknown",
  hook: false,
  stream: false,
});
async function cli(id, cmd, hook) {
  const item = empty();
  item.hook = existsSync(join(home, ...hook));
  if (id === "claudecode") {
    try {
      const config = JSON.parse(
        readFileSync(join(home, ".claude", "settings.json"), "utf8"),
      );
      item.hook = Object.keys(config.hooks || {}).length > 0;
    } catch {
      item.hook = false;
    }
  }
  const where = await run(join(system, "where.exe"), [cmd + ".exe"]);
  const paths = where
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((p) => /^[a-z]:\\/i.test(p));
  if (cmd === "claude") paths.push(join(home, ".local", "bin", "claude.exe"));
  if (cmd === "agy")
    paths.push(join(process.env.LOCALAPPDATA, "agy", "bin", "agy.exe"));
  if (cmd === "codex" && !paths.some((path) => path.includes("WindowsApps"))) {
    const app = (
      await run(ps, [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "(Get-AppxPackage OpenAI.Codex).InstallLocation",
      ])
    ).trim();
    if (
      app.startsWith(
        join(process.env.ProgramFiles, "WindowsApps", "OpenAI.Codex_"),
      )
    )
      paths.push(join(app, "app", "resources", "codex.exe"));
  }
  const file =
    managed(id) ||
    (cmd === "claude" && existsSync(claudePath)
      ? claudePath
      : paths.find(
          (p) =>
            existsSync(p) &&
            !/WindowsApps\\Claude_|AnthropicClaude/i.test(p) &&
            (p
              .toLowerCase()
              .startsWith((home + "\\.local\\bin\\").toLowerCase()) ||
              p
                .toLowerCase()
                .startsWith(
                  (home + "\\AppData\\Local\\agy\\bin\\").toLowerCase(),
                ) ||
              p
                .toLowerCase()
                .startsWith(
                  (
                    home + "\\AppData\\Local\\Microsoft\\WindowsApps\\"
                  ).toLowerCase(),
                ) ||
              p
                .toLowerCase()
                .startsWith((process.env.ProgramFiles + "\\").toLowerCase())),
        ));
  if (!file) return item;
  const version = await run(file, ["--version"]);
  item.version =
    version.match(/\b\d+(?:[.-](?:\d+|alpha|beta|rc)){1,8}\b/)?.[0] || null;
  item.found = true;
  const help = await run(
    file,
    id === "codex" ? ["exec", "--help"] : ["--help"],
  );
  item.stream =
    id === "codex" ? /--json\b/.test(help) : help.includes("stream-json");
  if (id === "claudecode") {
    const auth = await run(file, ["auth", "status", "--json"]);
    item.login = /"loggedIn"\s*:\s*true/.test(auth)
      ? "signedIn"
      : /"loggedIn"\s*:\s*false/.test(auth)
        ? "signedOut"
        : "unknown";
  }
  if (id === "codex") {
    const auth = await run(file, ["login", "status"]);
    item.login = /not logged in/i.test(auth)
      ? "signedOut"
      : /logged in/i.test(auth)
        ? "signedIn"
        : "unknown";
  }
  return item;
}
export async function probe() {
  if (process.platform !== "win32") throw Error("Windows required");
  const [desktop, claudecode, codex, antigravity] = await Promise.all([
    run(ps, [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      `foreach($p in (Get-AppxPackage | Where-Object { $_.Name -in @('Claude','OpenAI.ChatGPT','OpenAI.Codex') })){Write-Output ($p.Name+'='+$p.Version)}`,
    ]),
    cli("claudecode", "claude", [".claude", "hooks.json"]),
    cli("codex", "codex", [".codex", "hooks.json"]),
    cli("antigravity", "agy", [".gemini", "config", "hooks.json"]),
  ]);
  const app = (re) => {
    const version = desktop.match(re)?.[1] || null;
    return { ...empty(), version, found: !!version };
  };
  const claude = app(/^Claude=([\d.]+)/im),
    openai = app(/^OpenAI\.(?:ChatGPT|Codex)=([\d.]+)/im);
  const data = {
    at: Date.now(),
    sources: {
      claude,
      claudecode,
      openai,
      codex,
      gemini: empty(),
      antigravity,
    },
  };
  if (!valid(data)) throw Error("Unexpected source metadata");
  return data;
}
if (import.meta.main) console.log(JSON.stringify(await probe(), null, 2));
