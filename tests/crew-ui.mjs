// The owner works with several AIs in the room: asks, speaks to them while they
// work, approves edits, takes them back, keeps what matters and finds it again.
// The AIs are invented. The Hub, its engine and the tests of the project are real.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { SHOP, account, block, gate, paid, stories } from "./room-fixture.mjs";
import { choose, fits, themes } from "./ui.mjs";

const crew = () => [account("Mây ☁️"), account("Bơ 🥑"), account("Mochi", "antigravity")];
const seen = (c) => "Đã xem: " + c.last;
const place = "/" + encodeURIComponent(SHOP);
const task = (t) => t.p.evaluate(() => location.hash.split("/")[1]);
const quiet = (t) => t.p.locator(".live").waitFor({ state: "detached" });
const turn = (t, n) => t.p.locator(".feed .turn").nth(n);
const failure = (kind, text = kind) => Object.assign(Error(text), { kind });

// ---- One question, several names, a word in between, a stop.
// A bubble also appears while a private message is still being sent. The fake
// AIs answer only after the room has accepted it.
function arrives(p) {
  const reply = p.waitForResponse((r) => r.url().endsWith("/v1") && r.request().method() === "POST" &&
    r.request().postDataJSON()?.data?.op === "say");
  return async () => assert.ok((await reply).ok());
}
async function talk({ world, enter }) {
  const first = gate(), both = gate(), note = gate();
  const w = await world({
    profiles: crew(),
    answer: async (c, seat) => {
      if (c.last === "Nên đặt tên ảnh thế nào?") {
        seat.partial = "Đặt theo mã băm vì ";
        await first.promise;
        return { text: "Đặt theo mã băm vì không trùng." + block({ title: "Tên của ảnh" }) };
      }
      if (c.last.includes("Kể thật dài")) {
        seat.partial = "Đoạn đầu đã viết xong rồi. ";
        await c.stopped;
      }
      if (c.replies) return { text: "Chốt lại: chọn cách một." };
      if (c.last === "nhớ tính cả chi phí") return await note.promise, { text: "Đã tính chi phí." };
      if (c.last.includes("so sánh hai cách")) return await both.promise, { text: c.who + " chọn cách một." };
      return { text: seen(c) };
    },
  });
  const t = await enter(w), { p, box, button, feed, say } = t;
  const to = () => p.getByRole("button", { name: /^Người nhận/ }).getAttribute("aria-label");

  // The own words are there before anybody answers. The text shows while it is written.
  await box.fill("Nên đặt tên ảnh thế nào?");
  await button("Gửi").click();
  await p.locator(".bubble", { hasText: "Nên đặt tên ảnh thế nào?" }).waitFor();
  assert.equal(await box.inputValue(), "");
  await feed("Đặt theo mã băm vì").waitFor();
  await p.getByText("đang viết", { exact: true }).waitFor();
  assert.equal(await p.title(), "Đang làm · Nên đặt tên ảnh thế nào?");
  await t.shot("writing");
  first.resolve();
  await feed("Đặt theo mã băm vì không trùng.").waitFor();
  await quiet(t);
  assert.equal(await feed(/Đặt theo mã băm/).count(), 1);
  assert.equal(w.calls.length, 1, "one question, one call");
  await p.getByRole("heading", { level: 1, name: "Tên của ảnh" }).waitFor();
  assert.equal(await p.getByText("```").count(), 0);

  // Whoever led last goes on, without being named again.
  await say("@Bơ xem lại giúp");
  await feed("Đã xem: xem lại giúp").or(feed(/^Đã xem: @Bơ/)).waitFor();
  await quiet(t);
  assert.equal(await p.locator(".bubble mark").innerText(), "@Bơ 🥑");
  assert.equal(await to(), "Người nhận: Bơ 🥑");
  await say("còn video thì sao");
  await feed("Đã xem: còn video thì sao").waitFor();
  await quiet(t);
  assert.deepEqual(w.calls.map((c) => c.who), ["Mây ☁️", "Bơ 🥑", "Bơ 🥑"]);

  // Two names, one typed and one picked from the list, work at the same time.
  await t.fresh();
  await box.pressSequentially("@Mo");
  await p.getByRole("option", { name: /Mochi/ }).waitFor();
  await box.press("Enter");
  assert.equal(await box.inputValue(), "@Mochi ");
  await p.getByRole("button", { name: /^Người nhận/ }).click();
  await p.getByRole("checkbox", { name: /Mây/ }).click();
  assert.match(await to(), /^Người nhận: Mochi, Mây/);
  await t.shot("people");
  await p.keyboard.press("Escape");
  await box.press("End");
  await box.pressSequentially(" so sánh hai cách");
  await box.press("Enter");
  const mates = p.getByRole("list", { name: "Các AI đang làm việc" });
  await mates.waitFor();
  assert.equal(await mates.getByRole("listitem").count(), 2);
  await p.waitForFunction(() => document.querySelectorAll(".mate .spin, .mate svg").length);
  assert.deepEqual(w.calls.slice(3).map((c) => c.who).sort(), ["Mochi", "Mây ☁️"]);
  // The owner speaks to the member alone. Both hear it, only that one answers.
  await p.getByRole("button", { name: /^Nhắn Mây/ }).click();
  assert.match(await box.inputValue(), /^@Mây ☁️ $/);
  await p.getByText("Gửi riêng Mây ☁️").waitFor();
  await box.press("End");
  await box.pressSequentially("nhớ tính cả chi phí");
  const received = arrives(p);
  await box.press("Enter");
  await p.locator(".bubble", { hasText: "nhớ tính cả chi phí" }).waitFor();
  await received();
  both.resolve();
  note.resolve();
  await feed("Chốt lại: chọn cách một.").waitFor();
  await quiet(t);
  const heard = w.calls.filter((c) => c.last === "nhớ tính cả chi phí");
  assert.deepEqual([...new Set(heard.map((c) => c.who))], ["Mây ☁️"]);
  const end = w.calls.filter((c) => c.replies);
  assert.deepEqual([...new Set(end.map((c) => c.who))], ["Mochi"], "the first name leads and concludes");
  assert.match(end[0].prompt, /Người dùng vừa nhắn riêng @Mây: nhớ tính cả chi phí/);
  // Own words never go into the fold. The talk of the AIs does.
  assert.equal(await p.locator(".bubble:visible", { hasText: "nhớ tính cả chi phí" }).count(), 1);
  assert.equal(await feed(/chọn cách một\.$/).count(), 1);
  await p.getByRole("button", { name: /2 AI cùng làm/ }).click();
  await feed("Mây ☁️ chọn cách một.").first().waitFor();
  await t.shot("together");

  // A stop keeps what was written and says so.
  await t.fresh();
  await say("Kể thật dài về dự án");
  await feed("Đoạn đầu đã viết xong rồi.").waitFor();
  await button("Dừng").click();
  await feed("Dừng giữa chừng, câu trả lời chưa trọn.").waitFor();
  await feed("Đoạn đầu đã viết xong rồi.").waitFor();
  await t.free();
  await say("Vậy tóm tắt thôi");
  await feed("Đã xem: Vậy tóm tắt thôi").waitFor();
  await themes(p, (v) => t.axe("room " + v));
}

// ---- What one AI answers the owner, after the lead has concluded, has to be read by somebody:
// it stands in the open, or the lead concludes once more.
async function aside({ world, enter }) {
  const first = gate(), later = gate();
  const w = await world({
    profiles: crew(),
    answer: async (c) => {
      if (c.last === "nhớ tính cả chi phí" && !c.lead) return await later.promise, { text: "Chi phí là 200 nghìn." };
      if (c.prompt.includes("Chi phí là 200 nghìn.")) return { text: "Chốt lại: cách một, chi phí 200 nghìn." };
      if (c.replies) return { text: "Chốt: cách một." };
      if (c.who === "Mây ☁️") await first.promise;
      return { text: c.who + " chọn cách một." };
    },
  });
  const t = await enter(w), { p, box, say } = t;
  await say("@Mochi @Mây so sánh hai cách");
  await p.getByRole("button", { name: /^Nhắn Mây/ }).click();
  await box.press("End");
  await box.pressSequentially("nhớ tính cả chi phí");
  const received = arrives(p);
  await box.press("Enter");
  await p.locator(".bubble", { hasText: "nhớ tính cả chi phí" }).waitFor();
  await received();
  first.resolve();
  await p.locator(".live").getByText("Chốt: cách một.").waitFor();
  later.resolve();
  await quiet(t);
  await t.shot("aside");
  assert(await p.locator(".feed").getByText(/200 nghìn/).filter({ visible: true }).count(), "the answer to the owner is hidden");
}

// ---- Looking for a conversation, then writing. The waits left behind hold nothing up.
async function swift({ world, enter }) {
  const w = await world({ profiles: crew(), answer: async () => ({ text: "Đã rõ." }) });
  const names = Array.from({ length: 9 }, (_, i) => "Việc số " + (i + 1));
  names.forEach((text, i) => w.row("00000000-0000-4000-8000-00000000000" + (i + 1), { type: "user", source: "Bạn", alias: "Chính", text, title: text }));
  const t = await enter(w), { p, box } = t, rail = p.getByRole("navigation", { name: "Các cuộc trò chuyện" });
  for (const name of names) {
    await rail.getByText(name, { exact: true }).click();
    await p.locator(".feed").getByText(name, { exact: true }).waitFor();
  }
  await box.fill("Tin gửi ngay");
  const start = Date.now();
  await box.press("Enter");
  await p.locator(".feed").getByText("Đã rõ.").waitFor();
  // A wait lasts 20 seconds, and the browser has six lines to a site without HTTP/2.
  assert(Date.now() - start < 7000, "the message waited " + (Date.now() - start) + " ms");
}

// ---- Who is nearly out of quota does not lead by itself. The lines of an answer stay lines.
async function spared({ world, enter }) {
  const few = (p, remaining) => ({ ...p, limits: [{ name: "5 giờ", remaining, reset: Date.now() + 9e6 }] });
  const all = crew(), google = all.find((p) => p.agent === "antigravity"), codex = all.find((p) => p.agent === "codex");
  const w = await world({ profiles: [few(google, 16), few(codex, 65)], answer: async (c) => ({ text: c.last === "Lưu lại" ? "Mình đề xuất." + block({ edit: { summary: "Lưu giá", work: [{ member: "a1", task: "Ghi hai dòng:\nTrà sen\nTrà đào", paths: ["gia.md"] }] } })
    : c.who + "\nTrà sen: 35.000đ\nTrà đào: 30.000đ" }) });
  const t = await enter(w), { p, say } = t;
  await say("Đề xuất giá");
  await quiet(t);
  const lines = (await p.locator(".feed .prose p").last().innerText()).split("\n");
  assert.deepEqual(lines, [codex.name, "Trà sen: 35.000đ", "Trà đào: 30.000đ"]);
  // Notes need no test, which is nothing to be warned of.
  await say("Lưu lại");
  const card = p.getByRole("region", { name: "Cần bạn duyệt" });
  await card.getByText("Chỉ sửa tài liệu nên không cần kiểm thử. Mochi phản biện trước khi lưu.").waitFor();
  assert.equal(await card.locator(".notice").count(), 0);
  assert.equal((await card.locator(".part > p > span").last().innerText()).split("\n").length, 3);
  await t.shot("spared");
}

// ---- A lead with helpers. A reload, a second tab and a word to each of them.
async function helpers({ world, enter }) {
  const one = gate(), two = gate();
  const w = await world({
    profiles: crew(),
    files: { "src/login.mjs": "export const login = () => {};\n" },
    answer: async (c, seat) => {
      if (c.helper && c.last === "xem cả tệp cũ") return { text: "Đã xem cả tệp cũ." };
      if (c.helper) {
        seat.step = "Đang đọc src/login.mjs";
        await (c.prompt.includes('cho việc "Tìm lỗi phiên"') ? one : two).promise;
        return { text: "Kết quả của " + c.who };
      }
      if (c.replies) return { text: "Đăng nhập có một lỗi, đã xem cả phần quên mật khẩu." };
      if (c.last === "xem cả phần quên mật khẩu") return { text: "Đã nhận, mình sẽ gộp phần đó." };
      return { text: "Mình chia hai phần." + block({ title: "Rà soát đăng nhập", spawn: [
        { name: "Tìm lỗi phiên", task: "Đọc mã, tìm lỗi phiên", account: "a2", model: "gpt-6.3-astra", effort: "xhigh" },
        { name: "Liệt kê tệp", task: "Liệt kê tệp liên quan", model: "gpt-6-luna", effort: "low" },
      ] }) };
    },
  });
  const t = await enter(w), { p, box, button, feed, say } = t;
  await say("Rà soát phần đăng nhập");
  const mates = p.getByRole("list", { name: "Các AI đang làm việc" }), mate = (n) => mates.getByRole("listitem").nth(n);
  await mate(2).waitFor();
  await mate(1).getByText("gpt-6.3-astra · Suy luận Rất cao").waitFor();
  await mate(2).getByText("gpt-6-luna · Suy luận Thấp").waitFor();
  await mate(1).getByText("Đang đọc src/login.mjs").waitFor();
  await mate(0).getByText("Chờ Tìm lỗi phiên, Liệt kê tệp").waitFor();
  assert.deepEqual(w.calls.slice(1).map((c) => [c.who, c.tuning.model, c.tuning.effort]).sort(), [["Bơ 🥑", "gpt-6.3-astra", "xhigh"], ["Mây ☁️", "gpt-6-luna", "low"]]);
  await themes(p, async (v) => {
    await t.axe("team " + v);
    await t.shot("team-" + v);
  });
  for (const [width, height] of [[390, 844], [320, 568]]) {
    await t.size(width, height);
    await fits(p, "team " + width);
    const [stop, send] = await Promise.all([button("Dừng"), button("Gửi")].map((b) => b.boundingBox()));
    assert(stop.x + stop.width <= send.x, "stop and send overlap at " + width);
    await t.shot("team-" + width);
  }
  await t.size(1440, 900);

  // The lead answers while its helpers are still busy.
  await say("xem cả phần quên mật khẩu");
  await feed("Đã nhận, mình sẽ gộp phần đó.").first().waitFor();
  assert.equal(await mates.locator(".mate", { hasText: "Đang đọc" }).count(), 2);

  // A reload in the middle loses nothing, neither here nor there.
  await box.fill("đang gõ dở");
  const id = await task(t);
  await p.reload();
  await mate(2).waitFor();
  await p.locator(".bubble", { hasText: "xem cả phần quên mật khẩu" }).waitFor();
  assert.equal(await box.inputValue(), "đang gõ dở");
  assert.equal(w.calls.length, 4);

  // A second tab shows the same work. What is said there arrives here.
  const other = await t.tab("#work/" + id + place);
  await other.p.getByRole("button", { name: /^Nhắn Tìm lỗi phiên/ }).click();
  await other.p.getByText(/^Gửi riêng /).waitFor();
  await other.box.press("End");
  await other.box.pressSequentially("xem cả tệp cũ");
  await other.box.press("Enter");
  await p.locator(".bubble", { hasText: "xem cả tệp cũ" }).waitFor();
  assert.equal(await box.inputValue(), "đang gõ dở");
  one.resolve();
  await mate(1).getByText("Đã trả lời").waitFor();
  assert.equal(w.calls.filter((c) => c.last === "xem cả tệp cũ").every((c) => c.helper && c.who === "Bơ 🥑"), true);
  two.resolve();
  for (const x of [t, other]) {
    await x.feed("Đăng nhập có một lỗi, đã xem cả phần quên mật khẩu.").waitFor();
    await quiet(x);
    assert.equal(await x.p.locator(".turn").count(), 1);
    assert.equal(await x.p.locator(".turn > .answer").count(), 1);
  }
  await other.p.close();
  await p.getByRole("button", { name: /AI cùng làm/ }).click();
  await p.locator(".workRow", { hasText: "→ Tìm lỗi phiên, Liệt kê tệp:" }).waitFor();
  await t.shot("team-done");
}

// ---- An edit: a plan, no, a new plan, yes, tests, counter-review, saved, taken back.
const sum = "export const sum = (a, b) => a + b;\n";
const sumTest = 'import test from "node:test";\nimport assert from "node:assert/strict";\nimport { sum } from "../src/sum.mjs";\ntest("cộng", () => assert.equal(sum(2, 3), 5));\n';
const plan = (summary = "Thêm hàm cộng và bài kiểm thử") => block({ title: "Hàm cộng", edit: {
  summary,
  work: [
    { member: "a1", task: "Viết hàm cộng", paths: ["src/sum.mjs"], effort: "low" },
    { member: "a2", task: "Viết kiểm thử", paths: ["tests/sum.test.mjs"], effort: "high" },
  ],
  reviews: [{ member: "a3", task: "Đối chiếu phép cộng", effort: "high" }],
} });
const write = (c, texts) => ({ text: JSON.stringify({ note: "Đã viết " + c.paths.join(", "), edits: c.paths.map((path) => ({ path, before: "", after: texts[path] })) }) });
async function edit({ world, enter }) {
  const start = { "package.json": '{"type":"module"}', "README.md": "# Cửa hàng\n" }, review = gate(), writing = gate();
  const w = await world({
    profiles: crew(), files: start,
    answer: async (c) => {
      if (c.review) return await review.promise, { text: '{"ok":true,"note":"Đúng phép cộng.","issues":[]}' };
      if (c.edit && c.prompt.includes("Bản nháp chưa đạt"))
        return { text: JSON.stringify({ note: "Đã sửa dấu", edits: [{ path: "src/sum.mjs", before: "a - b", after: "a + b" }] }) };
      // The first try is wrong, so the real test has to stop it.
      if (c.edit) return await writing.promise, write(c, { "src/sum.mjs": sum.replace("+", "-"), "tests/sum.test.mjs": sumTest });
      return { text: "Mình đề xuất thêm một hàm." + plan() };
    },
  });
  const t = await enter(w), { p, button, say } = t, card = p.getByRole("region", { name: "Cần bạn duyệt" });
  const edits = () => w.calls.filter((c) => c.edit || c.review).length;
  await say("Viết hàm cộng có kiểm thử");
  await card.getByRole("heading", { name: "Cho phép sửa 2 tệp trong " + SHOP + "?" }).waitFor();
  assert.deepEqual(await card.locator("code").allInnerTexts(), ["src/sum.mjs", "tests/sum.test.mjs"]);
  assert.equal(await card.getByText("Tạo mới").count(), 2);
  await card.getByText(/Chỉ lưu khi kiểm thử đạt và Mochi đồng ý\./).waitFor();
  await p.getByRole("region", { name: "Cần bạn", exact: true }).getByRole("button", { name: "Hàm cộng Cần bạn duyệt" }).waitFor();
  // The question has to be on screen by itself, and one button counts.
  assert.equal(await card.getByRole("button", { name: "Duyệt và làm" }).evaluate((b) => { const r = b.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }), true);
  assert.equal(await p.locator("button.primary:visible").count(), 1);
  await themes(p, async (v) => {
    await t.axe("approval " + v);
    await t.shot("approve-" + v);
  });
  await t.size(320, 568);
  await fits(p, "approval 320");
  await t.shot("approve-320");
  await t.size(1440, 900);

  await button("Không làm").press("Enter");
  await card.waitFor({ state: "detached" });
  // The button is gone, and the keyboard is where one goes on.
  await p.waitForFunction(() => document.activeElement?.matches(".composer textarea"));
  await p.keyboard.type("@");
  assert.equal(await button("Gửi").isDisabled(), true, "a lone @ is no message");
  await p.keyboard.press("Escape");
  await p.keyboard.press("Backspace");
  assert.equal(edits(), 0, "nobody writes without a yes");
  await button("Lập lại kế hoạch").click();
  await card.waitFor();
  assert.equal(edits(), 0);

  // Two presses start one run.
  await button("Duyệt và làm").dblclick();
  const mates = p.getByRole("list", { name: "Các AI đang làm việc" });
  await mates.getByText("Viết", { exact: true }).nth(1).waitFor();
  assert.equal(edits(), 2);
  assert.deepEqual(w.files(), start);
  await t.shot("build");
  writing.resolve();
  await mates.locator(".mate", { hasText: "Phản biện" }).locator(".spinner, .elapsed").first().waitFor();
  await p.locator(".workRow", { hasText: "Kiểm thử chưa đạt · 1 lỗi" }).waitFor();
  await p.locator(".workRow", { hasText: "Kiểm thử đạt 1/1" }).waitFor();
  assert.equal(w.calls.filter((c) => c.review).length, 1);
  assert.equal(w.calls.find((c) => c.review).who, "Mochi", "somebody else checks");
  assert.deepEqual(w.files(), start, "nothing is saved before the counter-review");
  review.resolve();
  const outcome = p.locator(".outcome");
  await outcome.getByText("Đã lưu 2 tệp").waitFor();
  await quiet(t);
  assert.deepEqual(w.files(), { ...start, "src/sum.mjs": sum, "tests/sum.test.mjs": sumTest });
  await t.shot("saved");

  await button("Xem thay đổi").click();
  await t.dialog.getByText("export const sum = (a, b) => a + b;").waitFor();
  assert.equal(await t.dialog.getByText("Tạo mới").count(), 2);
  await themes(p, (v) => t.shot("changes-" + v));
  await p.keyboard.press("Escape");
  await t.dialog.waitFor({ state: "detached" });

  // Taking it back asks once, and brings the old files.
  await button("Hoàn tác").click();
  await p.getByText("Hoàn tác 2 tệp?").waitFor();
  assert.equal(Object.keys(w.files()).length, 4);
  await t.dialog.getByRole("button", { name: "Hoàn tác" }).click();
  await outcome.getByText("Đã hoàn tác 2 tệp").waitFor();
  assert.deepEqual(w.files(), start);
  await p.reload();
  await outcome.getByText("Đã hoàn tác 2 tệp").waitFor();
  assert.equal(await button("Hoàn tác").count(), 0);

  // A plan for files that changed since is not carried out.
  await say("Làm lại hàm cộng");
  await card.waitFor();
  const before = edits();
  w.scope.save(w.key, [...Object.entries(start).map(([path, text]) => ({ path, text })), { path: "src/sum.mjs", text: "// của người khác\n" }]);
  await button("Duyệt và làm").click();
  await card.getByText(/Các tệp này đã đổi sau khi lập kế hoạch/).waitFor();
  assert.equal(edits(), before);
  assert.equal(w.files()["src/sum.mjs"], "// của người khác\n");
  await t.shot("stale");
  await card.getByRole("button", { name: "Lập lại kế hoạch" }).click();
  await card.getByText(/Các tệp này đã đổi/).waitFor({ state: "detached" });
}

// ---- What the reviewer refuses is kept as a draft and goes on later, in its own turn.
async function draft({ world, enter }) {
  let agree = false, wait = Promise.resolve();
  const start = { "package.json": '{"type":"module"}' };
  const w = await world({
    profiles: crew(), files: start,
    answer: async (c) => {
      if (c.review) return { text: JSON.stringify(agree ? { ok: true, note: "Đạt.", issues: [] }
        : { ok: false, note: "Chưa chặn số âm.", issues: [{ path: "src/sum.mjs", line: 1, problem: "Số âm vẫn được cộng", fix: "Chặn số âm", blocking: true }] }) };
      if (c.edit) {
        await wait;
        if (c.paths.includes("src/order.mjs")) return write(c, { "src/order.mjs": 'export const code = (n) => "DH" + n;\n' });
        return c.prompt.includes("Bản nháp chưa đạt") || c.prompt.includes("Sửa bản nháp") ? { text: '{"note":"Giữ nguyên.","edits":[]}' } : write(c, { "src/sum.mjs": sum, "tests/sum.test.mjs": sumTest });
      }
      return c.last.includes("mã đơn hàng")
        ? { text: "Thêm một hàm." + block({ edit: { summary: "Thêm mã đơn hàng", work: [{ member: "a1", paths: ["src/order.mjs"], task: "Hàm code(n)" }], reviews: [{ member: "a3", task: "Xem lại" }] } }) }
        : { text: "Thêm một hàm." + plan() };
    },
  });
  const t = await enter(w), { p, button, say } = t;
  await say("Viết hàm cộng có kiểm thử");
  await button("Duyệt và làm").click();
  await turn(t, 0).getByRole("button", { name: "Làm tiếp" }).waitFor({ timeout: 20000 });
  await turn(t, 0).getByText(/Số âm vẫn được cộng/).first().waitFor();
  assert.deepEqual(w.files(), start, "a refused change is not saved");
  await t.shot("draft");
  await button("Xem bản nháp").click();
  await t.dialog.getByText("Bản nháp chưa lưu").waitFor();
  await t.dialog.getByText("export const sum = (a, b) => a + b;").waitFor();
  await p.keyboard.press("Escape");

  // Something newer is done and saved meanwhile.
  agree = true;
  await say("Thêm hàm tạo mã đơn hàng");
  await button("Duyệt và làm").click();
  await turn(t, 1).getByText("Đã lưu 1 tệp").waitFor({ timeout: 20000 });
  await quiet(t);
  const newer = await turn(t, 1).innerText();

  const go = gate();
  agree = false;
  wait = go.promise;
  await turn(t, 0).getByRole("button", { name: "Làm tiếp" }).click();
  await turn(t, 0).locator(".live").waitFor();
  assert.equal(await turn(t, 0).locator(".live").evaluate((e) => {
    const r = e.getBoundingClientRect(), f = document.querySelector(".feed").getBoundingClientRect();
    return r.top >= f.top && r.bottom <= f.bottom + 1;
  }), true, "the view goes with the work");
  await say("Số âm thì báo lỗi");
  await turn(t, 0).locator(".bubble", { hasText: "Số âm thì báo lỗi" }).waitFor();
  await t.shot("draft-goes-on");
  agree = true;
  go.resolve();
  await turn(t, 0).getByText("Đã lưu 2 tệp").waitFor({ timeout: 20000 });
  await quiet(t);
  assert.equal(await turn(t, 1).innerText(), newer);
  assert.equal(await p.locator(".feed .turn").count(), 2);
  assert.deepEqual(Object.keys(w.files()).sort(), ["package.json", "src/order.mjs", "src/sum.mjs", "tests/sum.test.mjs"]);

  // A draft can also be thrown away, after one question.
  agree = false;
  wait = Promise.resolve();
  await turn(t, 0).getByRole("button", { name: "Hoàn tác" }).click();
  await t.dialog.getByRole("button", { name: "Hoàn tác" }).click();
  await turn(t, 0).getByText("Đã hoàn tác 2 tệp").waitFor();
  await say("Viết lại hàm cộng");
  await button("Duyệt và làm").click();
  await button("Bỏ bản nháp").click({ timeout: 20000 });
  await t.dialog.getByRole("button", { name: "Bỏ bản nháp" }).click();
  await button("Bỏ bản nháp").waitFor({ state: "detached" });
  assert.equal(await button("Làm tiếp").count(), 0);
}

// ---- Accounts that cannot answer, a paid one, and a line that breaks.
async function trouble({ world, enter }) {
  const broken = new Map();
  const w = await world({
    profiles: [...crew(), paid("Quế", "claudecode")],
    answer: async (c) => {
      if (broken.has(c.who)) throw broken.get(c.who);
      return { text: seen(c) };
    },
  });
  const t = await enter(w), { p, box, button, feed, say } = t;
  // Nobody was named, so another free account takes over and the answer says so.
  broken.set("Mây ☁️", failure("quota", "QUOTA"));
  await say("Câu này ai trả lời?");
  await feed(/^Mây ☁️ đã hết hạn mức nên .+ trả lời thay\.$/).waitFor();
  await quiet(t);
  assert.notEqual(w.calls.at(-1).who, "Mây ☁️");
  assert.notEqual(w.calls.at(-1).who, "Quế", "a paid account never steps in by itself");
  // A named one is not replaced in silence either.
  await t.fresh();
  await say("@Mây trả lời giúp");
  await feed(/^Mây ☁️ đã hết hạn mức nên .+ trả lời thay\.$/).waitFor();
  await quiet(t);
  // All of them have run out: when the first is back, and the way to the numbers.
  for (const name of ["Bơ 🥑", "Mochi"]) broken.set(name, failure("quota", "QUOTA"));
  await t.fresh();
  await say("Còn ai không?");
  await feed(/hết hạn mức.*[Ss]ớm nhất/).waitFor();
  await quiet(t);
  assert.equal(await button("Gửi lại").count(), 1);
  await t.shot("quota");
  await button("Xem hạn mức").click();
  await t.dialog.getByText(/Hết hạn mức đến/).nth(2).waitFor();
  await p.keyboard.press("Escape");
  assert(!w.calls.some((c) => c.who === "Quế"), "nobody pays without a yes");

  // Signed out. The way back leads to the account.
  const again = async (kind) => {
    w.scope.save("profiles", w.scope.load("profiles", []).map((x) => ({ ...x, blocked: 0 })));
    w.own().hub.renew("accounts");
    for (const name of ["Mây ☁️", "Bơ 🥑", "Mochi"]) kind ? broken.set(name, failure(kind, "Phiên không hợp lệ. Đăng nhập lại AI.")) : broken.delete(name);
  };
  await again("login");
  await t.fresh();
  await say("Có ai ở đây không?");
  await p.locator(".turn .notice", { hasText: "Đăng nhập lại" }).waitFor();
  await t.shot("login");
  await button("Đăng nhập lại").click();
  await t.dialog.getByText(/Cần đăng nhập lại/).nth(2).waitFor();
  await p.keyboard.press("Escape");

  // A paid account is asked for first. "No" keeps the words and costs nothing.
  await t.fresh();
  const calls = w.calls.length;
  await say("@Quế xem giúp mình");
  await p.getByText("Dùng tài khoản tính phí?").waitFor();
  await p.keyboard.press("Escape");
  await t.dialog.waitFor({ state: "detached" });
  assert.match(await box.inputValue(), /^@Quế xem giúp mình$/);
  assert.equal(w.calls.length, calls);
  await box.press("Enter");
  await button("Gửi và chấp nhận phí").click();
  await feed(/^Đã xem: .*xem giúp mình/).waitFor();
  assert.equal(w.calls.at(-1).who, "Quế");
  await quiet(t);

  // The line breaks. The message stays, can be changed, and arrives once.
  await t.fresh();
  w.scope.save("profiles", w.scope.load("profiles", []).map((x) => ({ ...x, state: "ready", issue: "" })));
  await again();
  const cut = (route) => (route.request().postData()?.includes('"op":"run"') ? route.abort() : route.fallback());
  await p.route("**/v1", cut);
  await say("Tin lúc mất mạng");
  await feed(/^Chưa gửi được\./).waitFor();
  await t.shot("unsent");
  await button("Sửa lại").click();
  assert.equal(await box.inputValue(), "Tin lúc mất mạng");
  await say("Tin đã sửa");
  await feed(/^Chưa gửi được\./).waitFor();
  await p.unroute("**/v1", cut);
  await button("Gửi lại").click();
  await feed("Đã xem: Tin đã sửa").waitFor();
  assert.equal(await p.locator(".bubble").count(), 1);
  assert.equal(w.calls.filter((c) => c.last === "Tin đã sửa").length, 1);
  // The reply to a message gets lost. Sent again with the same id, it starts nothing.
  await quiet(t);
  await p.route("**/v1", async (route) => {
    if (!route.request().postData()?.includes('"op":"run"')) return route.fallback();
    await route.fetch();
    await route.abort();
  }, { times: 1 });
  await say("Tin tới rồi mà mất hồi âm");
  await feed("Đã xem: Tin tới rồi mà mất hồi âm").waitFor();
  await feed(/^Chưa gửi được\./).waitFor({ state: "detached" });
  assert.equal(await p.locator(".bubble", { hasText: "Tin tới rồi" }).count(), 1);
  assert.equal(w.calls.filter((c) => c.last === "Tin tới rồi mà mất hồi âm").length, 1);

  // Without any account there is one way out.
  for (const x of w.scope.load("profiles", [])) await w.engine.handle(w.scope.actor, { op: "drop", project: SHOP, id: x.id });
  await t.fresh();
  await p.reload();
  await button("Kết nối tài khoản AI").waitFor();
  await themes(p, (v) => t.axe("nobody " + v));
  await t.shot("nobody");
  await button("Kết nối tài khoản AI").click();
  await t.dialog.getByText("Chưa có tài khoản nào. Chọn AI bạn muốn dùng để kết nối.").waitFor();
}

// ---- Files that go along, and a message on its way to another PC.
async function files({ world, enter }) {
  let broken = true;
  const w = await world({
    profiles: crew(), files: { "README.md": "# Cửa hàng\n" },
    answer: async () => {
      if (broken) throw Object.assign(failure("lost", "Mất kết nối"), { late: true });
      return { text: "Đã đọc tệp." };
    },
  });
  const t = await enter(w), { p, box, button, feed, say, attach } = t;
  // The way Excel writes it: with a mark in front and Windows line ends.
  const excel = "\uFEFFMón,Giá\r\nCà phê sữa,29000\r\nTrà đào,35000\r\n", plain = "Món,Giá\nBánh mì,15000";
  await p.locator('.composer input[type="file"]').setInputFiles({ name: "to.txt", mimeType: "text/plain", buffer: Buffer.alloc(70000, 65) });
  await p.getByText("Tệp đính kèm tối đa 60 KB. Tệp lớn hơn thì tải lên trong Cài đặt → Dự án & tệp.").waitFor();
  // A project would refuse this one.
  await p.locator('.composer input[type="file"]').setInputFiles({ name: "to.csv", mimeType: "text/csv", buffer: Buffer.alloc(70000, 65) });
  await p.getByText("Tệp đính kèm tối đa 60 KB. Hãy chia thành nhiều tệp nhỏ hơn.").waitFor();
  await p.locator('.composer input[type="file"]').setInputFiles({ name: "anh.png", mimeType: "image/png", buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13]) });
  await p.getByText(/^Chưa đọc được tệp này\./).waitFor();
  await attach("gia.csv", excel);
  assert.equal(await box.getAttribute("placeholder"), "Viết điều bạn cần với tệp này");
  await say("Đọc bảng giá giúp mình");
  await button("Gửi lại").waitFor();
  broken = false;
  const failed = w.calls.length;
  await button("Gửi lại").click();
  await feed("Đã đọc tệp.").waitFor();
  assert(w.calls.length > failed && w.calls.slice(failed).every((c) => c.prompt.includes("Cà phê sữa,29000")), "the file goes along again");
  await quiet(t);
  await attach("banh.csv", plain);
  await say("Đọc thêm bảng này");
  await feed("Đã đọc tệp.").nth(1).waitFor();
  await quiet(t);
  for (const [name, text] of [["gia.csv", excel], ["banh.csv", plain]]) {
    await button(name).last().click();
    await t.dialog.locator("pre").waitFor();
    // The mark in front belongs to the file, not to its text.
    assert.equal((await t.dialog.locator("pre").textContent()).replace("\uFEFF", "").replaceAll("\r\n", "\n"), text.replace("\uFEFF", "").replaceAll("\r\n", "\n"));
    const [file] = await Promise.all([p.waitForEvent("download"), t.dialog.getByRole("button", { name: "Tải xuống" }).click()]);
    assert.equal(file.suggestedFilename(), name);
    assert.deepEqual(readFileSync(await file.path()), Buffer.from(text), name + " byte for byte");
    if (name === "gia.csv") await themes(p, (v) => t.shot("file-" + v));
    await p.keyboard.press("Escape");
    await t.dialog.waitFor({ state: "detached" });
  }

  // B4 · upload files without text on the web. The page sends one reference per file.
  await p.locator('.composer input[type="file"]').setInputFiles(["list.csv","info.txt"].map(name=>({name,mimeType:"text/plain",buffer:Buffer.from("chè,123")})));
  await button("Bỏ info.txt").waitFor();
  await box.press("Enter");
  await feed("Đã đọc tệp.").nth(2).waitFor();
  await quiet(t);
  assert.ok(w.calls.some(c=>c.prompt.includes("list.csv") && c.prompt.includes("info.txt") && c.prompt.includes("chè,123")));
  await p.locator('.composer input[type="file"]').setInputFiles({name:"big.txt",mimeType:"text/plain",buffer:Buffer.alloc(70000,65)});
  await button(/Tải theo phần/).click();
  await button("Bỏ big.txt").click();
  await box.evaluate(el=>{
    const transfer=new DataTransfer();
    transfer.items.add(new File(["test"],"drop.txt",{type:"text/plain"}));
    el.dispatchEvent(new DragEvent("drop",{dataTransfer:transfer,bubbles:true,cancelable:true}));
  });
  await button("Bỏ drop.txt").click();
  // Another PC answers for this project. It is on and does not fetch its messages yet.
  w.pulse("LAPTOP-02");
  await p.evaluate(() => (location.hash = "#settings/files"));
  await choose(p, "Nơi AI làm việc", "LAPTOP-02");
  await p.getByRole("combobox", { name: "Nơi AI làm việc" }).filter({ hasText: "LAPTOP-02" }).waitFor();
  await p.keyboard.press("Escape");
  await p.getByText("LAPTOP-02 chỉ trả lời câu hỏi, không sửa tệp.").waitFor();
  await button("Đổi nơi AI làm việc").waitFor();
  await t.fresh();
  const calls = w.calls.length, asked = "Máy này còn bản cũ của bảng giá không?";
  await attach("gia.csv", excel);
  await say(asked);
  await button("Rút lại").waitFor();
  assert.equal(await box.inputValue(), "");
  await box.fill("Đang viết câu sau");
  await t.shot("on-its-way");
  await button("Rút lại").click();
  await p.locator(".bubble").waitFor({ state: "detached" });
  assert.equal(await box.inputValue(), asked + "\n\nĐang viết câu sau");
  await p.locator(".chip", { hasText: "gia.csv" }).waitFor();
  assert.equal(await p.locator(".notice").count(), 0);
  // It is gone everywhere: in the list, and for the PC that asks now.
  assert.equal(await p.getByRole("navigation", { name: "Các cuộc trò chuyện" }).getByText("Máy này còn").count(), 0);
  assert.equal(w.pulse("LAPTOP-02").item, undefined);
  assert.equal(w.calls.length, calls, "nobody on the VPS answers for it");
  await t.shot("taken-back");
}

// ---- What the AIs should know: kept, changed, taken out, brought back, suggested.
async function memory({ world, enter }) {
  const w = await world({
    profiles: crew(),
    answer: async (c) => ({ text: c.last.startsWith("Từ giờ") ? "Đã rõ." + block({ remember: [{ text: "Báo giá luôn gồm thuế.", always: true }] }) : seen(c) }),
  });
  const t = await enter(w), { p, box, button, feed, say } = t;
  const panel = p.getByRole("complementary", { name: "Ghi nhớ" }), notes = panel.getByRole("list", { name: "Ghi nhớ", exact: true }).locator(".note");
  const option = async (text, name) => {
    await notes.filter({ hasText: text }).getByRole("button", { name: "Tùy chọn ghi nhớ" }).click();
    await p.locator(".popover").getByText(name, { exact: true }).click();
  };
  const ask = async (text) => {
    await t.fresh();
    await say(text);
    await feed("Đã xem: " + text).waitFor();
    await quiet(t);
    return w.calls.at(-1).prompt;
  };
  await button("Mở Ghi nhớ").click();
  await panel.getByText("Chưa có ghi nhớ").waitFor();
  await t.shot("memory-empty");
  await panel.getByRole("button", { name: "Thêm ghi nhớ" }).click();
  await t.label("Nội dung cần nhớ").fill("Giá lưu bằng số nguyên theo đồng.");
  // Half written, it survives a closed panel.
  await button("Đóng Ghi nhớ").first().click();
  await button("Mở Ghi nhớ").click();
  assert.equal(await t.label("Nội dung cần nhớ").inputValue(), "Giá lưu bằng số nguyên theo đồng.");
  await panel.getByRole("switch", { name: "Luôn áp dụng" }).click();
  await panel.getByRole("button", { name: "Lưu" }).click();
  await notes.filter({ hasText: "số nguyên" }).getByText("Luôn áp dụng").waitFor();
  // A rule goes along with everything, also when the words have nothing in common.
  assert.match(await ask("Hôm nay trời đẹp"), /# Quy tắc[\s\S]*Giá lưu bằng số nguyên theo đồng\./);
  await option("số nguyên", "Sửa");
  await t.label("Nội dung cần nhớ").fill("Giá lưu bằng số nguyên theo xu.");
  await panel.getByRole("button", { name: "Lưu" }).click();
  await notes.filter({ hasText: "theo xu" }).waitFor();
  const changed = await ask("Hôm nay trời mưa");
  assert(changed.includes("theo xu.") && !changed.includes("theo đồng."));
  await option("số nguyên", "Luôn áp dụng");
  await notes.filter({ hasText: "theo xu" }).getByText("Luôn áp dụng").waitFor({ state: "detached" });
  assert.doesNotMatch(await ask("Hôm nay trời gió"), /# Quy tắc[^#]*theo xu/);

  // Taken out, no AI hears of it any more. It can come back, also after a reload.
  await option("số nguyên", "Bỏ ghi nhớ");
  await p.getByText("Đã bỏ ghi nhớ").waitFor();
  assert(!(await ask("Hôm nay trời nắng")).includes("theo xu."));
  await p.reload();
  await panel.getByRole("button", { name: /^Đã bỏ · 1/ }).click();
  assert.equal(await notes.count(), 0);
  await panel.getByRole("button", { name: "Dùng lại" }).click();
  await notes.filter({ hasText: "theo xu" }).waitFor();

  // An answer is kept with its bookmark, once, and let go the same way.
  await t.fresh();
  await say("Phí giao hàng là bao nhiêu");
  await feed("Đã xem: Phí giao hàng là bao nhiêu").waitFor();
  await quiet(t);
  const answer = p.locator(".answer").last();
  await answer.getByRole("button", { name: "Ghi nhớ", exact: true }).click();
  await notes.filter({ hasText: "Phí giao hàng" }).waitFor();
  await answer.getByRole("button", { name: "Đã ghi nhớ, bấm để bỏ" }).click();
  await notes.filter({ hasText: "Phí giao hàng" }).waitFor({ state: "detached" });
  // A rule in the owner's own words is kept at once. The lead does not add it a second time.
  await t.fresh();
  await say("Từ giờ báo giá luôn gồm thuế");
  await feed("Đã ghi nhớ: Từ giờ báo giá luôn gồm thuế").waitFor();
  await notes.filter({ hasText: /báo giá luôn gồm thuế/i }).getByText("Luôn áp dụng").waitFor();
  await quiet(t);
  assert.equal(await notes.filter({ hasText: /báo giá luôn gồm thuế/i }).count(), 1);

  // Old suggestions do nothing until the owner decides.
  const old = randomUUID();
  for (const text of ["Bài kiểm thử truyền thời điểm vào.", "Tên biến không dấu.", "Ảnh nén trước khi tải."])
    w.row(old, { type: "note", title: "Ghi chú", text, tag: "Bài học", source: "codex", status: "candidate", verified: false });
  await p.reload();
  const fold = panel.getByRole("button", { name: /^Gợi ý chưa chọn · 3/ });
  await fold.click();
  await t.shot("memory");
  await themes(p, (v) => t.axe("memory " + v));
  const hint = panel.locator(".noteFold .note");
  await hint.filter({ hasText: "Tên biến" }).getByRole("button", { name: "Dùng" }).click();
  await notes.filter({ hasText: "Tên biến không dấu." }).waitFor();
  await hint.filter({ hasText: "Ảnh nén" }).getByRole("button", { name: "Bỏ" }).click();
  await panel.getByRole("button", { name: /^Gợi ý chưa chọn · 1/ }).waitFor();
  assert.equal(await notes.filter({ hasText: "Ảnh nén" }).count(), 0);
  await t.size(320, 568);
  await button("Mở Ghi nhớ").click();
  await fits(p, "memory 320");
  await t.shot("memory-320");
}

// ---- Finding, naming and deleting conversations. Another project. Text left in the box.
async function find({ world, enter }) {
  const w = await world({ profiles: crew(), answer: async (c) => ({ text: c.last.includes("ảnh") ? "Ảnh nên nén bằng webp." : seen(c) }) });
  const t = await enter(w), { p, box, button, feed, say } = t, rail = p.getByRole("navigation", { name: "Các cuộc trò chuyện" });
  const thread = (name) => rail.getByRole("button", { name, exact: true });
  for (const [text, answer] of [["Chọn định dạng ảnh", "Ảnh nên nén bằng webp."], ["Soạn thư cảm ơn", "Đã xem: Soạn thư cảm ơn"]]) {
    await t.fresh();
    await say(text);
    await feed(answer).waitFor();
    await quiet(t);
  }
  // Text left in the box stays with its conversation.
  await box.fill("nháp của thư");
  await thread("Chọn định dạng ảnh").click();
  await feed("Ảnh nên nén bằng webp.").waitFor();
  assert.equal(await box.inputValue(), "");
  await box.fill("nháp của ảnh");
  await p.goBack();
  await feed("Đã xem: Soạn thư cảm ơn").waitFor();
  assert.equal(await box.inputValue(), "nháp của thư");

  const query = p.getByRole("searchbox", { name: "Tìm cuộc trò chuyện" });
  await query.fill("webp");
  const hit = rail.locator(".hit");
  await hit.waitFor();
  assert.match(await hit.innerText(), /Chọn định dạng ảnh[\s\S]*nén bằng webp/);
  await hit.click();
  await p.locator(".found", { hasText: "webp" }).waitFor();
  assert.equal(await box.inputValue(), "nháp của ảnh");
  await query.fill("không có đâu");
  await rail.getByText("Không tìm thấy “không có đâu” trong " + SHOP + ".").waitFor();
  await query.fill("");

  await t.menu("Tùy chọn cuộc trò chuyện", "Đổi tên");
  await t.label("Tên cuộc trò chuyện").fill("Ảnh sản phẩm");
  await p.keyboard.press("Enter");
  await p.getByRole("heading", { level: 1, name: "Ảnh sản phẩm" }).waitFor();
  await thread("Ảnh sản phẩm").waitFor();
  // Escape leaves the name as it is.
  await t.menu("Tùy chọn · Ảnh sản phẩm", "Đổi tên");
  await t.label("Tên cuộc trò chuyện").fill("Tên bỏ dở");
  await p.keyboard.press("Escape");
  await thread("Ảnh sản phẩm").waitFor();

  // Another project has its own conversations. A search can look everywhere.
  await button("Dự án: " + SHOP).click();
  await p.getByRole("button", { name: "Dự án mới" }).click();
  await t.label("Tên dự án mới").fill("Sổ tay");
  await button("Tạo").click();
  await button("Dự án: Sổ tay").waitFor();
  await rail.getByText("Chưa có cuộc trò chuyện nào trong Sổ tay.").waitFor();
  await button("Tải tệp lên").waitFor();
  await t.shot("new-project");
  await say("Món canh chua");
  await feed("Đã xem: Món canh chua").waitFor();
  await quiet(t);
  assert.equal(await thread("Ảnh sản phẩm").count(), 0);
  await query.fill("webp");
  await rail.getByRole("button", { name: "Tìm trong mọi dự án" }).click();
  await hit.filter({ hasText: SHOP }).click();
  await button("Dự án: " + SHOP).waitFor();
  await feed("Ảnh nên nén bằng webp.").waitFor();
  await query.fill("");

  // Deleting asks. "Hủy" keeps, "Xóa" takes it away everywhere, for good.
  const other = await t.tab("#work" + "/" + (await task(t)) + place);
  await other.feed("Ảnh nên nén bằng webp.").waitFor();
  await t.menu("Tùy chọn · Ảnh sản phẩm", "Xóa");
  await t.dialog.getByText(/sẽ mất trên mọi máy/).waitFor();
  await t.shot("delete");
  await p.keyboard.press("Escape");
  await thread("Ảnh sản phẩm").waitFor();
  await t.menu("Tùy chọn · Ảnh sản phẩm", "Xóa");
  await t.dialog.getByRole("button", { name: "Xóa" }).click();
  await thread("Ảnh sản phẩm").waitFor({ state: "detached" });
  await p.getByRole("heading", { level: 1, name: "Cuộc trò chuyện mới" }).waitFor();
  await other.p.getByText("Cuộc trò chuyện này không còn nữa.").waitFor();
  await other.p.close();
  await query.fill("webp");
  await rail.getByText(/^Không tìm thấy/).waitFor();
  await query.fill("");
  await p.reload();
  await thread("Soạn thư cảm ơn").waitFor();
  assert.equal(await thread("Ảnh sản phẩm").count(), 0);
}

// ---- The owner goes elsewhere, or writes on, while the Hub has not answered yet.
async function away({ world, enter }) {
  const work = gate();
  let broken = false;
  const w = await world({
    profiles: [...crew(), account("Quế"), account("Sen")],
    answer: async (c) => {
      if (broken) throw failure("quota", "QUOTA");
      if (c.last.includes("làm thật lâu")) await work.promise;
      return { text: seen(c) };
    },
  });
  const t = await enter(w), { p, box, button, feed, say } = t, rail = p.getByRole("navigation", { name: "Các cuộc trò chuyện" });
  const thread = (name) => rail.getByRole("button", { name, exact: true }), heading = (name) => p.getByRole("heading", { level: 1, name });
  // Requests of one kind can wait on the way, or get lost once.
  const slow = {}, lost = new Set();
  await p.route("**/v1", async (r) => {
    const op = r.request().postDataJSON()?.data?.op;
    if (slow[op]) await slow[op].promise;
    if (lost.delete(op)) return r.abort();
    await r.continue().catch(() => {});
  });
  const hold = (op) => ((slow[op] = gate()), () => (slow[op].resolve(), delete slow[op]));
  await say("Hai loại trà");
  await feed("Đã xem: Hai loại trà").waitFor();
  await quiet(t);
  const tea = await task(t);

  // A first message whose place was left arrives there, and the next one can begin.
  await t.fresh();
  let go = hold("run");
  await say("Tin đầu tiên");
  await p.getByText("Đang gửi", { exact: true }).waitFor();
  await thread("Hai loại trà").click();
  await feed("Đã xem: Hai loại trà").waitFor();
  go();
  await thread("Tin đầu tiên").waitFor();
  await t.fresh();
  await heading("Cuộc trò chuyện mới").waitFor();
  assert.equal(await p.getByText("Đang gửi", { exact: true }).count(), 0);
  // Words written while the first message is on its way go with it.
  go = hold("run");
  await say("Câu hỏi một");
  await box.fill("viết tiếp câu hai");
  go();
  await feed("Đã xem: Câu hỏi một").waitFor();
  assert.equal(await box.inputValue(), "viết tiếp câu hai");
  await quiet(t);

  // Sending a failed request again leaves the box alone.
  broken = true;
  await say("Hỏng rồi");
  await button("Gửi lại").waitFor();
  await quiet(t);
  await box.fill("đoạn dài đang viết dở");
  await button("Gửi lại").click();
  await p.locator(".bubble", { hasText: "Hỏng rồi" }).nth(1).waitFor();
  await quiet(t);
  assert.equal(await box.inputValue(), "đoạn dài đang viết dở");
  await box.fill("");
  // With a file that is slow to come, it never lands in another conversation.
  await t.fresh();
  await t.attach("gia.csv", "ten,gia\ntra,5\n");
  await say("Hỏng cả tệp");
  await button("Gửi lại").waitFor();
  await quiet(t);
  go = hold("artifact");
  await button("Gửi lại").click();
  await thread("Hai loại trà").click();
  go();
  await p.getByText("Chưa gửi lại, vì bạn đã mở cuộc trò chuyện khác.").waitFor();
  assert.equal(t.sent.filter((x) => x.op === "run" && x.text === "Hỏng cả tệp").length, 1);

  // A word to one AI that got lost keeps its name, however it is sent again.
  broken = false;
  w.scope.save("profiles", w.scope.load("profiles", []).map((x) => ({ ...x, blocked: 0 })));
  w.own().hub.renew("accounts");
  await t.fresh();
  await say("@Mây @Bơ làm thật lâu");
  await button("Dừng").waitFor();
  await p.getByRole("button", { name: /^Nhắn Bơ/ }).waitFor();
  const word = async (text) => {
    lost.add("say");
    await say("@Bơ " + text);
    await p.getByText(/^Chưa gửi được/).waitFor();
  };
  await word("chỉ mình bạn");
  await button("Sửa lại").click();
  assert.equal(await box.inputValue(), "@Bơ 🥑 chỉ mình bạn");
  await box.fill("");
  await word("chỉ mình bạn xem");
  await button("Gửi lại").click();
  // Its line under the bubble is there once the Hub has it.
  await p.getByText("Gửi @Bơ", { exact: true }).waitFor();
  assert.deepEqual(t.sent.filter((x) => x.text === "chỉ mình bạn xem").map((x) => [x.op, x.to]), [["say", "Bơ"], ["say", "Bơ"]]);
  await word("xong rồi thì trả lời");
  work.resolve();
  await quiet(t);
  await button("Gửi lại").click();
  await feed("Đã xem: xong rồi thì trả lời").waitFor();
  await quiet(t);
  assert.equal(w.calls.findLast((c) => c.last === "xong rồi thì trả lời").who, "Bơ 🥑");

  // The heading and what stands below it always belong together.
  await thread("Hai loại trà").click();
  await feed("Đã xem: Hai loại trà").waitFor();
  await thread("Tin đầu tiên").click();
  await feed("Đã xem: Tin đầu tiên").waitFor();
  go = hold("view");
  await p.goBack();
  await heading("Hai loại trà").waitFor();
  assert.equal(await p.locator(".feed").getByText("Tin đầu tiên").count(), 0);
  go();
  await feed("Đã xem: Hai loại trà").waitFor();
  // A hit in rows that came since the last visit is found at the first click.
  await thread("Tin đầu tiên").click();
  await feed("Đã xem: Tin đầu tiên").waitFor();
  for (let i = 0; i < 30; i++) w.row(tea, { type: "user", text: i ? "Dòng thêm " + i : "Giá của trà sen" });
  await p.getByRole("searchbox", { name: "Tìm cuộc trò chuyện" }).fill("trà sen");
  await rail.locator(".hit").click();
  await p.locator(".found", { hasText: "Giá của trà sen" }).waitFor();
  await p.getByRole("searchbox", { name: "Tìm cuộc trò chuyện" }).fill("");

  // Four at most. The page says who stays out before anything is sent.
  await t.fresh();
  await box.fill("@Mây @Bơ @Mochi @Quế @Sen so sánh");
  await p.getByText("Mỗi tin nhắn gửi cho tối đa 4 AI. Các tên sau đó không nhận được tin.").waitFor();
  assert.equal(await p.locator(".composer mark").count(), 4);
  await box.fill("");

  // The keyboard goes back to where a name was changed.
  for (const key of ["Enter", "Escape"]) {
    await t.menu("Tùy chọn · Hai loại trà", "Đổi tên");
    await p.keyboard.press(key);
    await p.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Tùy chọn · Hai loại trà");
  }
  // One Escape closes one layer.
  await t.size(700, 900);
  await button("Mở thanh bên").click();
  await rail.getByRole("button", { name: /^Cài đặt/ }).or(p.locator(".rail").getByRole("button", { name: /^Cài đặt/ })).first().click();
  await t.dialog.waitFor();
  await p.keyboard.press("Escape");
  await t.dialog.waitFor({ state: "detached" });
  await thread("Hai loại trà").waitFor();
  await p.keyboard.press("Escape");
  await thread("Hai loại trà").waitFor({ state: "detached" });
  await t.size(1440, 900);

  // Deleted in another window: what was being written is still there.
  await thread("Hai loại trà").click();
  await box.fill("viết suốt mười phút");
  const other = await t.tab("#work/" + tea + place);
  await other.menu("Tùy chọn cuộc trò chuyện", "Xóa");
  await other.dialog.getByRole("button", { name: "Xóa" }).click();
  await p.getByText("Cuộc trò chuyện này không còn nữa.").waitFor();
  assert.equal(await box.inputValue(), "viết suốt mười phút");
  await other.p.close();
}

await stories({ talk, swift, spared, aside, away, helpers, edit, draft, trouble, files, memory, find });
