import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const out = ".local/pictures/pc";
const bridge = await import(pathToFileURL(join(process.cwd(), "server/bridge.mjs")).href);
const Kind = Object.values(bridge).find((x) => x.prototype?.peers);
// The machines of the demo speak like the released Hub. PC-01 has the new one.
const real = Kind.prototype.peers;
Kind.prototype.peers = function (actor, a) {
  if (a.name === "PC-01") a.mirror = a.mirror.map((m) => ({ state: "ok", ...m }));
  return real.call(this, actor, a);
};
export default async ({ page: p, browser, shot, theme, size, button }) => {
  const all = async (name, tall = 1000) => {
    for (const [w, h] of [[1440, 900], [1024, 768]])
      for (const t of w === 1440 ? ["light", "dark"] : ["light"]) {
        await size(w, h);
        await theme(t);
        await shot(name + "-" + w + (t === "dark" ? "-dark" : ""));
      }
    const parts = [];
    for (const w of [390, 320])
      for (const t of ["light", "dark"]) {
        await size(w, tall);
        await theme(t);
        parts.push(name + "-" + w + "-" + t);
        await shot(parts.at(-1));
        if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) console.log(name, w, "WIDE");
      }
    const c = await browser.newContext({ viewport: { width: 1450, height: tall } }),
      s = await c.newPage();
    await s.setContent('<body style="margin:0;display:flex;gap:10px;background:#888">' + parts.map((n) => '<img src="data:image/png;base64,' + readFileSync(join(out, n + ".png")).toString("base64") + '">').join(""));
    await s.waitForTimeout(150);
    await s.screenshot({ path: join(out, name + "-phone.png") });
    await c.close();
    for (const n of parts) rmSync(join(out, n + ".png"));
    await size(1440, 900);
    await theme("light");
  };
  await p.evaluate(() => (location.hash = "#settings/sync"));
  await p.getByText("Các máy của bạn").waitFor();
  await p.getByText("1 tệp cần bạn chọn").waitFor({ timeout: 20000 });
  console.log(await p.getByRole("navigation", { name: "Các mục cài đặt" }).innerText().then((t) => t.replaceAll("\n", " | ")));
  await all("web-sync");
  await button("Thêm máy").click();
  await all("web-add", 844);
  await p.keyboard.press("Escape");
  await button("Đồng bộ ngay").click();
  await p.waitForTimeout(400);
  await shot("web-now");
  await p.getByText("PC-01: 1 tệp cần bạn chọn.").waitFor({ timeout: 30000 });
  await shot("web-now-done");
  await p.getByRole("button", { name: "Tùy chọn · PC-01" }).click();
  await shot("web-menu");
  await p.keyboard.press("Escape");
};
