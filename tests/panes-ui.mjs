// The composer stays compact, and both side panes resize, fold and are remembered.
import { chromium } from "playwright-core";
import { AxeBuilder } from "@axe-core/playwright";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { createPortal, digest } from "../enterprise/service.mjs";
import { web } from "../enterprise/http.mjs";
import { rooms } from "../enterprise/rooms.mjs";
import { Engine } from "../server/engine.mjs";

const dir = mkdtempSync(join(tmpdir(), "finora-panes-")),
  ticket = randomBytes(32).toString("hex"),
  engine = new Engine(dir, randomBytes(32).toString("hex")),
  origin = "http://127.0.0.1",
  errors = [];
const portal = createPortal(dir, randomBytes(32), (d, k, db) =>
  rooms(d, k, db, async (actor, a) => Response.json(await engine.handle(actor, a))),
);
portal.bootstrap("admin@example.test", digest(ticket));
const srv = web(portal, (process.env.HUB_OUT || ".local/enterprise") + "/public", origin);
srv.listen(0, "127.0.0.1");
await once(srv, "listening");
const port = srv.address().port,
  url = origin + ":" + port;
srv.prependListener("request", (req) => {
  if (req.headers.host === "127.0.0.1:" + port) req.headers.host = "127.0.0.1";
  if (req.headers.origin === url) req.headers.origin = origin;
});
const browser = await chromium.launch({ channel: "msedge" });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
p.setDefaultTimeout(9000);
p.on("pageerror", (e) => errors.push(e.message));
const button = (name) => p.getByRole("button", { name, exact: true });
const box = (s) => p.locator(s).boundingBox();
const stored = () => p.evaluate(() => localStorage.getItem("hub-panes"));
const shot = async (name) => {
  if (process.env.HUB_SHOTS) await p.screenshot({ path: join(process.env.HUB_SHOTS, "panes-" + name + ".png") });
};
const drag = async (side, dx) => {
  const b = await box(".divider." + side),
    x = b.x + b.width / 2;
  await p.mouse.move(x, 400);
  await p.mouse.down();
  await p.mouse.move(x + dx / 2, 420, { steps: 3 });
  await p.mouse.move(x + dx, 420, { steps: 3 });
  await p.mouse.up();
};
const fits = async () =>
  assert(await p.evaluate(() => {
    const s = document.querySelector(".studio"), r = document.querySelector(".room");
    return document.documentElement.scrollWidth <= innerWidth && s.scrollWidth <= s.clientWidth && r.scrollWidth <= r.clientWidth;
  }), "overflow");
try {
  await p.goto(url + "/#invite=" + ticket);
  const pass = "Sample-password-2026!";
  await p.getByLabel("Mật khẩu", { exact: true }).fill(pass);
  await p.getByLabel("Nhập lại mật khẩu", { exact: true }).fill(pass);
  // Keep the session through the reload below.
  await p.getByLabel(/Ghi nhớ đăng nhập/).check();
  await button("Kích hoạt và đăng nhập").click();
  const input = p.getByLabel("Tin nhắn", { exact: true });
  await input.waitFor();
  await p.locator(".execTarget").getByText("Oracle VPS").waitFor();
  assert.equal(await stored(), null);

  // Composer: one line when empty, grows with the text, then scrolls.
  const sizes = {};
  for (const [w, h, most] of [[1440, 900, 112], [945, 949, 112], [390, 844, 112], [320, 568, 112]]) {
    await p.setViewportSize({ width: w, height: h });
    await fits();
    const c = await box(".composer");
    sizes[w] = Math.round(c.height);
    assert(c.height <= most, w + " composer " + c.height);
    assert(Math.abs(c.y + c.height - h) < 2, "composer sits at the bottom");
    await shot(String(w));
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  const idle = (await box(".composer")).height;
  await input.fill("Dòng\n".repeat(5));
  const five = (await box(".composer")).height;
  assert(five > idle + 60, "grows");
  await input.fill("Dòng\n".repeat(80));
  assert((await box(".composer")).height < 900 * 0.45, "stops growing");
  assert(await input.evaluate((e) => e.scrollHeight > e.clientHeight));
  await input.fill("");
  assert.equal((await box(".composer")).height, idle);
  console.log("PASS · composer height by window width", JSON.stringify(sizes));

  // Resize with the mouse, stop at the limits, come back with a double click.
  const usual = (await box(".historyPanel")).width;
  await drag("left", 80);
  assert.equal(Math.round((await box(".historyPanel")).width), Math.round(usual + 80));
  await drag("left", 900);
  assert.equal(Math.round((await box(".historyPanel")).width), Math.round(1440 * 0.28));
  await p.locator(".divider.left").dblclick();
  assert.equal((await box(".historyPanel")).width, usual);
  const right = (await box(".memoryPanel")).width;
  await drag("right", -120);
  assert.equal(Math.round((await box(".memoryPanel")).width), Math.round(right + 120));
  await fits();
  // The mouse leaves no focus mark behind.
  assert.equal(await p.locator(".divider:focus").count(), 0);
  await shot("wide-right");

  // Keyboard: arrows, limits, and Enter folds and moves focus to the button.
  const bar = p.getByRole("separator", { name: "Chiều rộng thanh trái" });
  await bar.focus();
  await p.keyboard.press("ArrowRight");
  assert.equal(await bar.getAttribute("aria-valuenow"), String(usual + 16));
  await p.keyboard.press("Home");
  assert.equal((await box(".historyPanel")).width, 200);
  await fits();
  await shot("narrow-left");
  await p.keyboard.press("Enter");
  await p.locator(".historyPanel").waitFor({ state: "hidden" });
  await p.waitForFunction(() => document.activeElement.classList.contains("leftToggle"));

  // Fold the right pane by dragging it shut. The room takes the whole width.
  await drag("right", 420);
  await p.locator(".memoryPanel").waitFor({ state: "hidden" });
  assert.equal((await box(".room")).width, 1440);
  await button("Cuộc trò chuyện mới").waitFor();
  await shot("folded");
  await p.reload();
  await input.waitFor();
  assert.equal((await box(".room")).width, 1440);
  await button("Mở lịch sử").click();
  assert.equal((await box(".historyPanel")).width, 200);
  await button("Mở bộ nhớ").click();
  assert.equal(Math.round((await box(".memoryPanel")).width), Math.round(right + 120));
  await button("Thu gọn thanh phải").click();
  await button("Thu gọn thanh trái").click();
  assert.deepEqual(Object.keys(JSON.parse(await stored())).sort(), ["left", "right", "shut"]);
  console.log("PASS · drag, limits, double click, keyboard, folding, remembered after a reload");

  // Folded panes still open as overlays on small windows.
  await p.setViewportSize({ width: 945, height: 949 });
  await button("Mở bộ nhớ").click();
  await p.locator(".studio.notes .memoryPanel").waitFor();
  const cover = (await box(".memoryPanel")).width;
  await drag("right", -60);
  assert.equal(Math.round((await box(".memoryPanel")).width), Math.round(cover + 60));
  await shot("cover");
  await p.keyboard.press("Escape");
  await p.locator(".memoryPanel").waitFor({ state: "hidden" });
  await button("Mở lịch sử").click();
  await fits();
  await p.setViewportSize({ width: 390, height: 844 });
  await button("Mở lịch sử").click();
  await p.locator(".studio.history .historyPanel").waitFor();
  assert.equal(await p.locator(".divider:visible").count(), 0);
  assert.equal((await box(".historyPanel")).width, 304);
  await shot("phone-left");
  await p.keyboard.press("Escape");
  await p.setViewportSize({ width: 1440, height: 900 });
  await button("Mở bộ nhớ").click();
  const { violations } = await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  assert.deepEqual(violations.map((v) => [v.id, v.nodes.map((n) => n.target.join())]), []);
  assert.deepEqual(errors, []);
  console.log("PASS · overlays on small windows, axe");
} catch (e) {
  console.log(errors);
  await shot("failed");
  throw e;
} finally {
  await browser.close();
  srv.closeAllConnections();
  srv.close();
  portal.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
}
