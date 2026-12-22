import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const axe = readFileSync(createRequire(process.cwd() + "/package.json").resolve("axe-core/axe.min.js"), "utf8");
const shop = encodeURIComponent("Website bán hàng");
export default async ({ open }) => {
  const a = await open();
  await a.go("#work");
  const ids = await a.page.evaluate(() => window.hub.ids);
  await a.context.close();
  const at = (t) => (t ? "#work/" + ids[t] + "/" + shop : "#work//" + shop);
  const found = new Map();
  const one = async (theme, w, h) => {
    const b = await open({ colorScheme: theme, viewport: { width: w, height: h }, bypassCSP: true });
    const { page, go, button } = b;
    const check = async (name) => {
      await page.evaluate(() => Promise.allSettled(document.getAnimations().filter((a) => a.effect.getComputedTiming().iterations !== Infinity).map((a) => a.finished)));
      await page.evaluate(axe);
      const r = await page.evaluate(() => axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] }));
      for (const v of r.violations) for (const n of v.nodes.slice(0, 2)) {
        const key = v.id + " " + n.target.join(" ");
        if (!found.has(key)) found.set(key, `${theme} ${w} ${name}: ${v.id} ${n.target.join(" ")} — ${n.failureSummary.split("\n")[1] || ""}`);
      }
      const wide = await page.evaluate(() => {
        const out = [];
        if (document.documentElement.scrollWidth > innerWidth) out.push("page scrolls sideways");
        for (const el of document.querySelectorAll("button, h1, h2, p, span, b, small")) {
          const r = el.getBoundingClientRect();
          if (r.width && r.right > innerWidth + 1 && !el.closest(".tableBox, .codeBox, .diff, pre")) out.push(el.className + " " + el.textContent.slice(0, 30));
        }
        return out.slice(0, 4);
      });
      for (const x of wide) found.set(theme + w + name + x, `${theme} ${w} ${name}: WIDE ${x}`);
    };
    for (const t of ["", "t1", "t2", "t4", "t5", "t6"]) {
      await go(at(t));
      await check(t || "blank");
    }
    await button("Mở Ghi nhớ").click();
    await page.getByRole("button", { name: /^Đã bỏ/ }).click();
    await check("memory");
    if (w < 1060) await page.keyboard.press("Escape");
    const rail = page.getByRole("searchbox", { name: "Tìm cuộc trò chuyện" });
    if (!(await rail.isVisible())) { await button("Mở thanh bên").click(); await check("rail"); }
    await rail.fill("lưu trữ");
    await button("Tìm trong mọi dự án").click();
    await page.locator(".hit").nth(1).waitFor();
    await check("search");
    await go(at("t2"));
    await button("bang-gia.csv").click();
    await page.locator(".fileText").waitFor();
    await check("file");
    await page.keyboard.press("Escape");
    // A message on its way to another machine.
    await page.evaluate(() => { window.hub.hold = new Promise(() => {}); window.hub.set((s) => Object.assign(s.view, { target: "m2", targetName: "LAPTOP-02" })); });
    await page.locator(".placeNote").waitFor();
    await page.getByLabel("Tin nhắn", { exact: true }).fill("Hỏi máy kia");
    await button("Gửi").click();
    await button("Rút lại").waitFor();
    await check("machine");
    await b.context.close();
  };
  await Promise.all([one("light", 1440, 900), one("dark", 1440, 900), one("light", 320, 640), one("dark", 390, 800), one("light", 844, 390), one("dark", 1024, 768)]);
  console.log([...found.values()].join("\n") || "no findings");
};
