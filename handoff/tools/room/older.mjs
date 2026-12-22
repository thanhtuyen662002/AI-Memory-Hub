// A draft goes on below newer messages: the work and its end show in the older
// turn and stay in view, the newest result stays as it was.
import assert from "node:assert/strict";
const shop = encodeURIComponent("Website bán hàng");
const one = async (open, tag, options) => {
  const { page, go, shot, button } = await open(options);
  await go("#work");
  const t4 = await page.evaluate(() => window.hub.ids.t4);
  await go("#work/" + t4 + "/" + shop);
  const add = (list, now) =>
    page.evaluate(([list, now]) => window.hub.set((s) => {
      const id = s.ids.t4;
      for (const e of list) s.rows[id].push({ id: "x" + s.rows[id].length, task: id, project: s.shop, source: "codex", alias: "Mây ☁️", text: "", at: Date.now(), ...e });
      if (now !== undefined) s.running[id] = now && { run: s.rows[id].find((e) => e.draft).id, kind: "build", source: "codex", partial: "", step: "", since: Date.now() - 9000, ...now };
    }), [list, now]);
  const answer = "Mỗi đơn có một mã sáu ký tự, in trên hóa đơn và gửi trong tin nhắn xác nhận.\n\n" + "- Khách tra bằng mã hoặc số điện thoại.\n- Mã hết hạn sau 90 ngày.\n- Đơn đã hủy vẫn tra được.\n\n".repeat(8);
  await add([
    { id: "ask2", type: "user", text: "Mã đơn hàng nên đặt thế nào?" },
    { id: "say2", type: "answer", run: "ask2", conclusion: true, text: answer },
    { type: "finish", run: "ask2", state: "done", saved: ["src/order-code.mjs"], save: "s2", text: "2 bài kiểm thử đạt." },
  ]);
  const see = () =>
    page.evaluate(() => {
      const box = document.querySelector(".feed").getBoundingClientRect(), turns = [...document.querySelectorAll(".feed .turn")];
      const inside = (el) => !!el && el.getBoundingClientRect().top >= box.top && el.getBoundingClientRect().bottom <= box.bottom + 1;
      const f = document.querySelector(".feed"), live = document.querySelector(".live");
      return {
        turns: turns.length, live: turns.indexOf(live?.closest(".turn")), liveSeen: inside(live), endSeen: inside(turns[0].lastElementChild), first: turns[0].innerText,
        last: turns.at(-1).innerText, gap: f.scrollHeight - f.scrollTop - f.clientHeight, toEnd: !!document.querySelector(".toEnd"),
      };
    });
  await page.getByText("Đã lưu 1 tệp").waitFor();
  assert.ok((await see()).gap < 4);
  await shot("older-1-before" + tag);

  await button("Làm tiếp").click();
  await page.waitForFunction(() => window.hub.calls.some((c) => c.op === "resume"));
  const crew = { used: 1, limit: 8, members: [
    { tag: "Mây", name: "Mây ☁️", agent: "codex", role: "writer", state: "working", step: "Đang sửa src/order.mjs", partial: "" },
    { tag: "Mochi", name: "Mochi", agent: "antigravity", role: "reviewer", state: "queued", step: "", partial: "" } ] };
  const now = { stage: "Đang sửa theo bản nháp", crew };
  await add([{ id: "go3", type: "start", run: "end" }], now);
  await page.locator(".live").waitFor();
  let v = await see();
  assert.deepEqual([v.turns, v.live, v.liveSeen], [2, 0, true]);
  assert.match(v.last, /Đã lưu 1 tệp[\s\S]*Hoàn tác/);
  await shot("older-2-works" + tag);

  // Words for them go into that turn, first on their way and then as a row.
  await page.evaluate((t) => { window.hub.hold = new Promise((ok) => (window.release = ok)); window.hub.set((s) => (s.running[t].canSay = true)); }, t4);
  await page.getByLabel("Tin nhắn", { exact: true }).fill("Nhớ số điện thoại có mã vùng");
  await button("Gửi").click();
  await page.getByText("Đang gửi", { exact: true }).first().waitFor();
  v = await see();
  assert.deepEqual([v.live, v.liveSeen], [0, true]);
  assert.match(v.first, /Nhớ số điện thoại có mã vùng/);
  await shot("older-2b-said" + tag);
  await page.evaluate(() => { window.release(); window.hub.hold = null; });
  await page.locator(".mid", { hasText: "Nhớ số điện thoại có mã vùng" }).waitFor();
  await page.waitForTimeout(150);
  v = await see();
  assert.deepEqual([v.turns, v.live, v.liveSeen], [2, 0, true]);
  assert.match(v.first, /Nhớ số điện thoại có mã vùng/);

  // It writes more than the window holds. Its newest line stays in view.
  const id = await page.evaluate((t) => window.hub.rows[t].find((e) => e.draft).id, t4);
  for (let i = 1; i < 16; i++) await add([{ type: i % 3 ? "answer" : "test", source: i % 3 ? "codex" : "test", ok: i > 9, run: id, text: "Lần sửa " + i + ": đọc lại hàm tìm đơn và bài kiểm thử." }], now);
  await page.waitForTimeout(150);
  v = await see();
  assert.deepEqual([v.live, v.liveSeen], [0, true]);
  assert.match(v.first, /Lần sửa 14/);
  assert.doesNotMatch(v.last, /Lần sửa/);
  await shot("older-3-long" + tag);
  // Opened again from another conversation, the work is on the screen at once.
  if (!options.viewport) {
    await button("Nên lưu ảnh sản phẩm ở đâu?").click();
    await page.getByText("Khuyến nghị:").first().waitFor();
    await page.locator(".thread", { hasText: "Thêm trang theo dõi đơn hàng" }).getByRole("button").first().click();
    await page.locator(".live").waitFor();
    await page.waitForTimeout(150);
    assert.deepEqual([(await see()).live, (await see()).liveSeen], [0, true]);
  }

  // Whoever goes on to the newest answer is not pulled back.
  await button("Xuống cuối").click();
  await page.waitForTimeout(150);
  await add([{ type: "answer", run: id, text: "Lần sửa 16" }], { ...now, stage: "Đang chạy kiểm thử" });
  await page.waitForTimeout(150);
  v = await see();
  assert.ok(v.gap < 4 && !v.liveSeen, "gap " + v.gap);
  // Back up at the work, it is followed again, and so is its end.
  await page.evaluate(() => document.querySelector(".live").scrollIntoView({ block: "center" }));
  await page.waitForTimeout(150);
  await add([{ type: "test", source: "test", ok: true, run: id, text: "# pass 12", report: { passed: 12, failed: 0 } }], now);
  await add([{ id: "end3", type: "finish", run: id, state: "done", saved: ["src/order.mjs", "tests/order.test.mjs"], save: "s3", text: "12 bài kiểm thử đạt, Mochi đồng ý.", took: 48000 }], null);
  await page.locator(".live").waitFor({ state: "detached" });
  v = await see();
  assert.ok(v.endSeen, "the result is out of view");
  assert.match(v.first, /Đã lưu 2 tệp[\s\S]*Hoàn tác/);
  assert.match(v.last, /Đã lưu 1 tệp[\s\S]*Hoàn tác/);
  await shot("older-4-done" + tag);
  // A new message counts again as the newest text.
  await page.getByLabel("Tin nhắn", { exact: true }).fill("Cảm ơn");
  await page.keyboard.press("Enter");
  await page.locator(".bubble", { hasText: "Cảm ơn" }).waitFor();
  await page.waitForTimeout(150);
  assert.ok((await see()).gap < 4);
  console.log("ok   older turn" + tag);
};
export default ({ open }) =>
  Promise.all([
    one(open, "", {}),
    one(open, "-dark", { colorScheme: "dark" }),
    one(open, "-phone", { viewport: { width: 390, height: 844 } }),
  ]);
