// Open pages of a machine in Edge and take pictures. Used by the scripts here.
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { need, R } from "./base.mjs";
const { chromium } = need("playwright-core");
process.chdir(join(R, ".local/pc"));
// SHOTS names another folder, so that pictures of two versions can be compared.
export const out = join(R, process.env.SHOTS || ".local/pictures/pc");
mkdirSync(out, { recursive: true });
export async function browser() {
  const b = await chromium.launch({ channel: "msedge" });
  const errors = [];
  async function page(url, { width = 1440, height = 900, scheme = "light", mobile } = {}) {
    const context = await b.newContext({ viewport: { width, height }, colorScheme: scheme, ...(mobile && { hasTouch: true, isMobile: true }) });
    const p = await context.newPage();
    p.setDefaultTimeout(9000);
    p.on("pageerror", (e) => errors.push("pageerror " + e.message));
    p.on("console", (m) => m.type() === "error" && !m.text().includes("status of") && errors.push("console " + m.text()));
    await p.goto(url);
    return p;
  }
  const shot = async (p, name) => {
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(220);
    await p.screenshot({ path: join(out, name + ".png"), animations: "disabled" });
  };
  // The page or a scroll area is wider than the screen.
  const wide = (p) =>
    p.evaluate(() =>
      [...document.querySelectorAll("body *")]
        .filter((e) => !e.matches("input") && e.scrollWidth > e.clientWidth + 1 && !["visible", "hidden"].includes(getComputedStyle(e).overflowX) && e.clientWidth > 0)
        .map((e) => e.className || e.tagName)
        .concat(document.documentElement.scrollWidth > innerWidth ? ["page"] : []),
    );
  // One screen in both themes at the two phone widths, side by side, and large.
  async function all(p, name, { height = 900, tall = 1100, large = [1440, 1024] } = {}) {
    for (const width of large)
      for (const scheme of width === 1440 ? ["light", "dark"] : ["light"]) {
        await p.emulateMedia({ colorScheme: scheme });
        await p.setViewportSize({ width, height: width === 1024 ? 768 : height });
        await shot(p, name + "-" + width + (scheme === "dark" ? "-dark" : ""));
        const w = await wide(p);
        if (w.length) console.log(name, width, "WIDE", JSON.stringify(w));
      }
    const parts = [];
    for (const [width, scheme] of [[390, "light"], [390, "dark"], [320, "light"], [320, "dark"]]) {
      await p.emulateMedia({ colorScheme: scheme });
      await p.setViewportSize({ width, height: tall });
      const part = name + "-" + width + (scheme === "dark" ? "-dark" : "");
      await shot(p, part);
      parts.push(part);
      const w = await wide(p);
      if (w.length) console.log(name, width, "WIDE", JSON.stringify(w));
    }
    const context = await b.newContext({ viewport: { width: 1450, height: tall } }),
      sheet = await context.newPage();
    await sheet.setContent(
      '<body style="margin:0;display:flex;gap:10px;background:#888">' +
        parts.map((n) => '<img src="data:image/png;base64,' + readFileSync(join(out, n + ".png")).toString("base64") + '">').join(""),
    );
    await sheet.waitForTimeout(150);
    await sheet.screenshot({ path: join(out, name + "-phone.png") });
    await context.close();
    for (const n of parts) rmSync(join(out, n + ".png"));
    await p.emulateMedia({ colorScheme: "light" });
    await p.setViewportSize({ width: 1440, height });
  }
  return { b, page, shot, wide, all, errors };
}
// Every script: build a world, run, always clean up.
export async function run(make, job) {
  const w = await make(),
    v = await browser();
  const guard = setTimeout(() => (console.log("TOO LONG"), process.exit(1)), 105000);
  let ok = true;
  try {
    await job(w, v);
  } catch (e) {
    ok = false;
    for (const [i, p] of v.b.contexts().flatMap((c) => c.pages()).entries()) {
      await v.shot(p, "failed-" + i).catch(() => {});
      console.log("PAGE", i, await p.evaluate(() => location.hash + "\n" + document.body.innerText.slice(0, 1500)).catch(() => ""));
    }
    console.log("FAILED", e.stack.split("\n").slice(0, 9).join("\n"));
  }
  console.log(ok ? "OK" : "NOT OK", v.errors.slice(0, 10).join("\n"));
  await v.b.close();
  await w.close();
  clearTimeout(guard);
  process.exit(ok ? 0 : 1);
}
