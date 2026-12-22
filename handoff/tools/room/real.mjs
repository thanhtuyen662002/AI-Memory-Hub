// The room against the real server with invented AIs: a draft that goes on below
// newer work, helpers by their names, removed notes, search in every project, and
// a message taken back.
// HUB_OUT=.local/peek node handoff/tools/hub.mjs .local/pictures handoff/tools/room/real.mjs
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { block } from "../brain.mjs";
let agree = false, rest = Promise.resolve();
export const options = {
  pace: 0.1,
  reply: async ({ call }) => {
    if (call.edit || call.helper) await rest;
    if (/tạo mã đơn hàng/.test(call.last) && call.lead)
      return { text: "Mình thêm một hàm nhỏ." + block({ title: "Mã đơn hàng", edit: { summary: "Thêm hàm tạo mã đơn hàng",
        work: [{ member: "a1", paths: ["src/order.mjs"], task: "Hàm orderCode(n) trả về DH và năm chữ số" }], reviews: [{ member: "a3", task: "Xem cách thêm số 0" }] } }) };
    if (call.edit && call.prompt.includes("Chỉ sửa: src/order.mjs"))
      return { text: JSON.stringify({ note: "Đã viết src/order.mjs", edits: [{ path: "src/order.mjs", before: "", after: 'export const orderCode = (n) => "DH" + String(n).padStart(5, "0");\n' }] }) };
    if (call.review && !agree && call.prompt.includes("src/coupon.mjs"))
      return { text: JSON.stringify({ ok: false, note: "Chưa chặn mã hết hạn.", issues: [{ path: "src/coupon.mjs", line: 1, problem: "Mã hết hạn vẫn được giảm giá", fix: "So với thời điểm mua", blocking: true }] }) };
  },
};
export default async ({ page, shot, theme, size, button, label, choose }) => {
  const text = label("Tin nhắn"), turn = (n) => page.locator(".feed .turn").nth(n);
  const ok = (what) => console.log("ok  ", what);
  const say = async (words) => {
    await page.locator(".send").waitFor();
    await text.fill(words);
    await page.keyboard.press("Enter");
  };
  const attach = async (name, words) => {
    await page.locator('.composer input[type="file"]').setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(words) });
    await page.locator(".chip", { hasText: name }).waitFor();
  };
  const both = async (name) => {
    await shot(name);
    await theme("dark");
    await size(390, 844);
    await shot(name + "-390-dark");
    await theme("light");
    await size(1440, 900);
    await page.waitForTimeout(200);
  };

  // 1. The reviewer never agrees, so a draft remains. Then something else is saved.
  await say("Thêm mã giảm giá vào giỏ hàng, có kiểm thử");
  await button("Duyệt và làm").click({ timeout: 20000 });
  await turn(0).getByRole("button", { name: "Làm tiếp" }).waitFor({ timeout: 40000 });
  agree = true;
  await say("Thêm hàm tạo mã đơn hàng, sửa luôn giúp mình");
  await button("Duyệt và làm").click({ timeout: 20000 });
  await turn(1).getByText("Đã lưu 1 tệp").waitFor({ timeout: 40000 });
  await both("real-draft-1-before");
  const other = await turn(1).locator(".outcome").innerText();

  let go;
  agree = false;
  rest = new Promise((done) => (go = done));
  await turn(0).getByRole("button", { name: "Làm tiếp" }).click();
  await page.locator(".live").waitFor();
  await page.waitForTimeout(400);
  const where = () => page.evaluate(() => {
    const live = document.querySelector(".live"), box = document.querySelector(".feed").getBoundingClientRect(), r = live?.getBoundingClientRect();
    return live && { turn: [...document.querySelectorAll(".feed .turn")].indexOf(live.closest(".turn")), seen: r.top >= box.top && r.bottom <= box.bottom };
  });
  assert.deepEqual(await where(), { turn: 0, seen: true });
  assert.equal(await turn(1).locator(".outcome").innerText(), other);
  await both("real-draft-2-works");
  assert.deepEqual(await where(), { turn: 0, seen: true });
  // Words and a file for them are kept in that turn too.
  await attach("han.csv", "GIAM10,2026-12-31");
  await say("Hạn của từng mã nằm trong tệp này");
  await turn(0).locator(".mid", { hasText: "Hạn của từng mã" }).waitFor();
  await turn(0).getByRole("button", { name: "han.csv" }).waitFor();
  await page.waitForTimeout(200);
  assert.deepEqual(await where(), { turn: 0, seen: true });
  agree = true;
  go();
  await turn(0).getByText("Đã lưu 2 tệp").waitFor({ timeout: 40000 });
  assert.equal(await turn(1).locator(".outcome").innerText(), other);
  assert.equal(await page.locator(".feed .turn").count(), 2);
  await page.waitForTimeout(300);
  await both("real-draft-3-done");
  await turn(0).getByRole("button", { name: "Hoàn tác" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Hoàn tác" }).click();
  await turn(0).getByText("Đã hoàn tác 2 tệp").waitFor();
  assert.equal(await turn(1).locator(".outcome").innerText(), other);
  ok("the draft goes on, is saved and is put back in its own turn");

  // 2. Who is waited for has the name of the task, as in the lines below.
  rest = new Promise((done) => (go = done));
  await button("Cuộc trò chuyện mới").first().click();
  await say("Rà soát phần đăng nhập giúp mình");
  await page.locator(".mate").nth(2).waitFor();
  const names = await page.locator(".mate b").allInnerTexts();
  await page.locator(".mate", { hasText: "Chờ " + names[1] + ", " + names[2] }).waitFor();
  await both("real-helpers");
  const talk = page.locator(".workRow", { hasText: "→" });
  assert.match((await talk.innerText()).replace(/\s+/g, " "), new RegExp("→ " + names[1] + ", " + names[2] + ": Mình chia hai phần"));
  await talk.locator(".foldHead").click();
  assert.deepEqual(await talk.locator(".handed b").evaluateAll((l) => l.map((b) => b.textContent.split(" · ")[0])), names.slice(1).map((n) => "Giao cho " + n));
  go();
  await page.locator(".live").waitFor({ state: "detached", timeout: 20000 });
  ok("helpers are called " + names.slice(1).join(" and ") + " everywhere");

  // 3. A note that was used everywhere is taken out and used again.
  const panel = page.getByRole("complementary", { name: "Ghi nhớ" }), notes = panel.locator('ul[aria-label="Ghi nhớ"] .note'), fold = panel.getByRole("button", { name: /^Đã bỏ/ });
  const price = notes.filter({ hasText: "Giá luôn lưu bằng số nguyên" });
  await button("Mở Ghi nhớ").click();
  const badges = await price.locator(".noteFoot").innerText();
  assert.match(badges, /Luôn áp dụng[\s\S]*Mọi dự án/);
  assert.equal(await fold.count(), 0);
  await price.getByRole("button", { name: "Tùy chọn ghi nhớ" }).click();
  await page.getByRole("menuitem", { name: "Bỏ ghi nhớ" }).click();
  await fold.waitFor();
  await page.reload();
  await fold.click();
  assert.equal(await price.count(), 0);
  await shot("real-notes");
  await panel.getByRole("button", { name: "Dùng lại" }).click();
  await fold.waitFor({ state: "detached" });
  assert.equal(await price.locator(".noteFoot").innerText(), badges);
  await button("Đóng Ghi nhớ").first().click();
  ok("a removed note is still there after a reload and comes back as it was");

  // 4. Something said in another project.
  await choose(page, "Dự án", "Thử nhóm");
  await say("Ảnh đại diện của nhóm nên đặt tên thế nào?");
  await page.locator(".answer").first().waitFor({ timeout: 20000 });
  await page.locator(".live").waitFor({ state: "detached", timeout: 20000 });
  await choose(page, "Dự án", "Website bán hàng");
  await page.getByText("Thêm mã giảm giá vào giỏ hàng").first().waitFor();
  const rail = page.getByRole("navigation", { name: "Các cuộc trò chuyện" });
  await page.getByRole("searchbox", { name: "Tìm cuộc trò chuyện" }).fill("ảnh đại diện của nhóm");
  await rail.getByRole("button", { name: "Tìm trong mọi dự án" }).click();
  const hit = rail.locator(".hit", { hasText: "Thử nhóm · " });
  await hit.first().waitFor();
  await both("real-search");
  await hit.first().click();
  await page.locator(".found").waitFor();
  assert.match(await page.locator(".found").innerText(), /đại diện/);
  assert.equal(await button("Dự án: Thử nhóm").count(), 1);
  await page.getByRole("searchbox", { name: "Tìm cuộc trò chuyện" }).fill("");
  ok("a hit in another project opens there, at its message");

  // 5. The other machine is on, but it does not ask for messages for a while.
  await choose(page, "Dự án", "Website bán hàng");
  const bridge = await import(pathToFileURL(join(process.cwd(), "server/bridge.mjs")).href);
  const Kind = Object.values(bridge).find((x) => x?.prototype?.peers), old = Kind.prototype.peers;
  Kind.prototype.peers = function (actor, a) {
    return a.op === "pulse" && a.name === "LAPTOP-02" ? { devices: [] } : old.call(this, actor, a);
  };
  assert.equal(await page.locator(".placeNote").count(), 0);
  await page.evaluate(() => (location.hash = "#settings/files"));
  const place = page.getByRole("combobox", { name: "Nơi AI làm việc" });
  await place.click();
  await page.getByRole("option", { name: /LAPTOP-02/ }).click();
  await place.filter({ hasText: "LAPTOP-02" }).waitFor();
  await page.evaluate(() => (location.hash = "#work"));
  await page.locator(".placeNote").waitFor();
  assert.equal(await page.locator(".placeNote").innerText(), "LAPTOP-02 chỉ trả lời câu hỏi, không sửa tệp.");
  await button("Cuộc trò chuyện mới").first().click();
  await attach("gia.csv", "Món,Giá\r\n");
  await say("Máy này còn bản cũ của bảng giá không?");
  await button("Rút lại").waitFor();
  assert.equal(await page.locator(".chip").count(), 0);
  await both("real-sending");
  const start = Date.now();
  await button("Rút lại").click();
  await page.locator(".bubble").waitFor({ state: "detached", timeout: 20000 });
  assert.equal(await text.inputValue(), "Máy này còn bản cũ của bảng giá không?");
  assert.equal(await page.locator(".chip", { hasText: "gia.csv" }).count(), 1);
  assert.equal(await page.locator(".notice").count(), 0);
  assert.equal(await rail.getByText("Máy này còn bản cũ").count(), 0);
  await both("real-taken-back");
  ok("a message on its way was taken back after " + (Date.now() - start) + " ms at most");
};
