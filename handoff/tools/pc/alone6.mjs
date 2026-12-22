import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chatgpt } from "../settings/make-exports.mjs";
import { alone } from "./alone.mjs";
import { run } from "./view.mjs";
// A project of the older personal Hub: its folder, the files that cannot be sent,
// and the name of the account its imported conversations carry.
await run(alone, async (w, v) => {
  const { pc } = w,
    project = "Website bán hàng",
    folder = join(w.dir, "ma-nguon");
  const put = (path, text) => {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  };
  put("README.md", "# Website bán hàng\n");
  put("src/gia.mjs", "export const gia = 1;\n");
  put("anh/logo.png", "x");
  put(".env", "MAT_KHAU=1\n");
  put("cau-hinh/thanh-toan.json", '{"api_key": "9f8e7d6c5b4a39281706"}\n');
  put("du-lieu/don-hang-2025.txt", "x".repeat(450000));
  await pc.hub.dispatch({ op: "project", project });
  await pc.hub.sync();
  // An older Hub sends no list, and a very large folder more than fits.
  let change = (x) => x,
    busy = false;
  const real = pc.hub.dispatch;
  pc.hub.dispatch = async (a, ...x) => {
    if (busy && a.op === "bind") throw Error("Đợi các lượt đang chạy kết thúc.");
    const r = await real(a, ...x);
    return a.action === "compare" ? change(r) : r;
  };
  const p = await v.page(w.url);
  await w.intercept(p);
  await p.getByRole("button", { name: "Cài đặt" }).first().waitFor();
  const bound = (name) => Object.values(pc.hub.bindings).find((x) => x.project === name);
  const line = p.locator("li", { hasText: "Tên tài khoản khi nhập tệp:" }),
    box = p.getByRole("textbox", { name: "Tên tài khoản" });
  // A project without a folder can have a name too.
  await p.evaluate(() => (location.hash = "#settings/sources"));
  await line.getByRole("button", { name: "Đổi tên" }).click();
  await box.fill("Gói gia đình");
  await p.getByRole("button", { name: "Lưu tên" }).click();
  await p.getByText("Tên tài khoản khi nhập tệp: Gói gia đình").waitFor();
  console.log("without a folder:", bound("Cá nhân").alias, "| folder", JSON.stringify(bound("Cá nhân").folder), "| capture", bound("Cá nhân").capture);
  await p.keyboard.press("Escape");
  await p.getByRole("button", { name: /Cá nhân/ }).first().click();
  await p.locator(".popover").getByText(project).first().click();
  await p.evaluate(() => (location.hash = "#settings/sync"));
  await p.getByLabel("Thư mục trên máy này").fill(folder);
  await p.getByRole("button", { name: "Dùng thư mục này" }).click();
  const look = async (name) => {
    await p.getByRole("button", { name: "Chọn tệp để đồng bộ" }).click();
    const files = p.getByRole("dialog", { name: "Chọn tệp để đồng bộ" });
    await files.waitFor();
    const fold = files.getByRole("button", { name: /không gửi được/ });
    console.log(name + ":", (await files.locator("p").first().innerText()).trim());
    if (await fold.count()) {
      console.log("  title:", await fold.innerText());
      await fold.click();
      console.log("  " + (await files.locator(".rules").innerText()).split("\n").filter(Boolean).slice(0, 9).join(" | "));
    }
    await v.all(p, "compare-" + name, { large: [1440], tall: 844 });
    await p.keyboard.press("Escape");
    await files.waitFor({ state: "detached" });
  };
  await look("now");
  change = (r) => ({ ...r, skippedList: undefined });
  await look("older");
  change = (r) => ({ ...r, skipped: 240, skippedList: Array.from({ length: 100 }, (_, i) => ({ path: "anh/san-pham/mua-dong-2026/ao-khoac-" + i + ".png", why: "Không phải tệp mã hoặc văn bản" })) });
  await look("many");

  // Another name for the account. The folder and the reading of conversations stay.
  await pc.hub.dispatch({ op: "bind", project, folder, capture: true, alias: "Chính" });
  await p.evaluate(() => (location.hash = "#settings/tools"));
  await p.getByText("Phần bổ sung").waitFor();
  await p.waitForTimeout(600);
  await v.all(p, "alone-tools-folder", { large: [1440] });
  await p.evaluate(() => (location.hash = "#settings/sources"));
  await line.getByRole("button", { name: "Đổi tên" }).click();
  await box.fill("Gói công ty");
  await v.all(p, "alone-alias", { large: [1440], tall: 844 });
  busy = true;
  await p.getByRole("button", { name: "Lưu tên" }).click();
  await p.getByText("Đợi các lượt đang chạy kết thúc.").waitFor();
  console.log("refused, still typed:", await box.inputValue());
  busy = false;
  await p.getByRole("button", { name: "Lưu tên" }).click();
  await box.waitFor({ state: "detached" });
  await p.getByText("Tên tài khoản khi nhập tệp: Gói công ty").waitFor();
  const kept = bound(project);
  console.log("kept:", kept.alias, "| folder", kept.folder.endsWith("ma-nguon"), "| capture", kept.capture);

  // Conversations that come in from now on carry it.
  await p.evaluate(() => (location.hash = "#settings/import"));
  await p.getByRole("dialog").locator('input[type="file"]').setInputFiles({ name: "conversations.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(chatgpt(2))) });
  await p.getByRole("button", { name: "Thêm vào " + project }).click();
  await p.getByText(/Đã thêm 2 cuộc trò chuyện/).waitFor();
  await p.keyboard.press("Escape");
  await p.getByText("Lịch họp tuần này").first().click();
  await p.locator(".answer").first().waitFor();
  console.log("imported answer says:", (await p.locator(".answer .by").first().innerText()).replaceAll("\n", " | "));
  await v.shot(p, "alone-imported");
});
