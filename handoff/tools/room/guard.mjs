import assert from "node:assert/strict";
export default async ({ open }) => {
  const b = await open();
  const { page, go, shot } = b;
  await go("#work");
  await go("#work/" + (await page.evaluate(() => window.hub.ids.t1)) + "/" + encodeURIComponent("Website bán hàng"));
  // A reply nobody planned for.
  await page.evaluate(() => window.hub.set((s) => (s.view.tasks = [{ id: 5, title: { a: 1 }, at: 1, state: "done" }])));
  await page.getByText("Phần này gặp lỗi").waitFor();
  await shot("guard");
  await page.getByRole("button", { name: "Tải lại trang" }).click();
  await page.getByLabel("Tin nhắn").waitFor();
  console.log("guard ok");
};
