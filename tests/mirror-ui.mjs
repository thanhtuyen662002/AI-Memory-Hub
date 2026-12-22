// Two Edge windows, two folders and one VPS copy. Every step uses the screen.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { AxeBuilder } from "@axe-core/playwright";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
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
const dir = mkdtempSync(join(tmpdir(), "hub-mirror-ui-"));
const key = randomBytes(32).toString("hex");
const db = new Accounts(dir),
  ledger = new Ledger(dir),
  bridge = new Bridge(db, key),
  engine = new Engine(dir, key);
const browser = await chromium.launch({ channel: "msedge" });
const devices = [],
  issues = [];
let offline = false;
const call = async (path, raw) => {
  if (offline) throw new TypeError("fetch failed");
  const a = JSON.parse(raw);
  if (path === "/api/sync") return Response.json(ledger.sync(a));
  assert.equal(path, "/api/hybrid");
  if (["devices", "pulse"].includes(a.op))
    return Response.json(bridge.peers("owner", a));
  try {
    return Response.json(await engine.handle("owner", a));
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
};
async function device(name, files) {
  const profile = join(dir, name),
    folder = join(dir, name + "-repo");
  mkdirSync(profile);
  mkdirSync(folder);
  writeFileSync(join(profile, "vault.key"), key);
  const hub = new Hub(profile, call);
  hub.inbox.home = dir;
  const p = await (
    await browser.newContext({ viewport: { width: 1440, height: 900 } })
  ).newPage();
  p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => issues.push(e.message));
  const d = {
    hub,
    p,
    name,
    put(path, text) {
      writeFileSync(join(folder, path), text);
      const at = new Date(Date.now() - 60000);
      utimesSync(join(folder, path), at, at);
    },
    get: (path) => readFileSync(join(folder, path), "utf8"),
    has: (path) => existsSync(join(folder, path)),
    drop: (path) => unlinkSync(join(folder, path)),
    click: (label) =>
      p.getByRole("button", { name: label, exact: true }).last().click(),
    said: (text) => p.locator(".hyMain > [role=status]").getByText(text).waitFor(),
    async sync() {
      await d.click("Đồng bộ ngay");
      await d.said("Đã kiểm tra hai bên.");
    },
    async files() {
      await p.locator(".hyNav").getByRole("button", { name: "Đồng bộ tệp", exact: true }).click();
    },
  };
  devices.push(d);
  for (const [path, text] of Object.entries(files)) d.put(path, text);
  await hub.sync();
  await p.addInitScript((t) => localStorage.setItem("hub-session", t), hub.token);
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
    try {
      await r.fulfill({ json: (await hub.dispatch(r.request().postDataJSON())) || { ok: true } });
    } catch (e) {
      issues.push(e.message);
      await r.fulfill({ status: 400, json: { error: e.message } });
    }
  });
  await p.goto(base + "#hybrid");
  await d.click("Gắn thư mục");
  await p.getByLabel("Thư mục dự án trên máy này").fill(folder);
  await d.click("Lưu");
  await d.click("Chọn nơi chạy");
  await d.files();
  return d;
}
const panel = (d) => d.p.getByRole("region", { name: "Đồng bộ hai chiều" });
async function axe(d) {
  const { violations } = await new AxeBuilder({ page: d.p })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  assert.deepEqual(violations.map((v) => [v.id, v.nodes.map((n) => n.target)]), []);
}
async function widths(d, name) {
  for (const width of [1440, 1024, 768, 390, 320]) {
    await d.p.setViewportSize({ width, height: 760 });
    const wide = await d.p.evaluate(() =>
      [...document.querySelectorAll("dialog,.hyBody,.hyRoot,.hyMain,.mirror,.mirror .hyLine,.mirror .hyPairs")]
        .filter((e) => e.scrollWidth > e.clientWidth + 2)
        .map((e) => e.className),
    );
    assert.deepEqual(wide, [], width + "px");
    if (process.env.HUB_SHOTS && [1440, 320].includes(width))
      await d.p.screenshot({ path: join(process.env.HUB_SHOTS, name + "-" + width + ".png") });
  }
  await d.p.setViewportSize({ width: 1440, height: 900 });
}
try {
  const pc = await device("Desktop", { "app.js": "let a = 1;\n", "note.md": "Bản PC\n" });
  await pc.click("Thiết lập đồng bộ");
  await pc.p.getByText("2 đã chọn").waitFor();
  await pc.p.getByLabel(/Gồm cả tệp mới tạo/).check();
  await axe(pc);
  await pc.click("Xác nhận");
  await pc.said("Đã bật đồng bộ hai chiều.");
  await panel(pc).getByText("Đã khớp", { exact: true }).waitFor();

  const laptop = await device("Laptop", { "note.md": "Bản laptop\n" });
  await laptop.click("Thiết lập đồng bộ");
  await laptop.p.getByText("1 tệp đang khác nhau sẽ chờ bạn chọn bản.").waitFor();
  await laptop.p.getByLabel(/Gồm cả tệp mới tạo/).check();
  await laptop.click("Xác nhận");
  await laptop.said("Đã bật đồng bộ hai chiều.");
  assert.equal(laptop.get("app.js"), "let a = 1;\n");
  assert.equal(laptop.get("note.md"), "Bản laptop\n");
  await panel(laptop).getByText("Cần bạn chọn", { exact: true }).waitFor();
  await laptop.click("Xem hai bản note.md");
  await laptop.p.getByLabel("Oracle VPS", { exact: true }).filter({ hasText: "Bản PC" }).waitFor();
  await axe(laptop);
  await widths(laptop, "choice");
  await laptop.click("Dùng bản VPS");
  await laptop.said("Đã áp dụng lựa chọn cho note.md.");
  assert.equal(laptop.get("note.md"), "Bản PC\n");
  await panel(laptop).getByText("Đã khớp", { exact: true }).waitFor();
  console.log("PASS · set up on two devices, first copy, choice between two versions");

  await laptop.click("Bản đã lưu");
  await laptop.p.getByRole("button", { name: /^Khôi phục note\.md/ }).first().click();
  await laptop.click("Xác nhận khôi phục");
  await laptop.said("Đã khôi phục note.md.");
  assert.equal(laptop.get("note.md"), "Bản laptop\n");
  await delay(2100);
  await laptop.sync();
  await pc.sync();
  assert.equal(pc.get("note.md"), "Bản laptop\n");
  laptop.put("new.js", "export default 2;\n");
  await laptop.sync();
  await pc.sync();
  assert.equal(pc.get("new.js"), "export default 2;\n");
  await axe(laptop);
  await widths(laptop, "restore");
  console.log("PASS · restore from a saved copy, then edits and new files reach the other device");

  // Edits made on both sides while the text is on screen must not be replaced.
  pc.put("app.js", "let a = 2;\n");
  laptop.put("app.js", "let a = 3;\n");
  await pc.sync();
  await laptop.sync();
  await laptop.click("Xem hai bản app.js");
  await laptop.p.getByLabel("Oracle VPS", { exact: true }).filter({ hasText: "let a = 2;" }).waitFor();
  laptop.put("app.js", "let a = 4;\n");
  await laptop.click("Dùng bản VPS");
  await laptop.p.locator(".hyMain > [role=alert]").getByText(/Tệp vừa thay đổi/).waitFor();
  assert.equal(laptop.get("app.js"), "let a = 4;\n");
  assert.match(issues.pop(), /Tệp vừa thay đổi/);
  await laptop.sync();
  if (await laptop.p.getByRole("button", { name: "Đóng app.js", exact: true }).count())
    await laptop.click("Đóng app.js");
  await laptop.click("Xem hai bản app.js");
  await laptop.p.getByLabel("Máy này", { exact: true }).filter({ hasText: "let a = 4;" }).waitFor();
  await laptop.click("Dùng bản trên máy này");
  await laptop.said("Đã áp dụng lựa chọn cho app.js.");
  await pc.sync();
  assert.equal(pc.get("app.js"), "let a = 4;\n");

  pc.drop("new.js");
  await pc.sync();
  await pc.click("Xem hai bản new.js");
  await pc.click("Gỡ cả bản VPS");
  await pc.said("Đã áp dụng lựa chọn cho new.js.");
  await laptop.sync();
  assert(laptop.has("new.js"));
  await laptop.click("Xem hai bản new.js");
  await laptop.click("Ngừng đồng bộ tệp này");
  await laptop.said("Đã áp dụng lựa chọn cho new.js.");
  assert(laptop.has("new.js"));
  console.log("PASS · stale choice refused, deletion asks first and keeps the disk copy");

  offline = true;
  await laptop.p.getByRole("button", { name: "Làm mới Hybrid" }).click();
  await panel(laptop).getByText("Chờ kết nối", { exact: true }).waitFor();
  assert(await laptop.p.getByRole("button", { name: "Đồng bộ ngay" }).isDisabled());
  await laptop.p.getByRole("button", { name: "Tắt", exact: true }).click();
  await laptop.click("Tắt đồng bộ");
  await laptop.said("Đã tắt đồng bộ hai chiều.");
  assert(!laptop.hub.connector.mirror.enabled("AI Memory Hub") && laptop.has("app.js"));
  offline = false;
  await pc.hub.connector.pulse();
  await laptop.p.getByRole("button", { name: "Làm mới Hybrid" }).click();
  await laptop.p.locator(".hyNav").getByRole("button", { name: "Thiết bị", exact: true }).click();
  await laptop.p.getByText(/Đồng bộ hai chiều \d+ tệp/).waitFor();
  assert.deepEqual(issues, []);
  console.log("PASS · offline state, turning off offline, per-device status, axe and 5 widths");
} catch (e) {
  console.log(issues);
  for (const d of devices) console.log(d.name, (await d.p.locator(".hyMain").innerText().catch(() => "")).slice(0, 1500));
  throw e;
} finally {
  await browser.close();
  for (const { hub } of devices) {
    clearInterval(hub.poll);
    clearInterval(hub.heartbeat);
    for (let i = 0; i < 40 && hub.log.saving; i++) await delay(100);
    clearTimeout(hub.timer);
    await hub.log.syncing?.catch(() => {});
    hub.log.db.close();
  }
  ledger.db.close();
  db.db.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
}
