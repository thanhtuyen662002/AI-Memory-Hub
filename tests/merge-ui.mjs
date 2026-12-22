import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { once } from "node:events";
import { fixture } from "./merge-fixture.mjs";
import { createWebServer } from "../agent/web.mjs";
assert.equal(process.env.HUB_LOCAL_TEST, "1");
const f = await fixture(),
  server = createWebServer(f.hub, f.gate, f.call, async () => ({}));
const browser = await chromium.launch({ channel: "msedge" });
try {
  server.listen(process.env.HUB_PORT || 47830, "127.0.0.1");
  await once(server, "listening");
  f.hub.origin = "http://127.0.0.1:" + server.address().port;
  const page = await browser.newPage({ viewport: { width: 360, height: 720 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(8500);
  await page.addInitScript(
    (t) => localStorage.setItem("hub-session", t),
    f.hub.token,
  );
  await page.goto(f.hub.origin + "/#work");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).last().click();
  await click("Tài khoản và thành viên");
  const panel = page.locator(".mergeLaptop");
  const preview = async () => {
    await click("Hợp nhất kho laptop");
    await panel.locator('[name="laptopPassword"]').fill("laptop--10");
    await panel.locator('[name="primaryPassword"]').fill("primary-10");
    await click("Xem trước hợp nhất");
    await panel.getByText("Bản xung đột giữ riêng").waitFor();
  };
  await preview();
  assert(!f.hub.log.events.has(f.entry));
  await click("Hủy hợp nhất");
  assert(!f.hub.log.events.has(f.entry));
  await preview();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 730 });
    assert(
      await panel.evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
      "merge overflow " + width,
    );
  }
  await click("Sao lưu và hợp nhất");
  await panel.getByText(/Đã hợp nhất và xác nhận/).waitFor();
  assert(f.hub.log.events.has(f.entry));
  assert.deepEqual(errors, []);
  console.log(
    "PASS · merge via local HTTP + Edge, preview, cancel, confirm, conflicts, 4 widths",
  );
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
  await f.close();
}
