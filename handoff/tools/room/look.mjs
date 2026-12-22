// node handoff/tools/room/look.mjs .local/pictures handoff/tools/room/<script>.mjs
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
const out = resolve(process.argv[2]), dir = resolve(process.env.ROOM_OUT || ".local/room");
mkdirSync(out, { recursive: true });
const mime = { html: "text/html; charset=utf-8", js: "text/javascript", css: "text/css", svg: "image/svg+xml", woff2: "font/woff2" };
const srv = createServer((q, r) => {
  const name = q.url.split("?")[0] === "/" ? "index.html" : q.url.slice(1).split("?")[0];
  if (!existsSync(join(dir, name))) return r.writeHead(404).end();
  r.writeHead(200, { "Content-Type": mime[name.split(".").at(-1)], "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'" });
  r.end(readFileSync(join(dir, name)));
}).listen(0, "127.0.0.1");
await new Promise((ok) => srv.once("listening", ok));
const url = "http://127.0.0.1:" + srv.address().port + "/";
const browser = await chromium.launch({ channel: "msedge" });
const errors = [];
const open = async (options = {}) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light", ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => errors.push("pageerror " + e.message.slice(0, 400)));
  page.on("console", (m) => m.type() === "error" && errors.push("console " + m.text().slice(0, 400)));
  const go = async (hash = "") => {
    await page.goto(url + "?" + Math.random() + hash);
    await page.getByLabel("Tin nhắn", { exact: true }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(120);
  };
  const shot = async (name) => {
    await page.waitForTimeout(160);
    await page.screenshot({ path: join(out, name + ".png"), animations: "disabled" });
  };
  return { page, context, go, shot, size: (width, height) => page.setViewportSize({ width, height }), theme: (v) => page.emulateMedia({ colorScheme: v }),
    button: (name, exact = true) => page.getByRole("button", { name, exact }), label: (name) => page.getByLabel(name, { exact: true }), ids: null };
};
try {
  await (await import(pathToFileURL(resolve(process.argv[3])).href)).default({ open, url, browser, out });
  console.log("done");
} catch (e) {
  console.log("FAILED", e.stack.split("\n").slice(0, 9).join("\n"));
  await browser.contexts()[0]?.pages()[0]?.screenshot({ path: join(out, "failed.png") }).catch(() => {});
  process.exitCode = 1;
} finally {
  if (errors.length) console.log([...new Set(errors)].slice(0, 12).join("\n"));
  await browser.close();
  srv.close();
  process.exit();
}
