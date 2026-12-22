export default async ({ page, shot, theme, size, button }) => {
  await page.getByRole("button", { name: /^Model/ }).click();
  await shot("models-light");
  await theme("dark");
  await shot("models-dark");
  await size(390, 800);
  await shot("models-phone");
};
