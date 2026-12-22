import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { Hub } from "../agent/hub.mjs";
import { Accounts } from "../server/accounts.mjs";
import { Ledger } from "../server/ledger.mjs";
import { Bridge } from "../server/bridge.mjs";
import { Engine } from "../server/engine.mjs";

assert.equal(process.env.HUB_LOCAL_TEST, "1");
const base = "http://127.0.0.1:" + (process.env.HUB_PORT || 47830) + "/";
const dir = mkdtempSync(join(tmpdir(), "hub-peer-ui-"));
const key = randomBytes(32).toString("hex");
const db = new Accounts(dir),
  ledger = new Ledger(dir),
  bridge = new Bridge(db, key),
  engine = new Engine(dir, key);
const browser = await chromium.launch({ channel: "msedge" });
const devices = [],
  issues = [];
const click = (p, name) =>
  p.getByRole("button", { name, exact: true }).last().click();
const call = async (path, raw) => {
  const a = JSON.parse(raw);
  if (path === "/api/sync") return Response.json(ledger.sync(a));
  assert.equal(path, "/api/hybrid");
  if (a.op === "info") return Response.json(await engine.handle("owner", a));
  return Response.json(bridge.peers("owner", a));
};
async function device(name) {
  const profile = join(dir, name),
    folder = join(dir, name + "-repo");
  mkdirSync(profile);
  mkdirSync(folder);
  writeFileSync(join(profile, "vault.key"), key);
  writeFileSync(join(folder, "package.json"), "{}");
  writeFileSync(
    join(folder, "sample.test.mjs"),
    'import test from "node:test";test("PASS ' + name + '",()=>{});',
  );
  execFileSync("git", ["init", "-q", folder], { windowsHide: true });
  const hub = new Hub(profile, call);
  hub.inbox.home = dir;
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => issues.push(e.message));
  devices.push({ hub, p, name });
  await hub.sync();
  await p.addInitScript(
    (token) => localStorage.setItem("hub-session", token),
    hub.token,
  );
  // Serve the built UI in isolation even if the user's desktop Hub is open.
  await p.route("**/*", (r) => {
    const url = new URL(r.request().url());
    if (url.origin !== new URL(base).origin) return r.abort();
    if (url.pathname === "/") return r.fulfill({ path: "dist/index.html" });
    if (/^\/assets\/[A-Za-z0-9_\-.]+$/.test(url.pathname) || url.pathname === "/hub.svg")
      return r.fulfill({ path: "dist" + url.pathname });
    if (url.pathname === "/hub/stream")
      return r.fulfill({ contentType: "text/event-stream", body: "data: update\n\n" });
    return r.fulfill({ status: 404, body: "" });
  });
  await p.route("**/hub/account", (r) =>
    r.fulfill({ json: { member: false, locked: false, email: "" } }),
  );
  await p.route("**/hub/action", async (r) => {
    const a = r.request().postDataJSON();
    try {
      assert.equal(r.request().headers()["x-hub-session"], hub.token);
      assert(["view", "bind", "hybrid", "run", "grant"].includes(a.op), a.op);
      if (a.op === "run") assert.deepEqual(a.flow, ["test"]);
      await r.fulfill({ json: (await hub.dispatch(a)) || { ok: true } });
    } catch (e) {
      issues.push(e.message);
      await r.fulfill({ status: 400, json: { error: e.message } });
    }
  });
  await p.goto(base + "#hybrid");
  await click(p, "Gắn thư mục");
  await p.getByLabel("Thư mục dự án trên máy này").fill(folder);
  await click(p, "Lưu");
  await click(p, "Chọn nơi chạy");
  await click(p, "Thiết bị");
  await p.getByLabel("Tên máy hiện tại").fill(name);
  await p.getByLabel(/Cho phép các máy/).check();
  await click(p, "Lưu thiết bị");
  await p.getByText("Đã lưu quyền máy.").waitFor();
  await p.keyboard.press("Escape");
}
try {
  await device("Desktop");
  await device("Laptop");
  for (const [src, dst] of [
    [devices[0], devices[1]],
    [devices[1], devices[0]],
  ]) {
    const { p } = src;
    await click(p, "Cuộc trò chuyện mới");
    await click(p, "Chọn nơi chạy");
    const target = p.locator(".hyTargets button").filter({ hasText: dst.name });
    await target.click();
    await p
      .locator(".hyTargets [aria-pressed=true]")
      .filter({ hasText: dst.name })
      .waitFor();
    await p.keyboard.press("Escape");
    await p.locator(".execTarget").getByText(dst.name, { exact: true }).waitFor();
    await click(p, "Hạn mức");
    await p.getByText("Hạn mức trên máy từ xa").waitFor();
    await click(p, "Bộ nhớ");
    const editor = p.getByLabel("Tin nhắn", { exact: true });
    await editor.fill("@Test kiểm tra " + dst.name);
    await editor.press("Enter");
    await p.getByText(/Cần duyệt lần nữa/).waitFor();
    assert(!dst.hub.runs.size);
    await click(p, "Duyệt và chạy");
    for (let i = 0; i < 40 && !dst.hub.runs.size; i++) {
      await delay(100);
      await dst.hub.connector.pulse();
    }
    assert.equal(dst.hub.runs.size, 1);
    await p.locator("dialog").waitFor({ state: "hidden" });
    const feedback = await p.locator(".workStatus").boundingBox();
    const controls = await p.locator(".writer").boundingBox();
    assert(feedback && controls && feedback.y + feedback.height <= controls.y);
    await dst.p.reload();
    await click(dst.p, "Xem yêu cầu");
    await dst.p.locator(".grant").waitFor();
    assert(
      !dst.hub.log.all.some(
        (e) => e.type === "test" && e.device === dst.hub.log.device,
      ),
    );
    await click(dst.p, "Duyệt và chạy");
    for (let i = 0; i < 80 && dst.hub.runs.size; i++) await delay(100);
    await dst.hub.connector.syncHandoff();
    await src.hub.connector.syncHandoff();
    await p.reload();
    await p
      .locator(".entry")
      .filter({ hasText: "PASS " + dst.name })
      .waitFor();
  }
  assert.deepEqual(issues, []);
  console.log(
    "PASS · two Edge contexts, device consent, remote quota location, both sender and recipient approval, real Node Test and chat sync both ways",
  );
} catch (e) {
  console.log(issues);
  throw e;
} finally {
  await browser.close();
  for (const { hub } of devices) {
    clearInterval(hub.poll);
    clearInterval(hub.heartbeat);
    for (const r of hub.runs.values()) r.controller.abort();
    for (let i = 0; i < 40 && (hub.runs.size || hub.log.saving); i++)
      await delay(100);
    clearTimeout(hub.timer);
    await hub.log.syncing?.catch(() => {});
    hub.log.db.close();
  }
  ledger.db.close();
  db.db.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
}
