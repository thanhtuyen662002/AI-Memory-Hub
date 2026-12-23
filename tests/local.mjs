// Serve the production Windows HTTP handler with a temporary vault, sample
// device capabilities and an in-process ledger. Never attach to a live Hub.
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createWebServer } from "../agent/web.mjs";
import { Ledger } from "../server/ledger.mjs";
import { Gate } from "../agent/gate.mjs";

const base = mkdtempSync(join(tmpdir(), "aimh-edge-"));
process.env.LOCALAPPDATA = base;
process.env.HUB_LOCAL_TEST = "1";
delete process.env.HUB_ARM_TEST;
const { Hub } = await import("../agent/hub.mjs");
const dir = join(base, "AI-Memory-Hub");
mkdirSync(dir);
const ledger = new Ledger(base);
const call = async (path, body) => {
  if (path === "/api/sync") return Response.json(ledger.sync(JSON.parse(body)));
  if (path === "/api/account" && JSON.parse(body).op === "owner")
    return Response.json({ email: "" });
  if (path === "/api/status")
    return Response.json({
      server: {
        at: Date.now(),
        os: "Linux (mẫu)",
        arch: "arm64",
        cpu: 2,
        ram: 8e9,
        available: 4e9,
        disk: 40e9,
        free: 20e9,
        uptime: 3600,
      },
    });
  throw Error("Dịch vụ ngoài phạm vi thử nghiệm");
};
const hub = new Hub(dir, call);
hub.inbox.home = base;
const probe = async () => ({
  at: Date.now(),
  sources: Object.fromEntries(
    ["claude", "claudecode", "openai", "codex", "gemini", "antigravity"].map(
      (id) => [id, { found: id !== "gemini", stream: id === "codex" }],
    ),
  ),
});
const server = createWebServer(hub, new Gate(hub, {}, call), call, probe);
try {
  // A free port, never the one of the Hub that this PC may be running. So
  // several suites can also run at the same time, one per process.
  server.listen(process.env.HUB_PORT || 0, "127.0.0.1");
  await once(server, "listening");
  process.env.HUB_PORT = server.address().port;
  hub.origin = "http://127.0.0.1:" + server.address().port;
  const suites = [
    "browser",
    "studio",
    "library",
    "responsive",
    "hybrid-ui",
    "peers-ui",
    "mirror-ui",
    "desk-ui",
    "merge-ui",
    "switch-ui",
  ];
  if (process.argv[2] && !suites.includes(process.argv[2]))
    throw Error("Unknown Edge suite");
  for (const suite of suites) {
    if (process.argv[2] && suite !== process.argv[2]) continue;
    if (suite === "merge-ui") {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
    const child = spawn(process.execPath, ["tests/" + suite + ".mjs"], {
      stdio: "inherit",
      windowsHide: true,
    });
    const [code] = await once(child, "exit");
    if (code !== 0) throw Error("Edge · " + suite);
  }
} finally {
  server.close();
  server.closeAllConnections();
  clearInterval(hub.poll);
  clearInterval(hub.heartbeat);
  clearTimeout(hub.timer);
  await hub.log.syncing?.catch(() => {});
  hub.log.db.close();
  ledger.db.close();
  rmSync(base, { recursive: true, force: true, maxRetries: 4 });
}
