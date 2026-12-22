import { world } from "./world.mjs";
import { run } from "./view.mjs";
// A PC that has no folder yet.
await run(world, async (w, v) => {
  const pc = await w.machine("PC-01", true, { "hybrid/chooseFolder": () => new Promise((ok) => setTimeout(() => ok({ folder: "D:\\Finora" }), 1500)) });
  await pc.hub.dispatch({ op: "project", project: "Website bán hàng" });
  await pc.hub.sync();
  const { url } = await pc.open();
  const p = await v.page(url + "/sync");
  await p.getByRole("button", { name: "Đồng bộ", exact: true }).waitFor();
  console.log(await p.evaluate(() => location.hash));
  await v.all(p, "home-first", { tall: 900 });
  const box = p.getByLabel("Thư mục đồng bộ");
  await box.fill("D:\\không\\có\\đâu");
  await p.getByRole("button", { name: "Đồng bộ", exact: true }).click();
  await p.locator(".fieldError").waitFor();
  await v.shot(p, "home-first-error");
  await p.getByRole("button", { name: "Chọn thư mục" }).click();
  await p.getByRole("button", { name: "Mở lại hộp chọn" }).waitFor();
  await v.shot(p, "home-first-picking");
  await p.getByRole("button", { name: "Chọn thư mục" }).waitFor();
  console.log("picked", await box.inputValue());
  await box.fill('"' + pc.root + '"');
  await p.getByRole("button", { name: "Đồng bộ", exact: true }).click();
  await p.getByRole("button", { name: "Đồng bộ ngay" }).waitFor();
  await v.shot(p, "home-first-done");
  console.log(await p.locator(".syncState").innerText());
});
