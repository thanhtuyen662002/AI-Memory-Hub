import { readFileSync, existsSync } from "node:fs";
import { createPortal } from "./service.mjs";
import { web } from "./http.mjs";
import { rooms, engineCall } from "./rooms.mjs";
const dir = process.env.STATE_DIRECTORY;
if (!dir) throw Error("Missing state directory");
let workspace, newest;
try {
  newest = JSON.parse(readFileSync("public/Finora-Windows.json", "utf8")).at;
} catch {} // A website without a package for Windows.
const portal = createPortal(
  dir,
  readFileSync(process.env.CREDENTIALS_DIRECTORY + "/key"),
  (dir, key, db) =>
    (workspace = rooms(
      dir,
      key,
      db,
      engineCall(
        readFileSync(
          process.env.CREDENTIALS_DIRECTORY + "/engine",
          "utf8",
        ).trim(),
      ),
      existsSync("/opt/finora-web/model/model_quantized.onnx")
        ? "/opt/finora-web/model"
        : undefined,
      () => existsSync("/opt/finora-web/updating"),
      newest,
      { memoryOnly: true },
    )),
);
const seed = process.env.CREDENTIALS_DIRECTORY + "/initial";
if (existsSync(seed)) {
  const { email, digest } = JSON.parse(readFileSync(seed, "utf8"));
  try {
    portal.bootstrap(email, digest);
  } catch (e) {
    if (e.status !== 409) throw e;
  }
}
let saving = false;
async function snapshot() {
  if (saving) return;
  saving = true;
  try {
    await portal.snapshot();
  } catch {
    console.error("Snapshot failed");
  } finally {
    saving = false;
  }
}
setInterval(snapshot, 3600000);
const server = web(portal, "public", "https://memory.finora.io.vn");
server.listen(47840, "127.0.0.1");
process.once("SIGTERM", async () => {
  try {
    await workspace.drain();
    server.close(() => process.exit(0));
    // An open page asks again and again, which would keep its connection for good.
    setInterval(() => server.closeIdleConnections(), 200);
  } catch {
    console.error("Room sync during shutdown failed");
    process.exit(1);
  }
});
