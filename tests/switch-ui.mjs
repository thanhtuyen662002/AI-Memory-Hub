// Exercise a real pairing popup without touching the user's listening Hub.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hub } from "../agent/hub.mjs";
import { Gate } from "../agent/gate.mjs";
import { configureVaultSwitch } from "../agent/vault-switch.mjs";
import { createWebServer, origin } from "../agent/web.mjs";
const dir = mkdtempSync(join(tmpdir(), "aimh-switch-"));
const call = async (path, raw) => {
  if (path === "/api/sync")
    return Response.json({ items: [], head: 0, ack: [] });
  throw Error("No external requests");
};
const hub = new Hub(dir, call);
hub.inbox.home = dir;
const gate = new Gate(
  hub,
  { direct: "separate", email: "sample@example.test", member: "test" },
  call,
);
configureVaultSwitch(gate, dir, false);
let switches = 0;
gate.switchVault = () => switches++;
writeFileSync(join(dir, "enrolled"), String(Date.now() + 60000));
const server = createWebServer(hub, gate, call, async () => ({}));
const browser = await chromium.launch({ channel: "msedge" });
try {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port;
  // Translate only our disposable server's local origin to Hub's normal port.
  server.prependListener("request", (req) => {
    if (req.headers.host === new URL(url).host)
      req.headers.host = new URL(origin).host;
    if (req.headers.origin === url) req.headers.origin = origin;
  });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url + "/#unlock/" + hub.token);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).last().click();
  await click("Tài khoản và thành viên");
  await page.getByText("Kho chính chưa được ghép").waitFor();
  const blocked = await page.evaluate(
    async () =>
      (
        await fetch("/hub/account", {
          method: "POST",
          headers: { "X-Hub-Session": localStorage.getItem("hub-session") },
          body: JSON.stringify({ op: "switchVault" }),
        })
      ).status,
  );
  assert.equal(blocked, 400);
  const popup = page.waitForEvent("popup");
  await click("Ghép kho chính");
  const tab = await popup;
  await tab
    .getByRole("heading", { name: "Kết nối Memory Hub" })
    .waitFor({ timeout: 7000 });
  await tab.close();
  assert.equal(switches, 0);
  assert.equal(gate.sessions.size, 1);
  await page.keyboard.press("Escape");
  await page.getByLabel("Tin nhắn", { exact: true }).fill("draft");
  await click("Tài khoản và thành viên");
  await page.getByText("Kho chính chưa được ghép").waitFor();
  assert.equal(await page.locator(".signPage").count(), 0);
  const other = join(dir, "primary");
  writeFileSync(
    join(other, "profile.json"),
    JSON.stringify({ ip: "192.0.2.1", member: "test2" }),
  );
  assert.equal(gate.vaultState(), "incomplete");
  for (const name of ["access", "vault.key", "oracle_hosts", "link.key"])
    writeFileSync(join(other, name), "fixture");
  assert.equal(gate.vaultState(), "ready");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await click("Mở kho chính");
  await click("Xác nhận đổi kho");
  await page.getByText("Đã đóng phiên cũ").waitFor();
  assert.equal(switches, 1);
  assert.equal(gate.sessions.size, 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS separate vault remains unlocked on missing profile, cancel popup and switch only to paired profile",
  );
} finally {
  gate.lock();
  await browser.close();
  clearInterval(hub.poll);
  clearInterval(hub.heartbeat);
  server.closeAllConnections();
  server.close();
  await hub.log.syncing?.catch(() => {});
  hub.log.db.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
}
