import { renameSync } from "node:fs";
import { sample } from "./world.mjs";
import { run } from "./view.mjs";
// The sync folder got another name in Windows, a project folder too, and files
// lie next to the projects.
await run(sample, async (w, v) => {
  const { pc } = w,
    moved = pc.root + "-moi";
  pc.put("bao-gia.txt", "Lạc\n");
  pc.put("ke-hoach.txt", "Lạc\n");
  await pc.go(1);
  const { url } = await pc.open();
  const p = await v.page(url);
  await p.getByText("2 tệp chưa thuộc dự án nào").waitFor();
  await v.shot(p, "home-loose");
  renameSync(pc.root, moved);
  await pc.go(1);
  await p.getByText("Không thấy thư mục đồng bộ").waitFor();
  await v.all(p, "home-lost", { large: [1440], tall: 900 });
  const work = p.getByRole("switch", { name: "Nhận việc từ web" });
  console.log("work waits for the folder, no switch:", !(await work.count()), await p.getByText("Chọn lại thư mục đồng bộ trước.").count());
  await p.getByRole("button", { name: "Chọn lại thư mục" }).click();
  await p.getByRole("textbox", { name: "Thư mục đồng bộ" }).waitFor();
  console.log("asked on the first page:", await p.evaluate(() => location.hash));
  await v.all(p, "home-again", { large: [1440], tall: 900 });
  await p.getByRole("button", { name: "Hủy" }).click();
  await p.getByRole("button", { name: "Chọn lại thư mục" }).click();
  await p.getByRole("textbox", { name: "Thư mục đồng bộ" }).fill(moved);
  await p.getByRole("button", { name: "Đồng bộ", exact: true }).click();
  await p.getByText("Đang đồng bộ thư mục này.").waitFor();
  await pc.go(3);
  await p.getByText("Mọi thứ đã khớp").waitFor();
  const { projects } = pc.hub.connector.root.describe();
  console.log("goes on:", projects.map((x) => x.name + " " + x.mirror?.count + "/" + x.mirror?.conflicts.length).join(", "));
  console.log("work can be switched on again:", !(await work.isDisabled()));
  // Now one project.
  renameSync(moved + "/Website bán hàng", moved + "/Trang bán hàng");
  await pc.go(2);
  await p.getByText("Không thấy thư mục của dự án này").waitFor();
  await v.all(p, "home-renamed", { large: [1440], tall: 900 });
  renameSync(moved + "/Trang bán hàng", moved + "/Website bán hàng");
  await pc.go(2);
  // The new name had become a project of its own in between.
  await p.locator("li.line", { hasText: "Trang bán hàng" }).getByRole("button", { name: "Bỏ khỏi máy này" }).click();
  await p.getByText("Mọi thứ đã khớp").waitFor();
  console.log("the old name heals it:", pc.hub.connector.root.describe().projects.map((x) => x.name).join(", "));
});
