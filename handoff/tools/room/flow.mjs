// Behaviour of the room, step by step, against the invented Hub.
import assert from "node:assert/strict";
const shop = encodeURIComponent("Website bán hàng");
const run = async (open, only) => {
  const b = await open();
  const { page, go, shot, button, label } = b;
  await go("#work");
  const ids = await page.evaluate(() => window.hub.ids);
  const at = (t) => "#work/" + ids[t] + "/" + shop;
  const calls = (op) => page.evaluate((op) => window.hub.calls.filter((c) => c.op === op), op);
  const box = label("Tin nhắn");
  let group = 1;
  const step = async (name, job) => { if (group !== only) return; try { await job(); console.log("ok  ", name); } catch (e) { console.log("FAIL", name, "·", e.message.split("\n").slice(0, 3).join(" ")); await shot("fail-" + name.replace(/\W+/g, "-")); } };

  await step("a mention picked with Enter keeps the typing order", async () => {
    await go(at("t2"));
    await button("Cuộc trò chuyện mới").first().click();
    await box.click();
    await page.keyboard.type("@Mo");
    await page.keyboard.press("Enter");
    await page.keyboard.type("xem giúp mình");
    assert.equal(await box.inputValue(), "@Mochi xem giúp mình");
    assert.equal(await page.getByRole("button", { name: /^Người nhận/ }).getAttribute("aria-label"), "Người nhận: Mochi");
  });
  await step("taking the name off in the list takes it out of the text", async () => {
    await page.getByRole("button", { name: /^Người nhận/ }).click();
    await page.getByRole("checkbox", { name: /Mây/ }).click();
    assert.match(await box.inputValue(), /^@Mochi @Mây\S* ?☁?️? xem giúp mình$/);
    await page.getByRole("checkbox", { name: /Tự động/ }).click();
    assert.equal(await box.inputValue(), "xem giúp mình");
    await page.keyboard.press("Escape");
    assert.equal(await page.getByRole("dialog").count(), 0);
  });
  await step("sending shows the text at once and starts one run", async () => {
    await page.evaluate(() => { let go; window.hub.hold = new Promise((ok) => (go = ok)); window.release = go; });
    await box.press("Enter");
    await page.getByText("Đang gửi").first().waitFor();
    assert.equal(await box.inputValue(), "");
    await page.evaluate(() => { window.release(); window.hub.hold = null; });
    await page.getByText("Đang gửi").first().waitFor({ state: "detached" });
    const [r] = await calls("run");
    assert.equal(r.text, "xem giúp mình"); assert.equal(r.new, true); assert.deepEqual(r.members, []);
    assert.match(r.task, /^[0-9a-f-]{36}$/); assert.match(r.id, /^[0-9a-f-]{36}$/);
    assert.equal((await calls("run")).length, 1);
    assert.match(await page.evaluate(() => location.hash), new RegExp("^#work/" + r.task));
  });
  await step("a failed message stays, can be sent again with the same id", async () => {
    await page.evaluate(() => (window.hub.fail = new TypeError("no net")));
    await box.fill("tin bị rớt mạng");
    await box.press("Enter");
    await page.getByText("Chưa gửi được.", { exact: false }).waitFor();
    await page.evaluate(() => (window.hub.fail = null));
    await button("Gửi lại").click();
    await page.getByText("Chưa gửi được.", { exact: false }).waitFor({ state: "detached" });
    const sent = (await calls("run")).filter((c) => c.text === "tin bị rớt mạng");
    assert.equal(sent.length, 2); assert.equal(sent[0].id, sent[1].id);
  });
  await step("Sửa lại puts the text back", async () => {
    await page.evaluate(() => (window.hub.fail = new Error("VPS đang bận. Thử lại sau ít phút.")));
    await box.fill("sửa câu này");
    await box.press("Enter");
    await page.getByText("VPS đang bận", { exact: false }).first().waitFor();
    await page.evaluate(() => (window.hub.fail = null));
    await button("Sửa lại").click();
    assert.equal(await box.inputValue(), "sửa câu này");
    await box.fill("");
  });
  await step("a paid account asks first", async () => {
    const before = (await calls("run")).length;
    await box.fill("@Quế xem giúp");
    await box.press("Enter");
    await page.getByText("Dùng tài khoản tính phí?").waitFor();
    await shot("paid");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(150);
    assert.equal((await calls("run")).length, before);
    assert.equal(await box.inputValue(), "@Quế xem giúp");
    await box.press("Enter");
    await button("Gửi và chấp nhận phí").click();
    await page.waitForFunction((n) => window.hub.calls.filter((c) => c.op === "run").length > n, before);
    assert.equal((await calls("run")).at(-1).paid, true);
  });
  group = 2;
  await step("while a room runs the text goes to a person", async () => {
    await go(at("t6"));
    await page.getByRole("button", { name: /^Nhắn Mochi/ }).click();
    assert.equal(await box.inputValue(), "@Mochi ");
    await box.press("End");
    await page.keyboard.type("đọc cả phần đổi mật khẩu nhé");
    await page.getByText("Gửi riêng Mochi").waitFor();
    await box.press("Enter");
    await page.waitForFunction(() => window.hub.calls.some((c) => c.op === "say"));
    const [s] = await calls("say");
    assert.equal(s.to, "Mochi"); assert.equal(s.text, "đọc cả phần đổi mật khẩu nhé");
  });
  await step("typing goes on while the answer grows, the view follows", async () => {
    await box.fill("đang gõ");
    for (let i = 0; i < 12; i++) await page.evaluate((t) => window.hub.set((s) => (s.running[t].live.text += " thêm một dòng nữa cho dài.\n\nĐoạn mới.")), ids.t6);
    await page.waitForTimeout(200);
    assert.equal(await box.inputValue(), "đang gõ");
    const gap = await page.evaluate(() => { const f = document.querySelector(".feed"); return f.scrollHeight - f.scrollTop - f.clientHeight; });
    assert.ok(gap < 4, "gap " + gap);
    await page.mouse.move(700, 400); await page.mouse.wheel(0, -500);
    await page.waitForTimeout(150);
    await page.evaluate((t) => window.hub.set((s) => (s.running[t].live.text += "\n\nCuối.")), ids.t6);
    await page.waitForTimeout(150);
    const after = await page.evaluate(() => { const f = document.querySelector(".feed"); return f.scrollHeight - f.scrollTop - f.clientHeight; });
    assert.ok(after > 200, "left " + after);
    await button("Xuống cuối").click();
    await box.fill("");
  });
  await step("approval: grant sends one confirmed yes", async () => {
    await go(at("t5"));
    await button("Duyệt và làm").click();
    await page.waitForFunction(() => window.hub.calls.some((c) => c.op === "grant"));
    const [g] = await calls("grant");
    assert.equal(g.id, "p1"); assert.equal(g.confirmed, true); assert.equal(g.task, ids.t5);
  });
  await step("bookmark keeps an answer and can be undone", async () => {
    await go(at("t2"));
    await button("Ghi nhớ").last().click();
    await page.locator(".toast", { hasText: "Đã ghi nhớ" }).waitFor();
    const [n] = await calls("note");
    assert.ok(n.ref && n.text.startsWith("Được."));
    await button("Hoàn tác").last().click();
    await page.waitForFunction(() => window.hub.calls.some((c) => c.op === "note" && c.remove));
  });
  await step("undo of saved files asks once", async () => {
    await go(at("t1"));
    await button("Hoàn tác").click();
    await page.getByText("Hoàn tác 2 tệp?").waitFor();
    await shot("undo");
    await page.getByRole("dialog").getByRole("button", { name: "Hoàn tác" }).click();
    await page.waitForFunction(() => window.hub.calls.some((c) => c.op === "undo"));
  });
  group = 3;
  await go(at("t1"));
  await step("rename in place", async () => {
    await page.getByRole("button", { name: "Tùy chọn cuộc trò chuyện" }).click();
    await page.getByRole("menuitem", { name: "Đổi tên" }).click();
    await label("Tên cuộc trò chuyện").fill("Mã giảm giá");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => window.hub.calls.some((c) => c.op === "rename"));
    assert.equal((await calls("rename"))[0].text, "Mã giảm giá");
  });
  await step("model popover", async () => {
    await page.getByRole("button", { name: /^Model:/ }).click();
    await shot("models");
    await page.keyboard.press("Escape");
  });
  await step("a new project is made and opened", async () => {
    await label("Dự án: Website bán hàng").click();
    await page.getByText("Dự án mới").click();
    await label("Tên dự án mới").fill("Sổ tay nấu ăn");
    await shot("new-project");
    await button("Tạo").click();
    await label("Dự án: Sổ tay nấu ăn").waitFor();
  });
  await step("drafts stay with their conversation", async () => {
    await go(at("t1"));
    await box.fill("nháp của một");
    await page.getByText("Nên lưu ảnh sản phẩm ở đâu?").first().click();
    assert.equal(await box.inputValue(), "");
    await page.getByText("Thêm mã giảm giá vào giỏ hàng").first().click();
    assert.equal(await box.inputValue(), "nháp của một");
  });
  await step("text file attaches, a big one is refused", async () => {
    await page.locator('input[type="file"]').setInputFiles({ name: "ghi-chu.md", mimeType: "text/markdown", buffer: Buffer.from("# Ghi chú\nNội dung") });
    await page.getByText("ghi-chu.md").waitFor();
    await shot("attached");
    await button("Bỏ tệp đính kèm").click();
    await page.locator('input[type="file"]').setInputFiles({ name: "to.txt", mimeType: "text/plain", buffer: Buffer.alloc(70000, 65) });
    await page.getByText("tối đa 60 KB", { exact: false }).waitFor();
  });
};
export default ({ open }) => Promise.all([1, 2, 3].map((n) => run(open, n)));
