import { createWebServer, origin } from "./web.mjs";
import { Semantic } from "./semantic.mjs";
import { Hub } from "./hub.mjs";
import { drain } from "./hook.mjs";

import { spawn } from "node:child_process";
import { configureVaultSwitch } from "./vault-switch.mjs";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { probe } from "./probe.mjs";
import { setTimeout as delay } from "node:timers/promises";
import { dir } from "./client.mjs";
import { Gate } from "./gate.mjs";
import { MemberLink } from "./member.mjs";
import { LaptopMerge } from "./merge.mjs";
const profile = JSON.parse(
  readFileSync(join(dir, "profile.json"), "utf8").replace(/^\uFEFF/, ""),
);
const { ip, key, member } = profile;
const link = member ? new MemberLink(dir, ip) : null;
const secret = readFileSync(join(dir, "access"), "utf8").trim();
if (!/^\d+\.\d+\.\d+\.\d+$/.test(ip) || !/^[a-f0-9]{64}$/.test(secret))
  throw Error("Invalid configuration");

const remote = "http://127.0.0.1:47832";

let closing = false,
  ssh,
  ready = false;
const auth = { Authorization: "Bearer " + secret };
function connect() {
  ready = false;
  ssh = spawn(
    join(process.env.SystemRoot, "System32", "OpenSSH", "ssh.exe"),
    [
      "-N",
      "-T",
      "-a",
      "-i",
      key,
      "-o",
      "ConnectTimeout=8",
      "-o",
      "BatchMode=yes",
      "-o",
      "IdentitiesOnly=yes",
      "-o",
      "StrictHostKeyChecking=yes",
      "-o",
      "HostKeyAlgorithms=ssh-ed25519",
      "-o",
      "UserKnownHostsFile=" + join(dir, "oracle_hosts"),
      "-o",
      "ServerAliveInterval=15",
      "-o",
      "ServerAliveCountMax=2",
      "-o",
      "ExitOnForwardFailure=yes",
      "-L",
      "127.0.0.1:47832:127.0.0.1:47831",
      "opc@" + ip,
    ],
    { windowsHide: true, stdio: "ignore" },
  );
  const child = ssh;
  child.once("close", () => {
    ready = false;
    if (!closing) setTimeout(connect, 5000);
  });
  child.once("error", () => {
    ready = false;
  });
  // Wait for the SSH client to establish the local listener before sending data.
  (async () => {
    for (let i = 0; i < 32 && child.exitCode === null && ssh === child; i++) {
      await delay(400);
      try {
        const r = await fetch(remote + "/", {
          signal: AbortSignal.timeout(2000),
          redirect: "error",
        });
        if (r.status === 403 && child.exitCode === null && child === ssh) {
          ready = true;
          return;
        }
      } catch {}
    }
    if (child === ssh && !ready) child.kill();
  })();
}
async function call(path, data) {
  if (link) {
    const deviceToken = readFileSync(join(dir, "access"), "utf8").trim();
    if (path === "/api/sync" && hub.suspended)
      return new Response(null, { status: 403 });
    const r = await link.call(path, data, deviceToken);
    if (
      path === "/api/sync" &&
      r.status === 403 &&
      deviceToken === readFileSync(join(dir, "access"), "utf8").trim()
    ) {
      hub.suspended = true;
      gate.lock();
    }
    return r;
  }
  if (!ready) throw Error("Tunnel offline");
  return fetch(remote + path, {
    method: data ? "POST" : "GET",
    headers: auth,
    body: data,
    redirect: "error",
    signal: AbortSignal.timeout(path === "/api/hybrid" ? 40000 : 10000),
  });
}
const hub = new Hub(dir, call);
hub.member = member;
hub.suspended = !!member && /^0{64}$/.test(secret);
const gate = new Gate(hub, profile, call);
hub.semantic = new Semantic(hub.log);
setInterval(() => !hub.suspended && drain().catch(() => {}), 45000);
const server = createWebServer(hub, gate, call, probe);
const primary = process.env.AIMH_PRIMARY === "1";
if (primary && profile.direct === "primary" && member)
  hub.merger = new LaptopMerge(hub);
if (primary || profile.direct === "separate") {
  configureVaultSwitch(gate, dir, primary);
  gate.switchVault = () => {
    if (closing) return;
    closing = true;
    server.close();
    link?.close();
    ssh?.kill();
    spawn(process.execPath, ["agent/open.mjs"], {
      env: { ...process.env, AIMH_PRIMARY: primary ? "laptop" : "1" },
      stdio: "ignore",
      windowsHide: true,
      detached: true,
    }).unref();
    process.exit();
  };
}
server.on("error", () => process.exit(1));
server.listen(47830, "127.0.0.1", async () => {
  if (link) ready = true;
  else connect();
  setInterval(() => {
    for (const [id, t] of gate.sessions)
      if (t <= Date.now()) gate.sessions.delete(id);
    if (gate.email && !gate.sessions.size) gate.lock();
  }, 10000);
  const tick = () =>
    !hub.suspended &&
    hub.inbox.tick().catch(() => console.error("Inbox unavailable"));
  setInterval(tick, 20000);
  setInterval(() => {
    if (hub.canReceive()) hub.connector.pulse().catch(() => {});
    void hub.connector.roster();
  }, 6000);
  setInterval(() => {
    if (hub.canReceive()) void hub.connector.mirror.tick();
  }, 10000);
  setInterval(
    () => !hub.suspended && hub.inbox.desktop.tick().catch(() => {}),
    8000,
  );
  setTimeout(tick, 4000);
  console.log(origin);
  drain().catch(() => {});
  for (let i = 0; i < 45 && !ready; i++) await delay(400);
  if (ready) {
    try {
      await gate.boot();
      hub.sync().catch(() => {});

      const r = await call("/api/status");
      console.log("Initial scan", r.status);
    } catch {
      console.error("Scan failed");
    }
  }
});
function close() {
  closing = true;
  link?.close();
  ssh?.kill();
  server.close();
  process.exit();
}
for (const sig of ["SIGINT", "SIGTERM"]) process.once(sig, close);
