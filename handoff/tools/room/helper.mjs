import { choose, fits, themes } from "../../../tests/ui.mjs";
export default async ({ open }) => {
  const a = await open();
  await a.go("#work");
  await choose(a.page, "Dự án", "Thử nhóm");
  await a.page.waitForTimeout(200);
  console.log(await a.page.getByRole("button", { name: /^Dự án/ }).first().getAttribute("aria-label"));
  await fits(a.page, "wide");
  await themes(a.page, async (t) => console.log(t, await a.page.evaluate(() => getComputedStyle(document.body).backgroundColor)));
  await a.page.getByRole("button", { name: "Model: tự động" }).click();
  await a.page.waitForTimeout(300);
  console.log(await a.page.getByRole("combobox").evaluateAll((l) => l.map((e) => e.innerText)));
};
