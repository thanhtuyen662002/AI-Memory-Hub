import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import {
  existsSync,
  readFileSync,
  mkdirSync,
  writeFileSync,
  unlinkSync,
  readdirSync,
  statSync,
} from "node:fs";
import { installCli, versions, quotas, loginCli } from "./quota.mjs";
import { claudePath, installed, locate } from "./runner.mjs";
import { webSources } from "./ingest.mjs";
import { pack } from "./transfer.mjs";
import { seal, open, stable } from "./log.mjs";
const root = fileURLToPath(new URL("..", import.meta.url));
const extension = join(root, "extension");
const pub = JSON.parse(
  readFileSync(join(extension, "manifest.json"), "utf8"),
).key;
export const extensionId = createHash("sha256")
  .update(Buffer.from(pub, "base64"))
  .digest("hex")
  .slice(0, 32)
  .replace(/./g, (c) => String.fromCharCode(97 + parseInt(c, 16)));
const startup = join(
  process.env.APPDATA || "",
  "Microsoft",
  "Windows",
  "Start Menu",
  "Programs",
  "Startup",
  "AI Memory Hub.vbs",
);
const exec = promisify(execFile);
const opt = { cwd: root, timeout: 20000, windowsHide: true };
const location = (dir, id) =>
  webSources.includes(id)
    ? join(dir, "inbox", id)
    : id === "extension"
      ? extension
      : id === "backups"
        ? join(dir, "backups")
        : null;
function showFolder(folder) {
  if (!folder) throw Error("Chọn đúng thư mục.");
  mkdirSync(folder, { recursive: true });
  const child = spawn(join(process.env.SystemRoot, "explorer.exe"), [folder], {
    windowsHide: true,
    stdio: "ignore",
    detached: true,
  });
  child.on("error", () => {});
  child.unref();
}
export function loadGemini(hub) {
  const p = join(hub.dir, "gemini.sealed");
  if (existsSync(p)) {
    const v = open(hub.log.key, JSON.parse(readFileSync(p, "utf8")));
    process.env.GEMINI_API_KEY = v.apiKey;
    process.env.HUB_GEMINI_MODEL = v.model;
  }
}
// Looking for them can take a second, and it blocks the Hub.
let found;
function programs() {
  if (!found || Date.now() - found.at > 600000)
    found = { at: Date.now(), list: ["codex", "antigravity", "claudecode"].filter(installed) };
  return [...found.list, ...(process.env.GEMINI_API_KEY ? ["gemini"] : [])];
}
// The AI programs opened in this folder know this Hub, by what "setup" wrote there.
export function linked(folder, project) {
  try {
    const { args } = JSON.parse(readFileSync(join(folder, ".mcp.json"), "utf8")).mcpServers["memory-hub"];
    return args[0] === join(root, "agent", "mcp.mjs") && args[1] === project;
  } catch {
    return false;
  }
}
export function lastCopy(dir) {
  try {
    const name = readdirSync(dir).filter((n) => /^\d{4}-\d\d-\d\d\.sqlite$/.test(n)).sort().at(-1);
    return name && statSync(join(dir, name)).mtimeMs;
  } catch {}
}
export async function settings(hub, project, a) {
  const dir = hub.dir;
  switch (a.action) {
    case "quotas":
      return quotas(hub, a.force === true);
    case "versions":
      return versions();
    case "installCli":
      found = undefined;
      return installCli(hub, a.id, a.version);
    case "loginCli":
      return loginCli(hub, a.id);
    case "state":
      return {
        programs: programs(),
        linked: linked(hub.bindings[stable("workspace:" + project)]?.folder || "", project),
        backup: lastCopy(join(dir, "backups")),
        sources: hub.inbox.status(),
        member: !!hub.member,
        aiInstalled:
          ["onnxruntime-node", "@huggingface/tokenizers", "yauzl"].every((n) =>
            existsSync(join(root, "node_modules", n, "package.json")),
          ) &&
          existsSync(claudePath) &&
          existsSync(
            join(
              root,
              "node_modules",
              "@modelcontextprotocol",
              "sdk",
              "package.json",
            ),
          ),
        startup: existsSync(startup),
        extension,
        gemini: !!process.env.GEMINI_API_KEY,
        model: process.env.HUB_GEMINI_MODEL || "",
        login: hub.login || "",
        loginStatus: hub.loginStatus,
        installing: !!hub.installing,
        online: hub.online,
      };
    case "folder":
      showFolder(location(dir, a.id));
      return;
    case "watch": {
      const alias = String(a.alias || "Chính").trim();
      if (!alias || alias.length > 50 || /[\r\n]/.test(alias))
        throw Error("Bí danh không hợp lệ.");
      await hub.inbox.configure(a.id, project, alias, a.mode);
      return;
    }
    case "option":
      // "wide" counts for the whole PC, not for one project.
      if (a.on === true && a.key !== "wide" && hub.inbox.settings[a.id]?.project !== project)
        throw Error("Chọn đúng dự án nhận hội thoại trước khi cấp quyền.");
      hub.inbox.option(a.id, a.key, a.on === true);
      return;
    // What the Hub and the AI programs take on the disk of this PC.
    case "storage": {
      const store = hub.connector.desk?.storage;
      if (!store) throw Error("Chỉ Hub Windows xem được dung lượng trên máy.");
      if (a.clean !== undefined) {
        if (a.confirm !== true) throw Error("Xác nhận phần cần dọn.");
        await store.clean(a.clean);
      }
      if (a.gather) {
        if (a.confirm !== true) throw Error("Xác nhận chỗ lưu.");
        store.gather();
      }
      if (a.move !== undefined || a.dropOld) {
        if (a.confirm !== true) throw Error("Xác nhận chỗ lưu.");
        if (a.dropOld) await store.place?.dropOld();
        else return store.move(a.move);
        if (store.data) store.data.at = 0;
      }
      return store.state();
    }
    case "scan":
      if (!hub.inbox.settings[a.id]?.enabled) throw Error("Chưa chọn nguồn.");
      void hub.inbox.scan(a.id).catch(() => {});
      return;
    case "installAi": {
      if (hub.runs.size || hub.installing)
        throw Error("Hãy đợi tác vụ hiện tại hoàn tất.");
      if (
        ["onnxruntime-node", "@huggingface/tokenizers", "yauzl"].every((n) =>
          existsSync(join(root, "node_modules", n, "package.json")),
        ) &&
        existsSync(claudePath) &&
        existsSync(
          join(
            root,
            "node_modules",
            "@modelcontextprotocol",
            "sdk",
            "package.json",
          ),
        )
      )
        return;
      hub.installing = true;
      try {
        const npm = join(
          dirname(process.execPath),
          "node_modules",
          "npm",
          "bin",
          "npm-cli.js",
        );
        await exec(
          process.execPath,
          [
            npm,
            "install",
            "--ignore-scripts",
            "--omit=dev",
            "--no-audit",
            "--no-fund",
            "--no-save",
          ],
          { ...opt, timeout: 240000 },
        );
      } catch {
        throw Error(
          "Không cài được thành phần. Kiểm tra Node.js, npm và kết nối mạng.",
        );
      } finally {
        hub.installing = false;
      }
      return;
    }
    case "setup":
      if (project.startsWith("-")) throw Error("Đổi tên dự án.");
      try {
        await exec(process.execPath, ["agent/setup-project.mjs", project], opt);
      } catch {
        throw Error(
          "Chưa thiết lập được. Kiểm tra thư mục dự án và cấu hình JSON.",
        );
      }
      return;
    case "extension": {
      if (!["Chrome", "Edge"].includes(a.browser))
        throw Error("Chọn trình duyệt.");
      const ps = join(
        process.env.SystemRoot,
        "System32",
        "WindowsPowerShell",
        "v1.0",
        "powershell.exe",
      );
      try {
        await exec(
          ps,
          [
            "-NoProfile",
            "-NonInteractive",
            "-File",
            join(root, "ops", "Install-Extension.ps1"),
            "-ExtensionId",
            extensionId,
            "-Browser",
            a.browser,
          ],
          opt,
        );
      } catch {
        throw Error(
          "Không đăng ký được tiện ích. Kiểm tra quyền PowerShell của tài khoản Windows.",
        );
      }
      showFolder(extension);
      return;
    }
    case "startup": {
      if (a.on === true) {
        const q = (x) => '"' + x.replaceAll('"', '""') + '"';
        const script =
          'Set sh = CreateObject("WScript.Shell")\r\nsh.CurrentDirectory = ' +
          q(root) +
          '\r\nsh.Environment("Process")("AIMH_PRIMARY") = "' +
          (process.env.AIMH_PRIMARY === "1" ? "1" : "0") +
          '"\r\nsh.Run ' +
          q('"' + process.execPath + '" agent/launch.mjs') +
          ", 0, False\r\n";
        mkdirSync(join(startup, ".."), { recursive: true });
        writeFileSync(startup, "\uFEFF" + script, "utf16le");
      } else if (existsSync(startup)) unlinkSync(startup);
      return;
    }
    case "pair": {
      if (hub.member) throw Error("Dùng tệp mời và đăng nhập trên máy mới.");
      if (
        typeof a.pass !== "string" ||
        a.pass.length > 512 ||
        /[\r\n]/.test(a.pass)
      )
        throw Error("Mật khẩu không hợp lệ.");
      return { data: pack(dir, a.pass) };
    }
    case "gemini": {
      const p = join(dir, "gemini.sealed");
      if (a.remove === true) {
        if (existsSync(p)) unlinkSync(p);
        delete process.env.GEMINI_API_KEY;
        delete process.env.HUB_GEMINI_MODEL;
        return;
      }
      const model = String(a.model || "gemini-3.5-flash").trim();
      const apiKey = String(a.apiKey || "").trim();
      if (!/^[a-z0-9.-]{3,90}$/.test(model) || !/^[\w-]{15,300}$/.test(apiKey))
        throw Error("Kiểm tra lại khóa API và tên model.");
      const x = { id: "gemini", kind: "local-settings" };
      writeFileSync(
        p,
        JSON.stringify({ ...x, blob: seal(hub.log.key, x, { apiKey, model }) }),
        { mode: 0o600 },
      );
      loadGemini(hub);
      return;
    }
    case "claude": {
      if (hub.login === "Đang chờ xác nhận trong trình duyệt") return;
      hub.login = "Đang chờ xác nhận trong trình duyệt";
      exec(locate("claudecode"), ["auth", "login"], {
        ...opt,
        timeout: 240000,
      }).then(
        () => (hub.login = "Đã đăng nhập Claude Code"),
        () => (hub.login = "Chưa hoàn tất đăng nhập. Hãy thử lại."),
      );
      return;
    }
    default:
      throw Error("Thao tác không hợp lệ.");
  }
}
