// Files of a conversation, removed notes, search in every project, and a message
// on its way to another machine. In both themes and down to 320 px.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const shop = encodeURIComponent("Website bán hàng");
const looks = [["", 1440, 900, "light"], ["-dark", 1440, 900, "dark"], ["-390-dark", 390, 844, "dark"], ["-320", 320, 640, "light"]];
const every = (b) => async (name, ready) => {
  for (const [tag, w, h, theme] of looks) {
    await b.size(w, h);
    await b.theme(theme);
    await b.page.waitForTimeout(120);
    await ready?.(w);
    const wide = await b.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(wide <= 1, name + tag + " is " + wide + " px too wide");
    await b.shot(name + tag);
  }
  await b.size(1440, 900);
  await b.theme("light");
};
const start = async (open) => {
  const b = await open();
  await b.go("#work");
  return { ...b, ids: await b.page.evaluate(() => window.hub.ids), all: every(b) };
};
const saved = async (page) => {
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("dialog").getByRole("button", { name: "Tải xuống" }).click()]);
  return [file.suggestedFilename(), readFileSync(await file.path())];
};

async function files(open) {
  const { page, go, button, ids, all } = await start(open);
  await go("#work/" + ids.t2 + "/" + shop);
  const box = page.getByRole("dialog");
  await page.evaluate(() => { window.hub.hold = new Promise((ok) => (window.release = ok)); });
  await button("bang-gia.csv").click();
  await box.getByRole("button", { name: "Tải xuống" }).waitFor();
  assert.equal(await box.getByRole("button", { name: "Tải xuống" }).isDisabled(), true);
  await all("file-wait");
  await page.evaluate(() => { window.release(); window.hub.hold = null; });
  await box.locator(".fileText").waitFor();
  assert.match(await box.locator(".fileText").innerText(), /Kho A,12000,58000/);
  await all("file-text");
  const [name, bytes] = await saved(page);
  assert.equal(name, "bang-gia.csv");
  assert.equal(bytes.toString("utf8"), "\uFEFFNhà cung cấp,20 GB,100 GB\r\nKho A,12000,58000\r\nKho B,15000,61000\r\n");
  await page.keyboard.press("Escape");

  await button("so-do.png").click();
  await box.getByText("Tệp này không xem trước được").waitFor();
  assert.equal(await box.locator(".fileText").count(), 0);
  await all("file-picture");
  assert.deepEqual([...(await saved(page))[1]], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  await page.keyboard.press("Escape");

  await button("tep-cu.txt").click();
  await box.getByText("Không tìm thấy tệp.").waitFor();
  assert.equal(await box.getByRole("button", { name: "Tải xuống" }).isDisabled(), true);
  await all("file-gone");
  await page.keyboard.press("Escape");
  await box.waitFor({ state: "detached" });
  console.log("ok   files");
}

async function notes(open) {
  const { page, go, button, ids, all } = await start(open);
  await go("#work/" + ids.t2 + "/" + shop);
  const panel = page.getByRole("complementary", { name: "Ghi nhớ" }), fold = panel.getByRole("button", { name: /^Đã bỏ/ });
  const list = panel.locator(".noteFold", { hasText: "Đã bỏ" }).locator(".note");
  await button("Mở Ghi nhớ").click();
  assert.equal(await fold.innerText(), "Đã bỏ · 2");
  assert.equal(await fold.getAttribute("aria-expanded"), "false");
  await panel.getByRole("button", { name: "Tùy chọn ghi nhớ" }).first().click();
  await page.getByRole("menuitem", { name: "Bỏ ghi nhớ" }).click();
  await panel.getByText("Đã bỏ · 3").waitFor();
  await fold.click();
  assert.match(await list.first().innerText(), /Giá luôn lưu bằng số nguyên[\s\S]*Dùng lại/);
  await list.last().scrollIntoViewIfNeeded();
  await all("notes-dropped", async (w) => {
    if (w < 700 && !(await panel.isVisible())) await button("Mở Ghi nhớ").click();
    if (!(await list.first().isVisible())) await fold.click();
    await list.last().scrollIntoViewIfNeeded();
  });
  if (!(await list.first().isVisible())) await fold.click();
  await list.filter({ hasText: "Báo giá luôn gồm thuế" }).getByRole("button", { name: "Dùng lại" }).click();
  await panel.getByText("Đã bỏ · 2").waitFor();
  assert.equal(await panel.locator('ul[aria-label="Ghi nhớ"]').getByText("Báo giá luôn gồm thuế.").count(), 1);
  // Enough notes for the search box: it looks through both lists.
  await page.evaluate(() => window.hub.set((s) => { for (let i = 0; i < 8; i++) s.view.notes.push({ id: "m" + i, text: "Quy ước số " + i, project: s.shop, at: Date.now() - i, by: "Bạn" }); }));
  await page.getByRole("searchbox", { name: "Tìm trong ghi nhớ" }).fill("tên biến");
  await panel.getByText("Đã bỏ · 1").waitFor();
  assert.match(await list.innerText(), /Tên biến viết bằng tiếng Việt không dấu/);
  await page.getByRole("searchbox", { name: "Tìm trong ghi nhớ" }).fill("quy ước");
  await fold.waitFor({ state: "detached" });
  await page.getByRole("searchbox", { name: "Tìm trong ghi nhớ" }).fill("");
  await page.evaluate(() => window.hub.set((s) => (s.view.dropped = [])));
  await fold.waitFor({ state: "detached" });
  console.log("ok   removed notes");
}

async function search(open) {
  const { page, go, button, ids, all } = await start(open);
  await go("#work/" + ids.t1 + "/" + shop);
  const box = page.getByRole("searchbox", { name: "Tìm cuộc trò chuyện" }), rail = page.getByRole("navigation", { name: "Các cuộc trò chuyện" });
  const wide = rail.getByRole("button", { name: "Tìm trong mọi dự án" }), back = rail.getByRole("button", { name: "Chỉ tìm trong dự án này" });
  const rows = async (w) => { if (w < 1000 && !(await rail.isVisible())) await button("Mở thanh bên").click(); };
  await box.fill("lưu trữ");
  await wide.waitFor();
  assert.equal(await rail.locator(".hit").count(), 1);
  await all("search-here", rows);
  await rows(1440);
  await wide.click();
  await back.waitFor();
  await rail.locator(".hit", { hasText: "Thử nhóm" }).waitFor();
  assert.deepEqual(await rail.locator(".hit small").evaluateAll((l) => l.map((e) => e.textContent.split(" · ")[0])), ["Website bán hàng", "Thử nhóm"]);
  assert.equal(await back.evaluate((e) => e === document.activeElement), true);
  await all("search-all", rows);
  await rail.locator(".hit", { hasText: "Thử nhóm" }).click();
  await page.waitForFunction((id) => location.hash === "#work/" + id, ids.t7);
  await page.getByRole("heading", { level: 1, name: "Chọn nơi lưu ảnh đại diện" }).waitFor();
  assert.equal(await button("Dự án: Thử nhóm").count(), 1);
  await page.locator(".answer.found").waitFor();
  // The list stays, so the next hit is one click away.
  assert.equal(await rail.locator(".hit").count(), 2);
  await all("search-opened");
  await rail.locator(".hit", { hasText: "Website bán hàng" }).click();
  await page.getByRole("heading", { level: 1, name: "Nên lưu ảnh sản phẩm ở đâu?" }).waitFor();
  await back.click();
  await page.waitForFunction(() => document.querySelectorAll(".hit").length === 1);
  await wide.waitFor();

  await box.fill("zzz");
  await rail.getByText("Không tìm thấy “zzz” trong Website bán hàng.").waitFor();
  await wide.click();
  await rail.getByText("Không tìm thấy “zzz” trong dự án nào.").waitFor();
  await all("search-none", rows);
  await rows(1440);
  await box.fill("");
  await rail.getByRole("heading", { name: "Cần bạn" }).waitFor();
  assert.equal(await back.count(), 0);
  // An empty box starts over in the open project.
  await box.fill("lưu trữ");
  await wide.waitFor();
  await page.evaluate(() => (window.hub.fail = new Error("VPS đang bận. Thử lại sau ít phút.")));
  await box.fill("lưu trữ ảnh");
  await rail.getByText("VPS đang bận.", { exact: false }).waitFor();
  assert.equal(await rail.getByText("Không tìm thấy", { exact: false }).count(), 0);
  await page.evaluate(() => (window.hub.fail = null));
  console.log("ok   search");
}

async function machine(open) {
  const { page, go, button, label, ids, all } = await start(open);
  const note = page.locator(".boxNote"), text = label("Tin nhắn");
  await go("#work/" + ids.t2 + "/" + shop);
  assert.equal(await note.count(), 0);
  await page.evaluate(() => window.hub.set((s) => Object.assign(s.view, { target: "m2", targetName: "LAPTOP-02" })));
  await note.waitFor();
  assert.equal(await note.innerText(), "LAPTOP-02 chỉ trả lời câu hỏi, không sửa tệp.\nĐổi");
  await all("place-note", async () => {
    const title = await page.locator(".chatHead h1").evaluate((e) => e.clientWidth);
    assert.ok(title > 60, "the title has " + title + " px");
  });
  await button("Người nhận: Tự động").click();
  await all("place-people");
  await page.keyboard.press("Escape");

  const send = async (words) => {
    await page.evaluate(() => { window.hub.hold = new Promise((ok, no) => Object.assign(window, { release: ok, refuse: no })); });
    await text.fill(words);
    await text.press("Enter");
    await button("Rút lại").waitFor();
    assert.equal(await text.inputValue(), "");
  };
  // Taken back in time: no error, and what was typed meanwhile is still there.
  await page.locator('.composer input[type="file"]').setInputFiles({ name: "gia.csv", mimeType: "text/csv", buffer: Buffer.from("a,b\r\n") });
  await button("Người nhận: Tự động").click();
  await page.getByRole("checkbox", { name: /Antigravity/ }).click();
  await page.keyboard.press("Escape");
  await send("Đọc bảng này");
  await text.fill("Viết dở");
  await all("place-sending");
  await page.evaluate(() => (window.hub.take = async () => {
    window.refuse(new Error("Đã rút lại. Máy kia chưa bắt đầu."));
    await new Promise((ok) => setTimeout(ok, 500));
    return { withdrawn: true };
  }));
  await button("Rút lại").click();
  await page.getByText("Đang rút lại").waitFor();
  await page.waitForTimeout(200);
  assert.equal(await page.getByText("Chưa gửi được", { exact: false }).count(), 0);
  await page.getByText("Đang rút lại").waitFor({ state: "detached" });
  assert.equal(await page.locator(".bubble", { hasText: "Đọc bảng này" }).count(), 0);
  assert.equal(await page.locator(".notice").count(), 0);
  assert.equal(await text.inputValue(), "Đọc bảng này\n\nViết dở");
  assert.equal(await text.evaluate((e) => e === document.activeElement), true);
  assert.equal(await page.locator(".chip", { hasText: "gia.csv" }).count(), 1);
  assert.equal(await page.getByRole("button", { name: /^Người nhận/ }).getAttribute("aria-label"), "Người nhận: Antigravity");
  await all("place-back");

  // Too late: it simply goes on.
  await button("Bỏ tệp đính kèm").click();
  await send("Hỏi thêm một câu");
  await page.evaluate(() => (window.hub.take = async () => (window.release(), { ok: true })));
  await button("Rút lại").click();
  await button("Rút lại").waitFor({ state: "detached" });
  await page.locator(".bubble", { hasText: "Hỏi thêm một câu" }).waitFor();
  assert.equal(await page.locator(".notice").count(), 0);
  assert.equal(await text.inputValue(), "");
  // The VPS and this PC do edit files.
  for (const target of ["cloud", "local"]) {
    await page.evaluate((target) => window.hub.set((s) => Object.assign(s.view, { target, targetName: "" })), target);
    await note.waitFor({ state: "detached" });
  }
  console.log("ok   another machine");
}
export default async ({ open }) => {
  const parts = await Promise.allSettled([files, notes, search, machine].map((job) => job(open)));
  const bad = parts.filter((p) => p.reason);
  for (const { reason } of bad.slice(1)) console.log("FAILED", reason.stack.split("\n").slice(0, 9).join("\n"));
  if (bad.length) throw bad[0].reason;
};
