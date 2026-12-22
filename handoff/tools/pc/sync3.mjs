import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { world } from "./world.mjs";
import { run } from "./view.mjs";
// A project that has its own folder outside the sync folder, and a list of
// files that an older Hub sent before every run.
await run(world, async (w, v) => {
  const pc = await w.machine("PC-01"),
    laptop = await w.machine("LAPTOP-MAI");
  const old = join(w.dir, "ma-nguon-cu");
  mkdirSync(join(old, "src"), { recursive: true });
  writeFileSync(join(old, "README.md"), "# Bản cũ\n");
  writeFileSync(join(old, "src/gia.mjs"), "export const gia = 1;\n");
  await pc.hub.dispatch({ op: "project", project: "Dự án cũ" });
  await pc.hub.sync();
  await pc.hub.dispatch({ op: "bind", project: "Dự án cũ", folder: old, capture: false, alias: "Chính" });
  await pc.act("configure", { folder: pc.hub.connector.binding("Dự án cũ"), allow: true }, "Dự án cũ");
  const seen = await pc.act("compare", {}, "Dự án cũ");
  console.log("compare", seen.rows.map((r) => r.path + ":" + r.status).join(" "));
  await pc.act("pushFiles", { paths: seen.rows.map((r) => r.path), ticket: seen.ticket, confirm: true, auto: true }, "Dự án cũ");
  console.log("auto list", (await pc.act("state", {}, "Dự án cũ")).local.auto);
  await pc.act("rootSet", { folder: pc.root });
  await pc.go(2);
  await laptop.act("rootSet", { folder: laptop.root });
  await laptop.go(2);
  console.log("laptop has", laptop.get("Dự án cũ/README.md"));
  const { url } = await pc.open();
  const p = await v.page(url);
  await p.getByText("Đồng bộ máy này").first().waitFor();
  await p.waitForTimeout(500);
  await v.shot(p, "home-outside");
  console.log((await p.locator("main").innerText()).replaceAll("\n", " | ").slice(0, 420));
  await p.evaluate(() => (location.hash = "#work"));
  await p.waitForTimeout(400);
  // The list belongs to one project, so that one has to be open.
  await p.getByRole("button", { name: /Cá nhân/ }).first().click();
  await p.locator(".popover").getByText("Dự án cũ").first().click();
  await p.waitForTimeout(500);
  await p.evaluate(() => (location.hash = "#settings/sync"));
  await p.getByText("Dự án trên máy này").waitFor();
  await p.getByText(/Tự gửi 2 tệp/).waitFor();
  await v.all(p, "sync-outside", { large: [1440], tall: 1100 });
  await p.getByRole("button", { name: "Tắt", exact: true }).click();
  await p.getByText("Đã tắt tự gửi.").waitFor();
  console.log("auto list after", (await pc.act("state", {}, "Dự án cũ")).local.auto);
  await p.getByRole("button", { name: "Đưa vào thư mục đồng bộ" }).click();
  await p.getByText("Đưa Dự án cũ vào thư mục đồng bộ?").waitFor();
  await v.all(p, "sync-bring", { large: [1440], tall: 844 });
  await p.getByRole("button", { name: "Đưa vào", exact: true }).click();
  await p.getByText("Đang đồng bộ Dự án cũ.").waitFor();
  await pc.go(3);
  await p.waitForTimeout(3500);
  await v.shot(p, "sync-brought");
  console.log("in the folder:", pc.get("Dự án cũ/README.md"), "old folder still there:", existsSync(join(old, "README.md")));
  console.log(JSON.stringify(pc.state("Dự án cũ")).replaceAll(JSON.stringify(w.dir).slice(1, -1), "…").slice(0, 300));
});
