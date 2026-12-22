export default async ({ page, d, shot, theme, size, button }) => {
  await page.evaluate(() => (location.hash = "#work"));
  await button("Dự án: Cá nhân").click();
  await page.getByText("Website bán hàng", { exact: true }).click();
  await page.evaluate(() => (location.hash = "#settings/accounts"));
  await page.getByText("Mây").first().waitFor();
  await page.waitForTimeout(700);
  await shot("accounts-light");
  await theme("dark");
  await shot("accounts-dark");
  await theme("light");
  await size(1024, 768);
  await shot("accounts-1024");
  await size(390, 844);
  await shot("accounts-390");
  await size(320, 640);
  await shot("accounts-320");
};
