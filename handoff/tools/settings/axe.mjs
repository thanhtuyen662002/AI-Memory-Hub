// Accessibility of every screen of mine, in both themes and on a phone.
import { createRequire } from "node:module";
const need = createRequire(process.cwd() + "/package.json");
const { AxeBuilder } = need("@axe-core/playwright");
export default async ({ page, d, theme, size, button, label }) => {
  d.engine.login = (s, p) => d.engine.logins.set(p.id, { child: { kill() {} }, actor: s.actor, at: Date.now(), url: "https://auth.openai.com/codex/device", code: "KX4P-9TQZ2" });
  const handle = d.engine.handle.bind(d.engine);
  d.engine.handle = (actor, a) => handle(actor, a.op === "versions" ? { ...a, op: "info" } : a);
  const check = async (name) => {
    for (const t of ["light", "dark"]) {
      await theme(t);
      await page.waitForTimeout(250);
      const r = await new AxeBuilder({ page }).include(".dialog").analyze();
      for (const v of r.violations) console.log(name, t, v.id, v.impact, v.nodes.slice(0, 3).map((n) => n.target.join(" ") + " :: " + n.failureSummary.split("\n")[1]?.trim().slice(0, 140)).join(" || "));
    }
    await theme("light");
    console.log("checked", name);
  };
  await page.evaluate(() => (location.hash = "#work"));
  await button("Dự án: Cá nhân").click();
  await page.getByText("Website bán hàng", { exact: true }).click();
  for (const [at, text] of [["accounts", "Mây"], ["files", "package.json"], ["import", "Cách lấy tệp xuất"], ["server", "Bộ nhớ"]]) {
    await page.evaluate((x) => (location.hash = "#settings/" + x), at);
    await page.getByRole("dialog").getByText(text).first().waitFor();
    await page.waitForTimeout(300);
    await check(at);
    await size(390, 844);
    await check(at + " 390");
    await size(1440, 900);
  }
  await page.evaluate(() => (location.hash = "#settings/accounts"));
  await button("Kết nối tài khoản").click();
  await check("choose");
  await page.getByRole("button", { name: /^Codex/ }).click();
  await page.getByText("KX4P").waitFor();
  await page.getByRole("button", { name: "Cách khác" }).click();
  await check("code");
  await page.getByRole("button", { name: /^Access Token/ }).click();
  await check("token");
  await button("Quay lại").click();
  await page.getByRole("button", { name: "Cách khác" }).click();
  await page.getByRole("button", { name: /^Khóa API/ }).click();
  await check("key");
  await page.keyboard.press("Escape");
};
