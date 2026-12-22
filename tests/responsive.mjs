import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { Gate } from "../agent/gate.mjs";
import { Accounts } from "../server/accounts.mjs";
import { Ledger } from "../server/ledger.mjs";
import { Hub } from "../agent/hub.mjs";
import { revision } from "../agent/vault-recovery.mjs";
const root = "http://127.0.0.1:" + (process.env.HUB_PORT || 47830);
const browser = await chromium.launch({ channel: "msedge" });
const p = await browser.newPage({ viewport: { width: 1917, height: 948 } });
const dir = mkdtempSync(join(tmpdir(), "hub-qa-"));
const accounts = new Accounts(dir);
const ledger = new Ledger(dir);
const call = async (path, data) => {
  if (path === "/api/sync") return Response.json(ledger.sync(JSON.parse(data)));
  if (path !== "/api/account") throw Error("offline");
  try {
    return Response.json(accounts.act(JSON.parse(data), true));
  } catch (e) {
    return Response.json({ error: e.message }, { status: 403 });
  }
};
let raw = null;
const hub = new Hub(dir, call),
  gate = new Gate(hub, {}, call, async () => ({
    known: "192.0.2.1 ssh-ed25519 " + "A".repeat(68),
    store: async (expected, next) => {
      if (expected !== undefined) {
        assert.equal(expected, revision(raw));
        raw = next;
      }
      return raw;
    },
    close() {},
  }));
const issues = [];
p.on("pageerror", (e) => issues.push(e.message));
const task = randomUUID();
const click = (name) =>
  p.getByRole("button", { name, exact: true }).last().click();
p.setDefaultTimeout(8500);
try {
  hub.log.add(task, {
    type: "user",
    project: "Cá nhân",
    text: "Mẫu hiển thị token",
  });
  hub.log.add(task, {
    type: "answer",
    project: "Cá nhân",
    text: "Hoàn tất",
    source: "codex",
    usage: { input: 190, output: 21, total: 211 },
  });
  let cookie = "";
  await p.addInitScript(
    (t) => localStorage.setItem("hub-session", t),
    hub.token,
  );
  await p.route("**/hub/account", async (route) => {
    const r = route.request(),
      req = Readable.from([r.postData()]);
    req.headers = { ...r.headers(), cookie };
    req.method = "POST";
    const res = {
      setHeader(_, v) {
        cookie = v;
      },
      writeHead(status) {
        this.status = status;
      },
      end(body) {
        this.body = body;
      },
    };
    await gate.api(req, res);
    await route.fulfill({
      status: res.status,
      contentType: "application/json",
      body: res.body,
    });
  });
  await p.route("**/hub/action", async (route) => {
    const a = route.request().postDataJSON();
    assert(["view", "settings"].includes(a.op));
    if (a.op === "settings") {
      assert.equal(a.action, "quotas");
      return route.fulfill({
        json: {
          agents: [
            {
              id: "codex",
              limits: [{ name: "5 giờ", remaining: 32, reset: 0 }],
            },
          ],
          at: Date.now(),
        },
      });
    }
    await route.fulfill({ json: await hub.dispatch(a) });
  });
  await p.goto(root);
  await p.locator(".studio").waitFor();
  for (const [width, height] of [
    [1917, 948],
    [2560, 1440],
    [1440, 900],
    [1366, 768],
    [1171, 760],
    [1080, 768],
    [1024, 768],
    [960, 720],
    [781, 710],
    [768, 1024],
    [600, 800],
    [390, 844],
    [375, 667],
    [320, 568],
    [844, 390],
    [667, 375],
  ]) {
    await p.setViewportSize({ width, height });
    assert(
      await p.evaluate(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect();
        const aligned =
          innerWidth <= 1060 ||
          [box(".projectLine"), box(".workTabs")].every(
            (b) => b.bottom === box(".roomhead").bottom,
          );
        const signal = document.querySelector("header .signal");
        const end =
          box("header .signal").right -
          parseFloat(getComputedStyle(signal).paddingRight);
        return (
          aligned &&
          document.documentElement.scrollWidth <= innerWidth &&
          Math.round(box(".studio").bottom) === innerHeight &&
          box("header .brand").right <= box("header .signal").left + 1 &&
          end <= box(".profileButton").left
        );
      }),
      "overflow " + width,
    );
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  const editor = p.getByLabel("Tin nhắn", { exact: true });
  await editor.fill("@co");
  await p.getByRole("option", { name: /Codex/ }).waitFor();
  await editor.press("Enter");
  assert.equal(await editor.inputValue(), "@Codex ");
  await editor.fill("@Claude lập kế hoạch @Codex kiểm tra");
  await click("Chọn AI và quy trình");
  assert.equal(await p.locator(".tagStep").count(), 2);
  await p.keyboard.press("Escape");
  await editor.fill("");
  await p.locator(".writer input[type=file]").setInputFiles({
    name: "mau.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("demo"),
  });
  await click("Bỏ tệp đính kèm");
  await click("Nhập hội thoại");
  await p.getByLabel("Chọn bản xuất").setInputFiles({
    name: "demo.json",
    mimeType: "application/json",
    buffer: Buffer.from("[]"),
  });
  await click("Bỏ bản xuất");
  await p.keyboard.press("Escape");
  await click("Hạn mức");
  await p.getByText("32%").waitFor();
  await p
    .locator(".historyPanel")
    .getByText("Mẫu hiển thị token")
    .first()
    .click();
  await p.getByText("211 token").click();
  await p.getByText("190 đầu vào · 21 đầu ra").waitFor();
  await click("Tài khoản và thành viên");
  const password = randomUUID().slice(0, 10);
  await p.locator("input[type=email]").fill("owner@example.test");
  for (const field of await p.locator("dialog input[type=password]").all())
    await field.fill(password);
  await click("Đăng ký");
  await p.getByText("Thành viên công ty").waitFor();
  await p.setViewportSize({ width: 320, height: 640 });
  await click("Khôi phục kho chính");
  await p.getByText("Chưa bật khôi phục qua VPS").waitFor();
  const section = p.locator(".vaultRecovery");
  assert(await section.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  const fillRecovery = async (admin, pass) => {
    await section.locator('[name="adminPassword"]').fill(admin);
    await section.locator('[name="password"]').fill(pass);
    await section.locator('[name="repeat"]').fill(pass);
  };
  const recover = "Recovery10";
  await fillRecovery(password + "!", recover);
  await click("Bật khôi phục");
  await section.locator('[role="alert"]').waitFor();
  assert.equal(raw, null);
  await click("Kiểm tra lại");
  await fillRecovery(password, recover);
  await click("Bật khôi phục");
  await section.getByText("Đã bật khôi phục qua VPS").waitFor();
  assert(
    raw && !raw.includes(recover) && !raw.includes(hub.log.key.toString("hex")),
  );
  const first = raw;
  await fillRecovery(password, randomUUID());
  await click("Đổi mật khẩu khôi phục");
  await p.waitForFunction(
    () => !document.querySelector(".vaultRecovery button").disabled,
  );
  assert.notEqual(raw, first);
  await click("Tắt khôi phục");
  await section.locator('[name="adminPassword"]').fill(password);
  await click("Xác nhận tắt khôi phục");
  await section.getByText("Chưa bật khôi phục qua VPS").waitFor();
  assert.equal(raw, null);
  await p.setViewportSize({ width: 1440, height: 900 });
  await click("Đăng xuất");
  await p.locator(".signPage").waitFor();
  await p.setViewportSize({ width: 320, height: 610 });
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth === innerWidth),
  );
  await p.locator("input[type=password]").fill(password);
  await click("Đăng nhập");
  await p.locator(".studio").waitFor();
  assert.deepEqual(issues, []);
  console.log(
    "PASS · 16 sizes, mentions, files, quota, usage breakdown, isolated registration/logout/login",
  );
} finally {
  clearInterval(hub.poll);
  clearInterval(hub.heartbeat);
  clearTimeout(hub.timer);
  await browser.close();
  accounts.db.close();
  ledger.db.close();
  hub.log.db.close();
  rmSync(dir, { force: true, recursive: true, maxRetries: 3 });
}
