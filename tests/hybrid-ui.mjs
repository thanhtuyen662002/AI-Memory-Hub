import { chromium } from "playwright-core";
import { AxeBuilder } from "@axe-core/playwright";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import {
  mkdtempSync,
  readFileSync,
  mkdirSync,
  writeFileSync,
  rmSync,
  unlinkSync,
} from "node:fs";
import assert from "node:assert/strict";
import { Hub } from "../agent/hub.mjs";
import { Engine } from "../server/engine.mjs";
import { Ledger } from "../server/ledger.mjs";
import { Accounts } from "../server/accounts.mjs";
import { Bridge } from "../server/bridge.mjs";
const live = process.env.HUB_ARM_TEST === "1",
  id = randomUUID(),
  project = "Test UI " + id.slice(0, 8);
const dir = mkdtempSync(join(tmpdir(), "hub-exec-")),
  root = join(dir, "profile"),
  work = join(dir, "project");
for (const path of [root, work]) mkdirSync(path);
const local = join(work, "smoke.test.mjs");
const source =
  'import test from "node:test"; import assert from "node:assert/strict"; test("Hybrid ARM test",()=>assert.equal(process.arch,"arm64"));';
writeFileSync(local, source);
const engine = new Engine(dir, id),
  db = new Accounts(dir),
  bridge = new Bridge(db, id),
  ledger = new Ledger(dir);
const secret = live
  ? readFileSync(
      join(process.env.LOCALAPPDATA, "AI-Memory-Hub", "access"),
      "utf8",
    ).trim()
  : "";
const call = async (path, body) => {
  const a = JSON.parse(body);
  if (path === "/api/sync") return Response.json(ledger.sync(a));
  assert.equal(path, "/api/hybrid");
  if (live) {
    assert.equal(a.project || project, project);
    assert(
      [
        "info",
        "upload",
        "download",
        "devices",
        "pulse",
        "start",
        "poll",
        "stop",
      ].includes(a.op),
    );
    if (a.op === "start") assert.equal(a.agent, "test");
    return fetch("http://127.0.0.1:47832/api/hybrid", {
      method: "POST",
      headers: { Authorization: "Bearer " + secret },
      body,
    });
  }
  if (["devices", "pulse"].includes(a.op))
    return Response.json(bridge.peers(id, a));
  return Response.json(await engine.handle(id, a));
};
const hub = new Hub(root, call);
const browser = await chromium.launch({ channel: "msedge" });
const p = await (
    await browser.newContext({ viewport: { width: 1440, height: 900 } })
  ).newPage(),
  issues = [];
p.setDefaultTimeout(12000);
p.on("pageerror", (e) => issues.push(e.message));
const click = (name) =>
  p.getByRole("button", { name, exact: true }).last().click();
const hy = () => click("Trung tâm Hybrid");
const tab = async (name) =>
  p.locator(".hyNav").getByRole("button", { name, exact: true }).click();
try {
  await p.addInitScript(
    (t) => localStorage.setItem("hub-session", t),
    hub.token,
  );
  await p.route("**/hub/account", (r) =>
    r.fulfill({ json: { member: false, email: "", locked: false } }),
  );
  await p.route("**/hub/action", async (r) => {
    try {
      const a = r.request().postDataJSON();
      const out = await hub.dispatch(a);
      await r.fulfill({ json: out || { ok: true } });
    } catch (e) {
      issues.push(e.message);
      await r.fulfill({ status: 400, json: { error: e.message } });
    }
  });
  await p.goto("http://127.0.0.1:47830/");
  await p.getByLabel("Chọn dự án").selectOption("+");
  await p.getByLabel("Nội dung", { exact: true }).fill(project);
  await click("Lưu");
  await p.locator(".roomhead").getByText(new RegExp(project)).waitFor();
  await hy();
  await click("Gắn thư mục");
  await p.getByLabel("Thư mục dự án trên máy này").fill(work);
  await click("Lưu");
  await hy();
  await tab("Đồng bộ tệp");
  await click("So sánh tệp");
  const checkbox = p.getByLabel("Chọn smoke.test.mjs");
  await checkbox.check();
  await click("Đẩy lên VPS");
  await click("Xác nhận");
  await p.getByText("Giống nhau", { exact: true }).waitFor();
  unlinkSync(local);
  await click("So sánh lại");
  await p.getByText("Chỉ trên VPS", { exact: true }).waitFor();
  await checkbox.check();
  await click("Áp dụng về máy");
  await click("Xác nhận");
  await p.getByText("Giống nhau", { exact: true }).waitFor();
  assert.equal(readFileSync(local, "utf8"), source);
  await tab("Dự án");
  await p
    .locator(".hyTargets button")
    .filter({ hasText: "Oracle VPS" })
    .click();
  await p
    .locator(".hyTargets button[aria-pressed=true]")
    .filter({ hasText: "Oracle VPS" })
    .waitFor();
  const audit = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  for (const v of audit.violations)
    console.log(v.id, v.nodes.map((n) => n.target).slice(0, 4));
  assert.equal(audit.violations.length, 0);
  await p.keyboard.press("Escape");
  if (live) {
    await p.getByLabel("Tin nhắn", { exact: true }).fill("@Test chạy kiểm thử");
    await p.getByLabel("Tin nhắn", { exact: true }).press("Enter");
    await click("Duyệt và chạy");
    await p
      .locator(".entry")
      .filter({ hasText: "Hybrid ARM test" })
      .waitFor({ timeout: 30000 });
    const history = hub.log.all.filter((e) => e.type === "test");
    assert.equal(history.length, 1);
    assert(history[0].ok);
    console.log(
      "PASS · Oracle ARM64 executed @Test and returned result to chat",
    );
  }
  await hy();
  await tab("Đồng bộ tệp");
  await click("So sánh tệp");
  await checkbox.check();
  await click("Gỡ khỏi VPS");
  await click("Xác nhận");
  await p.getByText("Chỉ trên máy", { exact: true }).waitFor();
  await tab("Tài khoản AI");
  for (const width of [
    2560, 1917, 1366, 1061, 1024, 850, 768, 750, 620, 390, 320,
  ]) {
    await p.setViewportSize({ width, height: width < 650 ? 650 : 820 });
    for (const [t, label] of [
      ["accounts", "Tài khoản AI"],
      ["devices", "Thiết bị"],
      ["files", "Đồng bộ tệp"],
      ["history", "Hoạt động VPS"],
      ["project", "Dự án"],
    ]) {
      if (width <= 750) await p.getByLabel("Mục Hybrid").selectOption(t);
      else await tab(label);
      assert(
        await p.evaluate(
          () =>
            [
              ...document.querySelectorAll(
                "dialog,.hyBody,.hyRoot,.hyMain,.hyPairs,.hyTitle",
              ),
            ].every((e) => e.scrollWidth <= e.clientWidth + 2) &&
            document.documentElement.scrollWidth <= innerWidth,
        ),
        width + " " + t,
      );
    }
  }
  assert.deepEqual(issues, []);
  console.log(
    "PASS · project creation, folder binding, file selection, push, pull, remove, target switch, 11 widths and axe",
  );
} catch (e) {
  console.log(
    "alerts",
    await p.locator("[role=alert]").allTextContents(),
    issues.slice(0, 4),
  );
  await p.screenshot({ path: ".local/hy-error.png" });
  throw e;
} finally {
  clearInterval(hub.poll);
  clearInterval(hub.heartbeat);
  clearTimeout(hub.timer);
  await browser.close();
  if (live)
    try {
      const s = await hub.connector.rpc("download", { project });
      if (s.files.length)
        await hub.connector.rpc("upload", {
          project,
          files: [],
          base: s.revision,
          remove: ["smoke.test.mjs"],
        });
    } catch {}
  hub.log.db.close();
  ledger.db.close();
  db.db.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
}
