// A message that could not be sent survives a lock of the page.
export default async ({ page, context, d, shot, button, label }) => {
  await page.route("**/v1", (route) => route.request().postData()?.includes('"op":"run"') ? route.abort() : route.fallback());
  await button("Cuộc trò chuyện mới").first().click();
  await label("Tin nhắn").fill("Việc đang dở khi mất mạng");
  await label("Tin nhắn").press("Enter");
  await page.getByText("Chưa gửi được.", { exact: false }).waitFor();
  await label("Tin nhắn").fill("Câu tiếp theo đang gõ");
  await context.clearCookies();
  await label("Mật khẩu").waitFor({ timeout: 40000 });
  await shot("locked");
  await page.unroute("**/v1");
  if (await label("Email").count()) await label("Email").fill("chu@finora.test");
  await label("Mật khẩu").fill(d.password);
  await button("Đăng nhập").click();
  await label("Tin nhắn").waitFor();
  await page.getByText("Việc đang dở khi mất mạng").first().waitFor();
  console.log("draft:", await label("Tin nhắn").inputValue());
  await shot("back");
  await button("Gửi lại").click();
  await page.waitForTimeout(1500);
  console.log("still unsent:", await page.getByText("Chưa gửi được.", { exact: false }).count(), await page.evaluate(() => location.hash));
};
