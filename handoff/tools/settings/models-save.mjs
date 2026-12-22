// Three quick changes, another tab in between, and a Hub that refuses.
export default async ({ page, context, d, shot, button, label }) => {
  const open = async (p) => {
    await p.evaluate(() => (location.hash = "#settings/accounts"));
    await p.getByText("Model và mức suy luận").waitFor();
  };
  const pick = async (p, name, value) => {
    await p.locator(".modelBox").getByRole("combobox", { name }).click();
    await p.getByRole("option", { name: value }).first().click();
  };
  const seen = async (p) => (await p.locator(".modelBox [role=combobox]").allTextContents()).join(" | ") + " | auto " + (await p.locator(".modelBox [role=switch]").getAttribute("aria-checked"));
  const calls = [];
  page.on("request", (r) => { const b = r.postDataJSON?.(); if (b?.op === "models" || b?.data?.op === "models") calls.push(1); });
  await open(page);
  await pick(page, "Suy luận", "Cao");
  await pick(page, "Tốc độ", /^Nhanh/);
  await page.locator(".modelBox [role=switch]").click();
  await page.waitForTimeout(900);
  console.log("first tab ", await seen(page), "requests", calls.length);
  // The same person in a second tab.
  const two = await context.newPage();
  await two.goto(page.url());
  await Promise.race([two.getByText("Model và mức suy luận").waitFor(), two.getByLabel("Email", { exact: true }).waitFor()]);
  if (await two.getByLabel("Email", { exact: true }).count()) {
    await two.getByLabel("Email", { exact: true }).fill("chu@finora.test");
    await two.getByLabel("Mật khẩu", { exact: true }).fill(d.password);
    await two.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await two.getByText("Model và mức suy luận").waitFor();
  }
  await two.waitForTimeout(500);
  console.log("second tab", await seen(two));
  await pick(two, "Suy luận", "Tối đa");
  await pick(page, "Tốc độ", "Tiêu chuẩn");
  await page.waitForTimeout(1500);
  console.log("both       ", await seen(page), "/", await seen(two));
  // The Hub says no: the old choice comes back and the reason shows.
  await context.route("**/*", async (route) => {
    const b = route.request().method() === "POST" ? route.request().postData() || "" : "";
    if (b.includes('"op":"models"')) return route.fulfill({ status: 400, json: { error: "Hub đang bận. Thử lại sau." } });
    return route.continue();
  });
  await pick(page, "Suy luận", "Thấp");
  await page.getByText("Hub đang bận").waitFor();
  console.log("refused    ", await seen(page));
  await page.locator(".setPage").evaluate((x) => x.scrollTo(0, 9999));
  await shot("models-refused");
  await two.close();
};
