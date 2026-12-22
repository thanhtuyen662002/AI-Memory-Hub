import { rmSync } from "node:fs";
import { sample } from "./world.mjs";
import { run } from "./view.mjs";
// The sync section of the Windows program: all well, then everything that only
// the owner can decide.
export async function trouble({ pc, laptop }) {
  laptop.put("Website bán hàng/src/cart.mjs", "export function total(items) {\n  let sum = 0;\n  for (const item of items) sum += item.price * item.qty;\n  return Math.round(sum);\n}\n");
  laptop.put("Website bán hàng/README.md", "# Website bán hàng\n\nBản của laptop\n");
  await laptop.go(1);
  pc.put("Website bán hàng/src/cart.mjs", "export function total(items, coupon = 0) {\n  let sum = 0;\n  for (const item of items) sum += item.price * item.qty;\n  return sum * (1 - coupon);\n}\n");
  pc.put("Website bán hàng/README.md", "# Website bán hàng\n\nBản của máy bàn\n");
  for (let i = 1; i < 31; i++) pc.drop("Công cụ kế toán/mau/phieu-" + String(i).padStart(2, "0") + ".txt");
  await pc.go(3);
  rmSync(pc.file("Cá nhân"), { recursive: true });
  await pc.go(1);
}
if (process.argv[1].endsWith("sync1.mjs"))
  await run(sample, async (w, v) => {
    const { pc } = w;
    pc.put("Website bán hàng/.env", "KEY=1\n");
    pc.put("Website bán hàng/anh/logo.png", "\u0000PNG");
    pc.put("Website bán hàng/du-lieu/lon.csv", "a;b\n".repeat(130000));
    await pc.go(2);
    const { url } = await pc.open();
    const p = await v.page(url);
    await p.getByText("Mọi thứ đã khớp").waitFor();
    await p.evaluate(() => (location.hash = "#settings/sync"));
    await p.getByText("Dự án trên máy này").waitFor();
    await v.all(p, "sync-ok", { tall: 1300 });
    await p.getByRole("button", { name: /tệp không được đồng bộ/ }).click();
    await p.waitForTimeout(300);
    await p.getByRole("button", { name: /tệp không được đồng bộ/ }).scrollIntoViewIfNeeded();
    await v.shot(p, "sync-left");
    console.log("left out:", JSON.stringify(pc.state("Website bán hàng").mirror.skippedList));
    await trouble(w);
    await p.getByText("Cần bạn quyết định").first().waitFor();
    await v.all(p, "sync-need", { tall: 1500 });
    console.log((await p.getByRole("status").filter({ hasText: "Cần bạn" }).first().innerText()).replaceAll("\n", " | "));
    // Two texts side by side. The first page below the settings asks the same.
    const section = p.getByRole("region", { name: "Đồng bộ" });
    await section.getByRole("button", { name: "Xem và chọn" }).click();
    await p.getByRole("button", { name: "Dùng bản trên VPS" }).waitFor();
    await p.locator("pre.versionText").nth(1).waitFor();
    await v.all(p, "sync-choose", { tall: 1000 });
    await p.getByRole("checkbox", { name: /Làm giống vậy/ }).click();
    await p.getByRole("button", { name: "Dùng bản trên VPS" }).click();
    await p.getByText("Đã xử lý xong các tệp khác nhau.").waitFor();
    console.log("cart is the laptop's:", pc.get("Website bán hàng/src/cart.mjs").includes("Math.round"), "readme:", pc.get("Website bán hàng/README.md").includes("laptop"));
    // Thirty deleted files: bring them back.
    await section.getByRole("button", { name: "Lấy lại bản từ VPS" }).click();
    await p.getByText("Đã giữ lại các tệp như trước.").waitFor();
    console.log("back:", !!pc.get("Công cụ kế toán/mau/phieu-07.txt"), "held", pc.state("Công cụ kế toán").mirror.held);
    // The lost folder.
    await section.getByRole("button", { name: "Tạo lại và lấy tệp về" }).click();
    await p.getByText("Đang lấy lại tệp của Cá nhân.").waitFor();
    await pc.go(2);
    console.log("note is back:", !!pc.get("Cá nhân/ghi-chu.md"));
    await p.getByText("Mọi thứ đã khớp").first().waitFor();
    await v.shot(p, "sync-done");
  });
