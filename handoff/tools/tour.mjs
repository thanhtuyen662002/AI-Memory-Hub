// One working day on the new release: ask, let AIs split the work, approve an
// edit, look at it, undo it, keep a rule, find things again. With times.
export const options = { pace: 1 };
export default async ({ page, d, ai, shot, theme, size, button, label, requests }) => {
  const t0 = () => Date.now(), box = label("Tin nhắn");
  const seen = (text, ms = 15000) => page.locator(".feed, .dock").getByText(text, { exact: false }).first().waitFor({ timeout: ms });
  const free = () => page.waitForFunction(() => !document.querySelector('[aria-label="Dừng"]'), null, { timeout: 25000, polling: 20 });
  let failed = 0;
  // Two failures in a row: the rest would only wait for nothing.
  const step = async (name, job) => { if (failed > 1) return console.log("skip " + name); const at = t0(); try { const r = await job(); failed = 0; console.log("ok   " + name + " · " + (t0() - at) + " ms" + (r ? " · " + r : "")); } catch (e) { failed++; console.log("FAIL " + name + " · " + e.message.split("\n").slice(0, 3).join(" | ")); await page.screenshot({ path: process.argv[2] + "/fail-" + name.replace(/\W+/g, "-") + ".png" }); } };
  await button("Cuộc trò chuyện mới").first().click();
  await shot("new-light");
  await step("simple question", async () => {
    await box.fill("Nên lưu ảnh sản phẩm ở đâu?");
    const at = t0();
    await box.press("Enter");
    await seen("Nên lưu ảnh sản phẩm ở đâu?");
    const mine = t0() - at;
    await seen("Kết luận:");
    const first = t0() - at;
    await shot("writing-light");
    await seen("Chưa kiểm tra giá");
    const all = t0() - at;
    await free();
    return `own ${mine}, first text ${first}, answer ${all}, free ${t0() - at}, calls ${ai.calls.length}, prompt ${ai.calls.at(-1).size}`;
  });
  await shot("answer-light");
  await step("follow-up goes to the same lead", async () => {
    const before = ai.calls.length;
    await box.fill("Còn video thì sao?");
    await box.press("Enter");
    await seen("Đã xem: Còn video");
    await free();
    return "calls " + (ai.calls.length - before) + ", who " + ai.calls.slice(before).map((c) => c.who);
  });
  await button("Cuộc trò chuyện mới").first().click();
  await step("work is split", async () => {
    const before = ai.calls.length;
    await box.fill("Rà soát phần đăng nhập giúp mình");
    await box.press("Enter");
    await page.getByLabel("Các AI đang làm việc").waitFor();
    await page.waitForTimeout(900);
    await shot("team-light");
    await theme("dark");
    await shot("team-dark");
    await size(390, 844);
    await shot("team-phone-dark");
    await theme("light");
    await size(1440, 900);
    await box.fill("Xem cả phần quên mật khẩu nhé");
    await box.press("Enter");
    await seen("Xem cả phần quên mật khẩu nhé");
    await seen("Phần đăng nhập có một lỗi cần sửa");
    await free();
    return "calls " + (ai.calls.length - before) + ": " + ai.calls.slice(before).map((c) => c.who + (c.helper ? "*" : "")).join(", ");
  });
  await shot("team-done-light");
  await button("Cuộc trò chuyện mới").first().click();
  await step("edit plan", async () => {
    await box.fill("Thêm mã giảm giá vào giỏ hàng, có kiểm thử");
    await box.press("Enter");
    await page.getByLabel("Cần bạn duyệt").waitFor({ timeout: 15000 });
  });
  await shot("approve-light");
  await theme("dark"); await shot("approve-dark"); await size(390, 844); await shot("approve-phone-dark"); await theme("light"); await size(1440, 900);
  await step("approve, write, test, review, save", async () => {
    const before = ai.calls.length;
    await button("Duyệt và làm").click();
    await page.getByLabel("Các AI đang làm việc").waitFor();
    await page.waitForTimeout(700);
    await shot("build-light");
    await seen("Đã lưu 2 tệp", 40000);
    await free();
    return "calls " + (ai.calls.length - before) + ": " + ai.calls.slice(before).map((c) => c.who + (c.edit ? "/edit" : c.review ? "/review" : "")).join(", ");
  });
  await shot("saved-light");
  await step("see changes", async () => {
    await button("Xem thay đổi").last().click();
    await page.getByRole("dialog").waitFor();
    await shot("changes-light");
    await theme("dark"); await shot("changes-dark"); await theme("light");
    await page.keyboard.press("Escape");
  });
  await step("undo", async () => {
    await button("Hoàn tác").last().click();
    await page.getByRole("dialog").getByRole("button", { name: /Hoàn tác/ }).click();
    await seen("Đã hoàn tác 2 tệp");
  });
  await step("keep a note", async () => {
    await button("Mở Ghi nhớ").click();
    await shot("memory-light");
  });
  await step("search", async () => {
    await label("Tìm cuộc trò chuyện").fill("mã giảm giá");
    await page.waitForTimeout(900);
    await shot("search-light");
    await label("Tìm cuộc trò chuyện").fill("");
  });
  const minute = requests.filter((r) => r.at > Date.now() - 60000);
  console.log("requests in the last minute", minute.length, JSON.stringify(Object.entries(Object.groupBy(minute, (r) => r.op + " " + r.status)).map(([k, v]) => k + " ×" + v.length)));
};
