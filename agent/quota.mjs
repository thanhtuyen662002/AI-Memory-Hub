import { createInterface } from "node:readline";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { cliIds, version, managed, release, install } from "./cli.mjs";
import { locate } from "./runner.mjs";
import { agyLimits, codexLimits, claudeMeter } from "./meter.mjs";
const exec = promisify(execFile);
const opts = {
  cwd: tmpdir(),
  windowsHide: true,
  timeout: 18000,
  maxBuffer: 256000,
};
function codex(file) {
  return new Promise((resolve, reject) => {
    const c = spawn(file, ["app-server"], {
      ...opts,
      stdio: ["pipe", "pipe", "ignore"],
    });
    const stop = () => {
      c.stdin.end();
      const timer = setTimeout(() => {
        if (c.exitCode === null) c.kill();
      }, 1500);
      timer.unref();
    };
    c.once("error", reject);
    c.once("close", () => reject(Error("offline")));
    c.stdin.on("error", () => {});
    const send = (v) =>
      c.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...v }) + "\n");
    createInterface({ input: c.stdout }).on("line", (line) => {
      try {
        const e = JSON.parse(line);
        if (e.id === 1) {
          send({ method: "initialized" });
          send({ id: 2, method: "account/rateLimits/read" });
        }
        if (e.id === 2) {
          resolve(codexLimits(e.result));
          stop();
        }
      } catch {}
    });
    send({
      method: "initialize",
      id: 1,
      params: { clientInfo: { name: "memory_hub", version: "1.1.0" } },
    });
  });
}
async function read(id) {
  const item = { id, limits: [], at: Date.now(), message: "" };
  try {
    const file = locate(id);
    if (!existsSync(file)) throw Error();
    item.installed = true;
    if (id === "codex") item.limits = await codex(file);
    if (id === "antigravity")
      item.limits = agyLimits(
        JSON.parse((await exec(file, ["usage", "--json"], opts)).stdout),
      );
    if (id === "claudecode") {
      const raw = await exec(file, ["auth", "status", "--json"], opts).then(
        (r) => r.stdout,
        (e) => e.stdout,
      );
      if (JSON.parse(raw).loggedIn === false) {
        claudeMeter.clear();
        item.message = "Chưa đăng nhập Claude Code.";
      } else {
        item.limits = [...claudeMeter.values()].filter(
          (x) => x.reset > Date.now() && Date.now() - x.at < 3600000,
        );
        if (!item.limits.length)
          item.message = "Chờ CLI gửi hạn mức trong lượt chat tiếp theo.";
      }
    }
    if (!item.limits.length && !item.message)
      item.message = "Chưa có dữ liệu hạn mức. Kiểm tra đăng nhập CLI.";
  } catch {
    item.message = item.installed
      ? "Không đọc được hạn mức. Kiểm tra mạng và đăng nhập."
      : "Chưa cài trên máy này.";
  }
  return item;
}
export async function quotas(hub, force = false) {
  if (hub.meterTask) return hub.meterTask;
  if (hub.meter && Date.now() - hub.meter.at < (force ? 4000 : 60000))
    return hub.meter;
  hub.meterTask = Promise.all(cliIds.map(read))
    .then((agents) => (hub.meter = { agents, at: Date.now() }))
    .finally(() => {
      hub.meterTask = null;
    });
  return hub.meterTask;
}
export async function versions() {
  return Promise.all(
    cliIds.map(async (id) => {
      let file;
      try {
        file = locate(id);
      } catch {}
      const [current, latest] = await Promise.all([
        file && existsSync(file) ? version(file).catch(() => "") : "",
        release(id)
          .then((v) => v.version)
          .catch(() => ""),
      ]);
      return { id, current, latest, managed: !!managed(id) };
    }),
  );
}
export async function installCli(hub, id, v) {
  if (!cliIds.includes(id)) throw Error("CLI không được hỗ trợ.");
  if (hub.installing || hub.runs.size || hub.meterTask)
    throw Error("Đợi tác vụ đang chạy hoàn tất rồi thử lại.");
  hub.installing = true;
  try {
    const r = await install(id, v);
    hub.meter = null;
    return r;
  } finally {
    hub.installing = false;
  }
}
export async function loginCli(hub, id) {
  if (!cliIds.includes(id) || hub.installing || hub.loginBusy)
    throw Error("Đang bận hoặc CLI chưa hợp lệ.");
  const file = locate(id);
  if (!existsSync(file)) throw Error("Hãy cài CLI trước.");
  hub.loginBusy = true;
  hub.loginStatus = { id, text: "Đang chờ xác nhận trong trình duyệt…" };
  exec(file, id === "claudecode" ? ["auth", "login"] : ["login"], {
    ...opts,
    timeout: 240000,
  })
    .then(
      () => {
        hub.loginStatus = { id, text: "Đã đăng nhập." };
      },
      () => {
        hub.loginStatus = {
          id,
          text: "Chưa đăng nhập được. Hãy kiểm tra trình duyệt và thử lại.",
        };
      },
    )
    .finally(() => {
      hub.loginBusy = false;
      hub.meter = null;
      claudeMeter.clear();
    });
}
