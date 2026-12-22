import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { dir } from "./client.mjs";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
const root = "http://127.0.0.1:47830";
async function connected(folder = dir) {
  try {
    const token = readFileSync(join(folder, "browser"), "utf8").trim();
    const nonce = crypto.randomUUID();
    const res = await fetch(root + "/hub/ready", {
      method: "POST",
      body: nonce,
      signal: AbortSignal.timeout(2000),
      redirect: "error",
    });
    const { createHmac } = await import("node:crypto");
    return (
      res.ok &&
      (await res.text()) ===
        createHmac("sha256", token).update(nonce).digest("hex")
    );
  } catch {
    return false;
  }
}
// A second vault may use the same Windows account, never the same live port.
if (!(await connected())) {
  const { createServer } = await import("node:net");
  const free = await new Promise((resolve) => {
    const probe = createServer();
    probe.once("error", () => resolve(false));
    probe.listen(47830, "127.0.0.1", () => probe.close(() => resolve(true)));
  });
  if (!free) {
    const other = join(
      dir,
      process.env.AIMH_PRIMARY === "1" ? ".." : "primary",
    );
    if (await connected(other)) {
      openPage(other);
      process.exit(0);
    }
    process.exit(2);
  }
}
if (!existsSync(join(dir, "profile.json"))) {
  const { first } = await import("./first.mjs");
  const { server } = await first();
  await new Promise((ok) => server.once("close", ok));
  if (!existsSync(join(dir, "profile.json"))) process.exit(0);
}
delete process.env.AIMH_VPS_FOLDER;
if (!(await connected())) {
  const child = spawn(process.execPath, ["agent/launch.mjs"], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
    cwd: fileURLToPath(new URL("..", import.meta.url)),
  });
  child.unref();
  for (let i = 0; i < 20; i++) {
    await delay(500);
    if (await connected()) break;
  }
}
if (!(await connected()))
  throw Error("Hub chưa sẵn sàng. Kiểm tra hồ sơ máy hoặc cổng 47830.");
openPage(dir);
function openPage(folder) {
  const path = join(folder, "start.html");
  const token = readFileSync(join(folder, "browser"), "utf8").trim();
  if (!/^[a-f0-9]{64}$/.test(token)) throw Error("Hồ sơ không hợp lệ");
  writeFileSync(
    path,
    '<!doctype html><meta name="referrer" content="no-referrer"><meta http-equiv="refresh" content="0;url=' +
      root +
      "/#unlock/" +
      token +
      '">',
    { mode: 0o600 },
  );
  spawn("explorer.exe", [path], {
    windowsHide: true,
    detached: true,
    stdio: "ignore",
  }).unref();
}
