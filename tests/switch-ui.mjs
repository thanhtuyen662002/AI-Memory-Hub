// A laptop with data of its own, not joined with the PC yet. Nothing may leave
// that data before the other side is complete, and then only after a question.
import assert from "node:assert/strict";
import cp from "node:child_process";
import { once } from "node:events";
import { syncBuiltinESMExports } from "node:module";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { edge, tidy } from "./merge-fixture.mjs";
import { Hub } from "../agent/hub.mjs";
import { Gate } from "../agent/gate.mjs";
import { configureVaultSwitch } from "../agent/vault-switch.mjs";
import { createWebServer } from "../agent/web.mjs";
assert.equal(process.env.HUB_LOCAL_TEST, "1");
const dir = mkdtempSync(join(tmpdir(), "hub-switch-"));
// Joining closes the new folder to everyone else with two programs of Windows.
// They are played here: an invented user, and what would have been set.
const run = cp.execFileSync,
  closed = [];
cp.execFileSync = (file, args, ...rest) => {
  if (basename(file) === "whoami.exe") return '"pc\\user","S-1-5-21-1-2-3-1001"';
  if (basename(file) === "icacls.exe") return void closed.push(args);
  return run(file, args, ...rest);
};
syncBuiltinESMExports();
const call = async (path) => {
  if (path === "/api/sync") return Response.json({ items: [], head: 0, ack: [] });
  throw Error("No external requests");
};
const hub = new Hub(dir, call);
hub.inbox.home = dir;
const gate = new Gate(hub, { direct: "separate", email: "sample@example.test", member: "test" }, call);
configureVaultSwitch(gate, dir, false);
let switches = 0;
gate.switchVault = () => switches++;
writeFileSync(join(dir, "enrolled"), String(Date.now() + 60000));
const server = createWebServer(hub, gate, call, async () => ({ at: Date.now(), sources: {} }));
const { browser, end } = await edge();
try {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  hub.origin = "http://127.0.0.1:" + server.address().port;
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }),
    page = await context.newPage(),
    errors = [];
  page.setDefaultTimeout(8500);
  page.on("pageerror", (e) => errors.push(e.message));
  const click = (name, where = page) => where.getByRole("button", { name, exact: true }).last().click();
  const settings = async () => {
    await page.getByRole("button", { name: "Cài đặt" }).first().click();
    await click("Tài khoản", page.getByRole("navigation", { name: "Các mục cài đặt" }));
  };
  // The Hub itself refuses, whatever a page shows.
  const refused = () =>
    page.evaluate(async () => {
      const r = await fetch("/hub/account", {
        method: "POST",
        headers: { "X-Hub-Session": localStorage.getItem("hub-session") },
        body: JSON.stringify({ op: "switchVault" }),
      });
      return [r.status, (await r.json()).error];
    });
  const no = [400, "Phần dữ liệu kia chưa sẵn sàng. Phần đang mở vẫn dùng bình thường."];
  await page.goto(hub.origin + "/#unlock/" + hub.token);
  const draft = page.getByLabel("Tin nhắn", { exact: true });
  await draft.fill("Đang viết dở");

  // Not joined: only joining is offered. Leaving that window changes nothing.
  await settings();
  await page.getByText("Chưa ghép với dữ liệu chung").waitFor();
  assert.equal(await page.getByRole("button", { name: "Mở dữ liệu chung", exact: true }).count(), 0);
  assert.deepEqual(await refused(), no);
  await tidy(page, "switch-unpaired");
  const [tab] = await Promise.all([page.waitForEvent("popup"), click("Ghép")]);
  await tab.getByRole("heading", { name: "Kết nối máy này" }).waitFor();
  assert.match(tab.url(), /^http:\/\/127\.0\.0\.1:\d+\//);
  assert.notEqual(new URL(tab.url()).origin, hub.origin);
  await tab.close();
  assert.deepEqual(closed, [[join(dir, "primary"), "/inheritance:r", "/grant:r", "*S-1-5-21-1-2-3-1001:(OI)(CI)F"]]);
  await page.getByRole("button", { name: "Mở lại trang ghép", exact: true }).waitFor();
  assert.deepEqual([switches, gate.sessions.size], [0, 1]);

  // Half joined: said so, and the open data stays open.
  const other = join(dir, "primary");
  writeFileSync(join(other, "profile.json"), JSON.stringify({ ip: "192.0.2.1", member: "test2" }));
  const look = () => page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await look();
  await page.getByText("Chưa mở được dữ liệu chung").waitFor();
  assert.deepEqual(await refused(), no);
  assert.equal(await page.getByRole("button", { name: "Mở dữ liệu chung", exact: true }).count(), 0);
  await page.keyboard.press("Escape");
  assert.equal(await draft.inputValue(), "Đang viết dở");

  // Complete: asked first, and only a yes closes this session.
  for (const name of ["access", "vault.key", "oracle_hosts", "link.key"]) writeFileSync(join(other, name), "fixture");
  await look();
  await settings();
  await click("Mở dữ liệu chung");
  const question = page.getByRole("dialog", { name: "Mở dữ liệu chung?" });
  await question.getByText(/Nội dung đang gõ sẽ mất/).waitFor();
  await tidy(page, "switch-question");
  await click("Hủy", question);
  await question.waitFor({ state: "detached" });
  assert.deepEqual([switches, gate.sessions.size], [0, 1]);
  await click("Mở dữ liệu chung");
  await click("Mở dữ liệu chung", question);
  await page.getByRole("heading", { name: "Hub mở ở cửa sổ khác" }).waitFor();
  assert.deepEqual([switches, gate.sessions.size], [1, 0]);
  await tidy(page, "switch-closed");
  assert.deepEqual(errors, []);
  console.log("PASS · data of a laptop: refused until the other side is complete, the draft and the session kept, asked before it closes");
} finally {
  gate.lock();
  await end();
  clearInterval(hub.poll);
  clearInterval(hub.heartbeat);
  server.closeAllConnections();
  server.close();
  await hub.log.syncing?.catch(() => {});
  hub.log.db.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
}
process.exit();
