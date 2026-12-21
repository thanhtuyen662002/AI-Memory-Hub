import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { dir } from "./client.mjs";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
const root = "http://127.0.0.1:47830";
async function connected() {
  try {
    const token = readFileSync(join(dir, "browser"), "utf8").trim();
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
if (!existsSync(join(dir, "profile.json"))) {
  const { first } = await import("./first.mjs");
  const { server } = await first();
  await new Promise((ok) => server.once("close", ok));
  if (!existsSync(join(dir, "profile.json"))) process.exit(0);
}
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
const path = join(dir, "start.html");
const token = readFileSync(join(dir, "browser"), "utf8").trim();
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
