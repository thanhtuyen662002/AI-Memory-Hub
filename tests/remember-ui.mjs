// Stay signed in across reloads, a new tab and a server update.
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

const dir = mkdtempSync(join(tmpdir(), "finora-remember-")),
  key = randomBytes(32),
  ticket = randomBytes(32).toString("hex"),
  engine = new Engine(dir, randomBytes(32).toString("hex")),
  origin = "http://127.0.0.1",
  email = "admin@example.test",
  pass = "Sample-password-2026!",
  errors = [];
let portal, srv, port = 0;
async function up() {
  portal = createPortal(dir, key, (d, k, db) =>
    rooms(d, k, db, async (actor, a) => Response.json(await engine.handle(actor, a))),
  );
  srv = web(portal, (process.env.HUB_OUT || ".local/enterprise") + "/public", origin);
  srv.prependListener("request", (req) => {
    if (req.headers.host === "127.0.0.1:" + port) req.headers.host = "127.0.0.1";
    if (req.headers.origin === origin + ":" + port) req.headers.origin = origin;
  });
  srv.listen(port, "127.0.0.1");
  await once(srv, "listening");
  port = srv.address().port;
}
async function down() {
  srv.closeAllConnections();
  await new Promise((r) => srv.close(r));
  portal.close();
}
await up();
portal.bootstrap(email, digest(ticket));
const url = origin + ":" + port;
const browser = await chromium.launch({ channel: "msedge" });
async function open(ctx, path = "") {
  const p = await ctx.newPage();
  p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  await p.goto(url + path);
  return p;
}
const label = (p, name) => p.getByLabel(name, { exact: true });
const click = (p, name) => p.getByRole("button", { name, exact: true }).last().click();
const ready = (p) => label(p, "Tin nhắn").waitFor();
const saved = (p) => p.evaluate(() => localStorage.getItem("finora-device"));
const box = (p) => p.getByLabel(/Ghi nhớ đăng nhập trên máy này/);
async function login(p, remember) {
  await label(p, "Email").fill(email);
  await label(p, "Mật khẩu").fill(pass);
  assert.equal(await box(p).isChecked(), false);
  if (remember) await box(p).check();
  await click(p, "Đăng nhập");
  await ready(p);
}
async function logout(p) {
  await click(p, "Tài khoản và thành viên");
  await click(p, "Đăng xuất");
  await label(p, "Mật khẩu").waitFor();
}
try {
  const desk = await browser.newContext({ viewport: { width: 1320, height: 840 } });
  const a = await open(desk, "/#invite=" + ticket);
  await label(a, "Mật khẩu").fill(pass);
  await label(a, "Nhập lại mật khẩu").fill(pass);
  await click(a, "Kích hoạt và đăng nhập");
  await ready(a);
  assert.equal(await saved(a), null);
  await a.reload();
  await label(a, "Mật khẩu").waitFor();
  for (const width of [1320, 320]) {
    await a.setViewportSize({ width, height: 840 });
    assert(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const { violations } = await new AxeBuilder({ page: a }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    assert.deepEqual(violations.map((v) => v.id), []);
    if (process.env.HUB_SHOTS) await a.screenshot({ path: join(process.env.HUB_SHOTS, "remember-" + width + ".png") });
  }
  await a.setViewportSize({ width: 1320, height: 840 });
  // The option has to be drawn, and has to look different once ticked.
  const drawn = () =>
    box(a).evaluate((e) => {
      const s = getComputedStyle(e);
      return [e.offsetWidth, parseFloat(s.borderTopWidth) > 0, s.backgroundColor];
    });
  const blank = await drawn();
  assert.deepEqual(blank.slice(0, 2), [18, true]);
  await box(a).check();
  assert.notEqual((await drawn())[2], blank[2]);
  if (process.env.HUB_SHOTS) await a.screenshot({ path: join(process.env.HUB_SHOTS, "remember-on.png") });
  await box(a).uncheck();
  await login(a, true);
  await a.getByLabel("Chọn dự án").selectOption("+");
  await label(a, "Nội dung").fill("Dự án nhớ");
  await click(a, "Lưu");
  await a.locator(".roomhead").getByText(/Dự án nhớ/).waitFor();
  for (let i = 0; i < 2; i++) {
    await a.reload();
    await ready(a);
    await a.locator(".roomhead").getByText(/Dự án nhớ/).waitFor();
  }
  const b = await open(desk);
  await ready(b);
  const text = await saved(a);
  assert(!text.includes(pass) && !/"key"|privateKey|"device"/.test(text));
  assert.deepEqual(Object.keys(JSON.parse(text)), ["sid", "email", "body"]);
  await b.close();
  console.log("PASS · opt-in, reload, new tab, same project, only a sealed copy on the device, axe, 2 widths");

  // A deployment: the server goes away, then a new process takes over.
  await down();
  await a.goto("about:blank");
  await up();
  await a.route("**/v1", (r) => r.fulfill({ status: 502, body: "" }));
  await a.goto(url);
  await a.getByText(/Đang thử lại/).waitFor();
  assert(await saved(a));
  await a.unroute("**/v1");
  await ready(a);
  console.log("PASS · signed in after a server update, waits through a restart");

  const phone = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const c = await open(phone);
  await login(c, true);
  await click(a, "Tài khoản và thành viên");
  await click(a, "Bảo mật");
  await a.getByText(/Ghi nhớ đến/).nth(1).waitFor();
  await click(a, "Thu hồi");
  await a.getByText(/Ghi nhớ đến/).nth(1).waitFor({ state: "hidden" });
  await c.reload();
  await label(c, "Mật khẩu").waitFor();
  assert.equal(await saved(c), null);
  await a.keyboard.press("Escape");
  await logout(a);
  assert.equal(await saved(a), null);
  assert.equal(await a.evaluate(() => sessionStorage.length), 0);
  await a.reload();
  await label(a, "Mật khẩu").waitFor();
  await login(a, false);
  await a.reload();
  await label(a, "Mật khẩu").waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS · remote revocation, sign-out and unticked sign-in leave nothing behind");
} catch (e) {
  console.log(errors);
  for (const p of browser.contexts().flatMap((x) => x.pages()))
    console.log(p.url(), (await p.locator("body").innerText().catch(() => "")).slice(0, 500));
  throw e;
} finally {
  await browser.close();
  await down();
  rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
}
