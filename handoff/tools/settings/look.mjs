// Runs one of the scripts beside this file on the real server with invented accounts.
// HUB_OUT=.local/peek node handoff/tools/settings/look.mjs .local/pictures handoff/tools/settings/accounts.mjs
// import.mjs and address.mjs need make-exports.mjs first.
// The script exports default async ({ page, d, ids, shot, theme, size, button, label }) => {}
import "../guard.mjs";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { demo } from "../seed.mjs";
const root = process.cwd(), [out, script] = process.argv.slice(2).map((p) => resolve(p));
mkdirSync(out, { recursive: true });
const need = createRequire(join(root, "package.json"));
const { chromium } = need("playwright-core");
const d = await demo({ root });
const browser = await chromium.launch({ channel: "msedge" });
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  page.on("pageerror", (e) => errors.push("pageerror " + e.message));
  page.on("console", (m) => m.type() === "error" && !m.text().includes("status of") && errors.push("console " + m.text()));
  const button = (name, exact = true) => page.getByRole("button", { name, exact });
  const label = (name) => page.getByLabel(name, { exact: true });
  await page.goto(d.invite);
  await label("Mật khẩu").fill(d.password);
  await label("Nhập lại mật khẩu").fill(d.password);
  await page.getByRole("button", { name: /^Kích hoạt/ }).click();
  await label("Tin nhắn").waitFor();
  const ids = d.seed();
  await page.reload();
  // Without a remembered session the page asks again after a reload.
  await Promise.race([label("Tin nhắn").waitFor(), label("Email").waitFor()]);
  if (await label("Email").count()) {
    await label("Email").fill("chu@finora.test");
    await label("Mật khẩu").fill(d.password);
    await page.getByText("Ghi nhớ đăng nhập trên máy này").click();
    await button("Đăng nhập").click();
    await label("Tin nhắn").waitFor();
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
  await (await import(pathToFileURL(script).href)).default({ page, context, browser, d, ids, shot, theme, size, button, label });
  console.log("done", out);
} catch (e) {
  console.log("FAILED", e.message.split("\n").slice(0, 14).join("\n"));
  const p = browser.contexts()[0]?.pages()[0];
  await p?.screenshot({ path: join(out, "failed.png") }).catch(() => {});
  process.exitCode = 1;
} finally {
  if (errors.length) console.log(errors.slice(0, 12).join("\n"));
  await browser.close();
  await d.close();
  process.exit();
}
