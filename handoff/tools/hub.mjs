// Pictures and trials on the new release with the real server and invented AIs.
// From the repository root, after `node enterprise/build.mjs` with the same HUB_OUT:
// HUB_OUT=.local/peek node handoff/tools/hub.mjs .local/pictures handoff/tools/tour.mjs
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { demo } from "./seed.mjs";
import { brain } from "./brain.mjs";
const root = process.cwd(), [out, script] = process.argv.slice(2).map((p) => resolve(p));
mkdirSync(out, { recursive: true });
const { chromium } = createRequire(join(root, "package.json"))("playwright-core");
const { choose } = await import(pathToFileURL(join(root, "tests/ui.mjs")).href);
const play = await import(pathToFileURL(script).href);
const d = await demo({ root });
const ai = await brain(d, play.options);
const browser = await chromium.launch({ channel: "msedge" });
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light", permissions: ["clipboard-read", "clipboard-write"] });
  // Nothing outside this computer is opened, and a new tab closes again at once.
  await context.route((url) => url.hostname !== "127.0.0.1", (route) => route.abort());
  const page = await context.newPage(), popups = [];
  context.on("page", (p) => { popups.push(p.url()); p.close().catch(() => {}); });
  page.setDefaultTimeout(9000);
  page.on("pageerror", (e) => errors.push("pageerror " + e.message));
  page.on("console", (m) => m.type() === "error" && !m.text().includes("status of") && errors.push("console " + m.text()));
  const requests = [];
  page.on("response", async (r) => r.url().includes("/v1") && requests.push({ at: Date.now(), op: (() => { try { const v = JSON.parse(r.request().postData()); return v.data?.op ? v.data.op + (v.data.action ? "." + v.data.action : "") : v.op; } catch { return "?"; } })(), status: r.status() }));
  page.on("response", async (r) => { if (r.url().includes("/v1") && r.status() >= 400) console.log("refused", r.status(), r.request().postData()?.slice(0, 160), (await r.text().catch(() => "")).slice(0, 200)); });
  const button = (name, exact = true) => page.getByRole("button", { name, exact });
  const label = (name) => page.getByLabel(name, { exact: true });
  await page.goto(d.invite);
  await label("Mật khẩu").fill(d.password);
  await label("Nhập lại mật khẩu").fill(d.password);
  await page.getByText("Ghi nhớ đăng nhập trên máy này").click();
  await page.getByRole("button", { name: /^Kích hoạt/ }).click();
  await label("Tin nhắn").waitFor();
  const ids = play.empty ? {} : d.seed();
  if (!play.empty) {
    await page.reload();
    await label("Tin nhắn").waitFor();
    await choose(page, "Dự án", "Website bán hàng").catch((e) => console.log("project:", e.message.split("\n")[0]));
  }
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(180);
    await page.screenshot({ path: join(out, name + ".png"), animations: "disabled" });
  };
  const theme = async (v) => {
    await page.emulateMedia({ colorScheme: v });
    await page.waitForTimeout(60);
  };
  const size = (width, height) => page.setViewportSize({ width, height });
  await play.default({ page, context, browser, d, ai, ids, shot, theme, size, button, label, choose, requests, errors, popups });
  console.log("done", out);
} catch (e) {
  console.log("FAILED", e.stack.split("\n").slice(0, 9).join("\n"));
  await browser.contexts()[0]?.pages()[0]?.screenshot({ path: join(out, "failed.png") }).catch(() => {});
  process.exitCode = 1;
} finally {
  if (errors.length) console.log("ERRORS\n" + errors.slice(0, 12).join("\n"));
  await browser.close();
  await d.close();
  process.exit();
}
