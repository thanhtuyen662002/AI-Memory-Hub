import { sample, world } from "./world.mjs";
import { run } from "./view.mjs";
import { rmSync } from "node:fs";
await run(sample, async (w, v) => {
  const { pc, laptop } = w;
  const { url } = await pc.open();
  const p = await v.page(url);
  await p.getByText("Mọi thứ đã khớp").waitFor();
  await v.all(p, "home-ok", { tall: 900 });
  // Both sides edit one file, 30 files are deleted, a folder disappears.
  laptop.put("Website bán hàng/README.md", "# Website bán hàng\n\nBản của laptop\n");
  await laptop.go(1);
  pc.put("Website bán hàng/README.md", "# Website bán hàng\n\nBản của máy bàn\n");
  for (let i = 1; i < 31; i++) pc.drop("Công cụ kế toán/mau/phieu-" + String(i).padStart(2, "0") + ".txt");
  await pc.go(3);
  await p.getByText("Cần bạn quyết định").waitFor();
  await v.all(p, "home-need", { tall: 1100, large: [1440, 1024] });
  // The question opens where it is read.
  await p.getByRole("button", { name: "Xem và chọn" }).click();
  await p.getByRole("button", { name: "Dùng bản trên VPS" }).waitFor();
  console.log("asked on the first page:", await p.evaluate(() => location.hash), await p.getByRole("dialog").count());
  await p.keyboard.press("Escape");
  console.log("focus back on:", await p.evaluate(() => document.activeElement.textContent));
  // The network is gone.
  w.net.down = true;
  await p.getByText("Đang ngoại tuyến").waitFor({ timeout: 15000 });
  await v.shot(p, "home-off");
  w.net.down = false;
});
