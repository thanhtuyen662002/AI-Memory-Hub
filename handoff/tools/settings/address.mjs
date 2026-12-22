// Projects: choose, create, hide, show. The address, the back button and a reload.
export default async ({ page, browser, d, shot, theme, size, button, label }) => {
  const at = () => page.evaluate(() => location.hash + " " + history.length);
  await page.evaluate(() => (location.hash = "#work"));
  await page.locator(".sideFoot, .side").first().waitFor().catch(() => {});
  await button("Dự án: Cá nhân").click();
  await page.getByText("Website bán hàng", { exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: /^Cài đặt/ }).first().click();
  await page.getByRole("dialog").waitFor();
  console.log("open", await at());
  await page.getByRole("button", { name: "Dự án & tệp", exact: true }).click();
  console.log("files", await at());
  await button("Tùy chọn cho Website bán hàng").waitFor();
  const project = page.getByRole("combobox", { name: "Dự án đang mở" });
  await project.click();
  await page.getByRole("option", { name: "Cá nhân", exact: true }).click();
  await page.waitForTimeout(400);
  console.log("other project", await at(), "menu for Cá nhân:", await page.getByRole("button", { name: /^Tùy chọn cho/ }).count());
  await shot("project-personal");
  // Make one, hide it, make it again by its name.
  await button("Dự án mới").click();
  await label("Tên dự án").fill("Website bán hàng");
  await button("Tạo dự án").click();
  await page.getByText("Đã có dự án tên này.").waitFor();
  await label("Tên dự án").fill("Sổ tay nội bộ và quy trình chăm sóc khách hàng của cửa hàng Hoa Mai chi nhánh 2");
  await button("Tạo dự án").click();
  await page.getByRole("button", { name: /^Tùy chọn cho Sổ tay/ }).waitFor();
  console.log("made", await at());
  await size(320, 640);
  await shot("project-long-320");
  await size(1440, 900);
  await page.getByRole("button", { name: /^Tùy chọn cho Sổ tay/ }).click();
  await page.getByRole("menuitem", { name: /Ẩn dự án này/ }).click();
  await page.getByText(/^Đã ẩn/).waitFor();
  await page.waitForTimeout(500);
  await shot("project-hidden");
  await page.getByRole("button", { name: "Dự án đã ẩn · 1" }).click();
  await button("Hiện lại").waitFor();
  await button("Dự án mới").click();
  await label("Tên dự án").fill("sổ tay nội bộ và quy trình chăm sóc khách hàng của cửa hàng Hoa Mai chi nhánh 2");
  await button("Tạo dự án").click();
  await page.getByText(/từng bị ẩn/).waitFor();
  console.log("shown again", await at(), await page.getByRole("button", { name: /^Tùy chọn cho Sổ tay/ }).count());
  // Import into the project with the long name on a small phone.
  await page.evaluate(() => (location.hash = "#settings/import"));
  await size(320, 640);
  await page.getByRole('dialog').locator('input[type="file"]').setInputFiles(".local/samples/import/chatgpt.zip");
  await page.getByRole("button", { name: /^Thêm vào/ }).waitFor();
  await page.waitForTimeout(400);
  await shot("import-long-320");
  console.log("overflow", await page.evaluate(() => document.querySelector(".setPage").scrollWidth - document.querySelector(".setPage").clientWidth));
  await size(1440, 900);
  await page.reload();
  await Promise.race([page.getByRole("dialog").waitFor(), label("Email").waitFor()]);
  if (await label("Email").count()) {
    await label("Email").fill("chu@finora.test");
    await label("Mật khẩu").fill(d.password);
    await button("Đăng nhập").click();
    await page.getByRole("dialog").waitFor();
  }
  await page.getByText("Nhập hội thoại").first().waitFor();
  console.log("after a reload", await at(), await page.getByRole("combobox", { name: "Dự án nhận" }).textContent());
  await page.goBack();
  await page.waitForTimeout(400);
  console.log("back", await at(), "dialog", await page.getByRole("dialog").count());
  // The Windows program opens the website at the accounts, in a browser that may not be signed in.
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(d.url + "/#settings/accounts");
  await guest.getByLabel("Email", { exact: true }).fill("chu@finora.test");
  await guest.getByLabel("Mật khẩu", { exact: true }).fill(d.password);
  await guest.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await guest.getByRole("dialog").getByRole("button", { name: "Kết nối tài khoản" }).waitFor();
  console.log("signed in at", await guest.evaluate(() => location.hash));
};
