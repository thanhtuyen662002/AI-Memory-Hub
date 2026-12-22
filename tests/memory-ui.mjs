// "Ghi nhớ" and "Nhập hội thoại" on the website, the way the owner uses them:
// two open windows, invented exports of three services, and an invented AI that
// shows what it was told. `node tests/memory-ui.mjs notes`, `wishes` or `import` runs one part.
import { chromium } from "playwright-core";
import { AxeBuilder } from "@axe-core/playwright";
import { randomBytes, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { basename, join } from "node:path";
import { tmpdir } from "node:os";
import { crc32, deflateRawSync } from "node:zlib";
import assert from "node:assert/strict";
import { createPortal, digest } from "../enterprise/service.mjs";
import { web } from "../enterprise/http.mjs";
import { rooms } from "../enterprise/rooms.mjs";
import { Engine } from "../server/engine.mjs";
import { choose, fits, themes } from "./ui.mjs";

const origin = "http://127.0.0.1", shop = "Website bán hàng", tea = "Quán trà";

// ---- A Hub with one invented AI

async function world() {
  const dir = mkdtempSync(join(tmpdir(), "finora-memory-")), ticket = randomBytes(32).toString("hex"), asked = [];
  const may = { id: randomUUID(), name: "Mây", agent: "codex", method: "browser", state: "ready", checked: Date.now(), limits: [] };
  const block = (v) => "\n```hub\n" + JSON.stringify(v) + "\n```";
  const engine = new Engine(dir, randomBytes(32).toString("hex"), async (opts, seat, prompt) => {
    assert.equal(basename(opts.home), may.id);
    asked.push(prompt);
    if (prompt.includes("phí giao hàng là 20.000")) return { text: "Đã rõ mức phí giao hàng." + block({ remember: [{ text: "Phí giao hàng là 20.000 đồng.", always: false }] }) };
    return { text: "Câu trả lời số " + asked.length + "." };
  });
  let hub, db, init = false;
  const portal = createPortal(dir, randomBytes(32), (d, k, base) => (db = base, hub = rooms(d, k, base, async (actor, a) => {
    if (!init) init = !engine.scope(actor).save("profiles", [may]);
    try {
      return Response.json(await engine.handle(actor, a));
    } catch (e) {
      return Response.json({ error: e.message }, { status: 400 });
    }
  })));
  portal.bootstrap("chu@example.test", digest(ticket));
  const srv = web(portal, (process.env.HUB_OUT || ".local/enterprise") + "/public", origin);
  srv.listen(0, "127.0.0.1");
  await once(srv, "listening");
  const host = "127.0.0.1:" + srv.address().port;
  srv.prependListener("request", (req) => {
    if (req.headers.host === host) req.headers.host = "127.0.0.1";
    if (req.headers.origin === "http://" + host) req.headers.origin = origin;
  });
  return {
    url: "http://" + host, ticket, asked,
    // What is stored from other apps in a project.
    stored: (project) => hub.room("chu@example.test").hub.log.of(project).filter((e) => e.type === "import"),
    // The website takes ten files a minute. `full`: they are used up.
    files: (full) => full
      ? db.prepare("UPDATE limits SET hits=10, start=? WHERE id LIKE 'imports:%'").run(Date.now())
      : db.prepare("DELETE FROM limits WHERE id LIKE 'imports:%'").run(),
    close() {
      srv.closeAllConnections();
      srv.close();
      portal.close();
      rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
    },
  };
}

// ---- What a person does in one window

function hands(p, w, part) {
  const button = (name, where = p) => where.getByRole("button", { name, exact: true });
  const label = (name) => p.getByLabel(name, { exact: true });
  const text = (value) => p.getByText(value, { exact: true });
  const panel = p.getByRole("complementary", { name: "Ghi nhớ" });
  const notes = panel.getByRole("list", { name: "Ghi nhớ" });
  const note = (value) => notes.getByRole("listitem").filter({ hasText: value });
  const menu = async (value, item) => {
    await button("Tùy chọn ghi nhớ", note(value)).click();
    await p.locator(".popover").getByRole("menuitem", { name: item, exact: true })
      .or(p.locator(".popover").getByRole("menuitemcheckbox", { name: item, exact: true })).click();
  };
  const project = async (name) => {
    await button("Cuộc trò chuyện mới", p.getByRole("complementary", { name: "Dự án và cuộc trò chuyện" })).click();
    await choose(p, "Dự án", name);
    await button("Dự án: " + name).waitFor();
  };
  const shot = async (name) => {
    if (process.env.HUB_SHOTS) await p.screenshot({ path: join(process.env.HUB_SHOTS, "memory-" + part + "-" + name + ".png"), animations: "disabled" });
  };
  return {
    p, button, label, text, panel, notes, note, menu, project, shot,
    async create(name) {
      await p.getByRole("button", { name: /^Dự án: / }).click();
      await button("Dự án mới").click();
      await label("Tên dự án mới").fill(name);
      await button("Tạo").click();
      await button("Dự án: " + name).waitFor();
    },
    // A question in a new conversation, and what the AI was told with it.
    async send(message) {
      const before = w.asked.length;
      await button("Cuộc trò chuyện mới", p.getByRole("complementary", { name: "Dự án và cuộc trò chuyện" })).click();
      await label("Tin nhắn").fill(message);
      await button("Gửi").click();
      await button("Dừng").waitFor({ state: "hidden" });
      await p.locator("article.answer").last().waitFor();
      return w.asked.slice(before).join("\n");
    },
    // The same screen in both themes and narrow, readable for everybody. `part`:
    // what is new here. `open` and `close`: a narrow window shows it only when asked.
    async look(name, part, open, close) {
      await themes(p, async (scheme) => {
        // The colours have to be there before they are measured.
        await p.locator('html[data-theme="' + scheme + '"]').waitFor({ state: "attached" });
        await p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
        const { violations } = await new AxeBuilder({ page: p }).include(part).withTags(["wcag2a", "wcag2aa"]).analyze();
        assert.deepEqual(violations.map((v) => v.id + " " + v.nodes[0].target), [], name + " " + scheme);
        await shot(name + "-" + scheme);
        await p.setViewportSize({ width: 390, height: 844 });
        await open?.();
        await fits(p, name + " 390");
        await shot(name + "-" + scheme + "-390");
        await close?.();
        await p.setViewportSize({ width: 1440, height: 900 });
      });
    },
  };
}

// ---- Invented exports, in the shapes of the real services

function zip(files) {
  const body = [], index = [];
  let at = 0;
  for (const [name, text] of files) {
    const n = Buffer.from(name), data = Buffer.from(text), packed = deflateRawSync(data), head = Buffer.alloc(30), list = Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50, 0);
    list.writeUInt32LE(0x02014b50, 0);
    list.writeUInt16LE(20, 4);
    // Both keep the same fields, two bytes apart.
    for (const [b, o] of [[head, 0], [list, 2]]) {
      b.writeUInt16LE(20, o + 4);
      b.writeUInt16LE(0x800, o + 6);
      b.writeUInt16LE(8, o + 8);
      b.writeUInt32LE(crc32(data), o + 14);
      b.writeUInt32LE(packed.length, o + 18);
      b.writeUInt32LE(data.length, o + 22);
      b.writeUInt16LE(n.length, o + 26);
    }
    list.writeUInt32LE(at, 42);
    body.push(head, n, packed);
    index.push(list, n);
    at += 30 + n.length + packed.length;
  }
  const dir = Buffer.concat(index), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...body, dir, end]);
}
const uid = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
// Three messages each: a question, an answer and a thank you.
const chatgpt = (titles, answer = (t) => "Trả lời về " + t.toLowerCase() + ".") => JSON.stringify(titles.map((title, i) => {
  const time = 1.76e9 + i * 1000, ids = [0, 1, 2, 3].map((k) => uid(i * 10 + k));
  const said = ["", title + "?", answer(title, i), "Cảm ơn về " + title];
  return { title, create_time: time, conversation_id: uid(9e6 + i), current_node: ids[3], mapping: Object.fromEntries(ids.map((id, k) => [id, {
    id, parent: ids[k - 1] || null, children: ids.slice(k + 1, k + 2),
    message: { author: { role: ["system", "user", "assistant", "user"][k] }, create_time: time + k, content: { content_type: "text", parts: [said[k]] } },
  }])) };
}));
const claude = JSON.stringify([["Lịch họp tuần", "Xếp lịch họp giúp mình.\nTừ giờ luôn trả lời bằng tiếng Anh.", "Họp sáng thứ Ba.\n\nQuyết định: Họp nhóm vào sáng thứ Ba hằng tuần."], ["Thư mời khách", "Viết thư mời", "Kính mời anh chị."]].map(([name, ask, answer], i) => ({
  uuid: uid(5000 + i), name, created_at: "2026-10-0" + (i + 1) + "T08:00:00Z",
  chat_messages: [["human", ask], ["assistant", answer]].map(([sender, text], k) => ({
    uuid: uid(6000 + i * 10 + k), sender, text, content: [{ type: "text", text }], created_at: "2026-10-0" + (i + 1) + "T08:0" + k + ":00Z",
    attachments: [], files: i && !k ? [{ file_name: "khach.xlsx" }] : [],
  })),
})));
const gemini = JSON.stringify([["Cách ủ trà đào", "Ủ lạnh tám giờ."], ["Tên cho quán trà", "Trà Gió, Trà Sương."]].map(([title, answer], i) => ({
  header: "Gemini Apps", title, titleUrl: "https://gemini.google.com/app/" + (100 + i), time: "2026-11-0" + (i + 1) + "T09:00:00Z",
  products: ["Gemini Apps"], safeHtmlItem: [{ html: "<p>" + answer + "</p>" }],
})));
const four = ["Đặt tên biến cho giỏ hàng", "Viết mô tả sản phẩm", "So sánh gói giao hàng", "Chính sách đổi trả"];
const file = (name, data) => ({ name, mimeType: "application/octet-stream", buffer: Buffer.from(data) });

// ---- The three parts

const errors = [];
// Two windows in the same project, both with "Ghi nhớ" open.
async function memory(open, name, play) {
  const w = await world(), { a, b } = await open(w, name);
  try {
    await a.create(shop);
    await b.p.goto(w.url);
    await b.label("Tin nhắn").waitFor();
    await b.project(shop);
    for (const x of [a, b]) if (!(await x.panel.isVisible())) await x.button("Mở Ghi nhớ").click();
    await a.text("Chưa có ghi nhớ").waitFor();
    await a.shot("empty");
    await play(w, a, b);
  } catch (e) {
    await a.shot("failed");
    await b.shot("failed");
    throw e;
  } finally {
    w.close();
  }
}

const notes = (open) => memory(open, "notes", async (w, a, b) => {
  const { p } = a;
  // Written in one window, it is in the other without a reload.
  const price = "Giá luôn lưu bằng số nguyên theo đồng.", photo = "Ảnh sản phẩm nằm ở lưu trữ đối tượng.";
  const write = async (x, value, always) => {
    await x.button("Thêm ghi nhớ").click();
    assert(await x.button("Lưu").isDisabled(), "an empty note cannot be kept");
    await x.label("Nội dung cần nhớ").fill(value);
    if (always) await x.p.getByRole("switch", { name: "Luôn áp dụng" }).click();
    await x.button("Lưu").click();
  };
  await write(a, photo);
  await b.note(photo).waitFor();
  assert.equal(await b.note(photo).getByText("Luôn áp dụng").count(), 0);
  await write(a, price, true);
  await b.note(price).getByText("Luôn áp dụng", { exact: true }).waitFor();
  // The keyboard goes on where the form was.
  await a.button("Thêm ghi nhớ").waitFor();
  assert(await a.button("Thêm ghi nhớ").evaluate((e) => e === document.activeElement), "focus after saving");

  // The same again is refused, and what was typed stays, also when the page is loaded again.
  await write(a, "giá luôn lưu bằng số nguyên theo đồng");
  await p.getByText("Điều này đã có trong Ghi nhớ.").waitFor();
  const typed = "Giảm giá tối đa 30 phần trăm.";
  await a.label("Nội dung cần nhớ").fill(typed);
  await p.reload();
  await a.label("Nội dung cần nhớ").waitFor();
  assert.equal(await a.label("Nội dung cần nhớ").inputValue(), typed);
  await a.button("Hủy").click();
  assert.equal(await a.notes.getByRole("listitem").count(), 2);

  // An AI always hears the rule. The other note only when the question is about it.
  let told = await a.send("Viết lời chào khách quen");
  assert(told.includes(price), "a rule goes with every message");
  assert(!told.includes(photo), "a note that does not fit stays out");
  told = await a.send("Ảnh sản phẩm lưu trữ ở đâu?");
  assert(told.includes(price) && told.includes(photo), "a note that fits is told");

  // Changed in the second window.
  const moved = "Ảnh sản phẩm nằm ở máy chủ riêng.";
  await b.menu(photo, "Sửa");
  assert.equal(await b.label("Nội dung cần nhớ").inputValue(), photo);
  await b.label("Nội dung cần nhớ").fill(moved);
  await b.button("Lưu").click();
  await a.note(moved).waitFor();
  assert.equal(await a.note(photo).count(), 0);
  await b.menu(price, "Luôn áp dụng");
  await a.note(price).getByText("Luôn áp dụng").waitFor({ state: "hidden" });
  await a.menu(price, "Luôn áp dụng");
  await b.note(price).getByText("Luôn áp dụng").waitFor();
  await a.look(
    "notes",
    ".panel",
    async () => {
      await a.button("Mở Ghi nhớ").click();
      await a.note(price).waitFor();
    },
    () => a.button("Đóng Ghi nhớ", a.panel).click(),
  );

  // Taken out, back at once, and out again until after a reload.
  await a.menu(price, "Bỏ ghi nhớ");
  await p.getByRole("status").getByText("Đã bỏ ghi nhớ").waitFor();
  await b.note(price).waitFor({ state: "hidden" });
  await a.button("Hoàn tác").click();
  await b.note(price).getByText("Luôn áp dụng").waitFor();
  await a.note(price).waitFor();
  await a.menu(price, "Bỏ ghi nhớ");
  await a.note(price).waitFor({ state: "hidden" });
  assert(!(await a.send("Viết lời cảm ơn khách")).includes(price), "what was taken out is not told");
  await p.reload();
  await a.button("Đã bỏ · 1").click();
  await a.shot("dropped");
  await a.button("Dùng lại").click();
  await a.note(price).getByText("Luôn áp dụng").waitFor();
  await b.note(price).waitFor();
  assert.equal(await a.button("Đã bỏ · 1").count(), 0);
});

const wishes = (open) => memory(open, "wishes", async (w, a, b) => {
  const { p } = a;
  // A plain wish is kept at once. What may be one waits until the owner decides.
  const taste = "Mình thích lời chào ngắn.", decision = "Nghỉ bán vào thứ Hai.", closing = "Quán đóng cửa lúc chín giờ tối.";
  await a.send("Hãy nhớ: quán đóng cửa lúc chín giờ tối.\n" + taste + "\nQuyết định: " + decision);
  await b.note(closing).waitFor();
  await b.button("Gợi ý chưa chọn · 2").waitFor();
  assert.equal(await b.notes.getByRole("listitem").count(), 1);
  // The AI keeps what the owner said, and shows it under its answer.
  const fee = "Phí giao hàng là 20.000 đồng.";
  let told = await a.send("Từ tháng sau phí giao hàng là 20.000 đồng nhé");
  assert(!told.includes("- " + taste), "a suggestion is not followed");
  await p.getByText("Đã ghi nhớ: " + fee).waitFor();
  await b.note(fee).getByText(/^Mây · /).waitFor();
  const waiting = (x) => x.panel.locator(".noteFold").filter({ hasText: "Gợi ý chưa chọn" });
  const hint = (x, value) => waiting(x).getByRole("listitem").filter({ hasText: value });
  await a.button("Gợi ý chưa chọn · 2").click();
  await a.shot("suggested");
  await a.button("Dùng", hint(a, taste)).click();
  await b.note(taste).waitFor();
  await a.button("Bỏ", hint(a, decision)).click();
  await waiting(b).waitFor({ state: "hidden" });
  assert.equal(await b.notes.getByText(decision).count(), 0);
  await a.button("Bỏ", p.locator(".remembered")).click();
  await b.note(fee).waitFor({ state: "hidden" });
  // An answer is kept with its mark, also after its conversation is deleted.
  const answer = p.locator("article.answer").last();
  await a.button("Ghi nhớ", answer).click();
  await b.note("Đã rõ mức phí giao hàng.").waitFor();
  await a.button("Đã ghi nhớ, bấm để bỏ", answer).waitFor();
  const title = await p.locator("h1").innerText();
  const listed = (x) => x.p.getByRole("navigation", { name: "Các cuộc trò chuyện" }).getByRole("button", { name: title, exact: true });
  await listed(b).click();
  await b.p.getByText("Đã rõ mức phí giao hàng.").first().waitFor();
  await a.button("Tùy chọn cuộc trò chuyện").click();
  await p.getByRole("menuitem", { name: "Xóa", exact: true }).click();
  await a.button("Xóa", p.getByRole("alertdialog").or(p.getByRole("dialog"))).click();
  await b.text("Cuộc trò chuyện này không còn nữa.").waitFor();
  await listed(b).waitFor({ state: "hidden" });
  await b.note("Đã rõ mức phí giao hàng.").waitFor();

  // Another project knows nothing of all this, until the owner says so.
  await b.create(tea);
  await b.text("Chưa có ghi nhớ").waitFor();
  await a.menu(closing, "Dùng cho mọi dự án");
  await b.note(closing).getByText("Mọi dự án").waitFor();
  assert.equal(await b.notes.getByRole("listitem").count(), 1);
  told = await b.send("Lời chào ngắn, quán đóng cửa lúc mấy giờ?");
  assert(told.includes(closing) && !told.includes(taste), "another project is told only what is for all");
  await a.menu(closing, "Dùng cho mọi dự án");
  await b.note(closing).waitFor({ state: "hidden" });
});

async function imports(open) {
  const w = await world(), { a } = await open(w, "import");
  const { p } = a;
  try {
    await a.create(tea);
    await a.create(shop);
    const place = p.getByRole("button", { name: /^Thả tệp xuất vào đây/ });
    const settings = async () => {
      await p.evaluate(() => (location.hash = "#settings/import"));
      await place.waitFor();
    };
    const give = async (...files) => {
      const chooser = p.waitForEvent("filechooser");
      await place.click();
      await (await chooser).setFiles(files);
    };
    const good = p.locator(".notice.good"), bad = p.locator(".notice.bad");
    const add = async (project, said) => {
      await a.button("Thêm vào " + project).click();
      await good.getByText(said).waitFor();
    };
    const nothing = (project) => p.getByText("Không có gì mới. Các tin này đã có trong " + project + " hoặc bạn đã xóa chúng trước đây.");
    // The conversations the list of a project shows from other apps.
    const listed = async () => {
      await p.evaluate(() => (location.hash = "#work"));
      const head = p.getByRole("button", { name: /^Từ ứng dụng khác/ });
      await p.getByRole("navigation", { name: "Các cuộc trò chuyện" }).waitFor();
      return { head, open: async () => (await head.getAttribute("aria-expanded")) === "true" || head.click() };
    };

    // ChatGPT: what is in it, stored once.
    await settings();
    const gpt = file("chatgpt.zip", zip([["user.json", "{}"], ["conversations.json", chatgpt(four)], ["chat.html", "<html></html>"]]));
    await give(gpt);
    await a.text("4 cuộc trò chuyện từ ChatGPT").waitFor();
    await a.text("12 tin nhắn, tất cả đều mới.").waitFor();
    assert.equal(w.stored(shop).length, 0, "nothing is stored before the owner says so");
    await a.look("found", "dialog[open]");
    // Not wanted after all.
    await a.button("Hủy").click();
    await place.waitFor();
    assert.equal(w.stored(shop).length, 0);
    await give(gpt);
    await add(shop, "Đã thêm 4 cuộc trò chuyện vào " + shop + ".");
    assert.equal(w.stored(shop).length, 12);
    await give(gpt);
    await nothing(shop).waitFor();
    assert.equal(await a.button("Thêm vào " + shop).count(), 0);
    await a.shot("again");
    // A later export brings the old ones again. Only the new messages come in,
    // and what cannot be read is named.
    await a.button("Chọn tệp khác").click();
    const more = chatgpt([...four, "Quà tặng kèm", "Bản dán rất dài"], (t) => (t.startsWith("Bản dán") ? "x".repeat(1e6) : "Trả lời về " + t.toLowerCase() + "."));
    await give(file("chatgpt-moi.zip", zip([["conversations-000.json", more], ["conversations-001.json", "{ hỏng"]])));
    await a.text("17 tin nhắn, 5 tin mới.").waitFor();
    await a.button("Không đọc được 2 mục").click();
    await a.text("conversations-001.json").waitFor();
    await a.text("1 tin nhắn dài hơn một triệu ký tự").waitFor();
    await add(shop, "Đã thêm 5 tin mới vào " + shop + ".");
    assert.equal(w.stored(shop).length, 17);

    // Claude and Gemini, also both at once. The page says what stays behind.
    await give(file("claude.zip", zip([["conversations.json", claude], ["users.json", "[]"]])));
    await a.text("2 cuộc trò chuyện từ Claude").waitFor();
    await a.text("4 tin nhắn, tất cả đều mới. 1 tệp đính kèm không đi cùng, Hub chỉ lưu phần chữ.").waitFor();
    await add(shop, "Đã thêm 2 cuộc trò chuyện vào " + shop + ".");
    const takeout = file("takeout.zip", zip([["Takeout/My Activity/Gemini Apps/My Activity.json", gemini]]));
    await give(takeout);
    await a.text("2 cuộc trò chuyện từ Gemini").waitFor();
    await add(shop, "Đã thêm 2 cuộc trò chuyện vào " + shop + ".");
    w.files();
    await give(takeout, file("claude.json", claude));
    await a.text("4 cuộc trò chuyện từ Gemini, Claude").waitFor();
    await nothing(shop).waitFor();
    assert.equal(w.stored(shop).length, 25);

    // They are in the list, can be read and found.
    const list = await listed();
    await a.button("Từ ứng dụng khác · 10").waitFor();
    await list.open();
    await a.button("Cách ủ trà đào").click();
    await a.text("Ủ lạnh tám giờ.").waitFor();
    await a.look("read", "main");
    await a.label("Tìm cuộc trò chuyện").fill("sáng thứ Ba");
    await p.getByRole("button", { name: /^Lịch họp tuần/ }).click();
    await p.getByRole("article").getByText(/^Họp sáng thứ Ba/).waitFor();
    await a.label("Tìm cuộc trò chuyện").fill("");
    // An old wish to another service is no rule here. It waits like any suggestion.
    if (!(await a.panel.isVisible())) await a.button("Mở Ghi nhớ").click();
    await a.button("Gợi ý chưa chọn · 2").waitFor();
    await a.text("Chưa có ghi nhớ").waitFor();
    const told = await a.send("Chào bạn");
    assert(!told.includes("trả lời bằng tiếng Anh"), "an imported wish is not followed");

    // Files that cannot be used say why, and nothing is stored.
    await settings();
    for (const [f, says] of [
      [file("cat.zip", gpt.buffer.subarray(0, 400)), "Đây không phải tệp ZIP đầy đủ."],
      [file("hong.zip", zip([["conversations.json", "{ hỏng"]])), "Không tìm thấy cuộc trò chuyện trong tệp này."],
      [file("la.zip", zip([["anh.png", "x"]])), "Không tìm thấy cuộc trò chuyện trong tệp ZIP này."],
      [file("hong.json", chatgpt(four).slice(0, 900)), "Không tìm thấy cuộc trò chuyện trong tệp này."],
      [file("takeout.zip", zip([["Takeout/My Activity/Gemini Apps/My Activity.html", "<html><title>Gemini</title></html>"]])), /ở dạng HTML\. Hãy xuất lại và chọn định dạng JSON/],
    ]) {
      await give(f);
      await bad.getByText(says).waitFor();
      assert(await place.isVisible(), "another file can be chosen at once");
    }
    await a.shot("broken");
    assert.equal(w.stored(shop).length, 25);

    // The wrong project: taken back, for good here, and still welcome elsewhere.
    w.files();
    const lost = file("nham.zip", zip([["conversations.json", chatgpt(["Món mới mùa hè", "Bảng giá trà sữa"]).replaceAll("00000000-0000-4000-8000-0", "00000000-0000-4000-8000-7")]]));
    await give(lost);
    await add(shop, "Đã thêm 2 cuộc trò chuyện vào " + shop + ".");
    await a.button("Hoàn tác").click();
    const question = p.getByRole("alertdialog").or(p.getByRole("dialog", { name: "Bỏ 2 cuộc trò chuyện vừa nhập?" }));
    await question.getByText("Bỏ 2 cuộc trò chuyện vừa nhập?").waitFor();
    await a.shot("undo");
    await a.button("Hủy", question).click();
    assert.equal(w.stored(shop).length, 31, "asked first");
    await a.button("Hoàn tác").click();
    await a.button("Bỏ 2 cuộc").click();
    await a.text("Đã bỏ 2 cuộc trò chuyện khỏi " + shop + ".").waitFor();
    await good.filter({ hasText: "Đã thêm" }).waitFor({ state: "hidden" });
    assert.equal(w.stored(shop).length, 25, "only what this file brought is gone");
    await listed();
    await a.button("Từ ứng dụng khác · 10").waitFor();
    await settings();
    await give(lost);
    await nothing(shop).waitFor();
    await choose(p, "Dự án nhận", tea);
    await a.text("6 tin nhắn, tất cả đều mới.").waitFor();
    // The answer gets lost on the way, so the page asks a second time. It still knows what came in.
    let dropped = 0;
    await p.route("**/v1", async (route) => {
      const { data } = JSON.parse(route.request().postData() || "{}");
      if (data?.op !== "import" || dropped++) return route.continue();
      await route.fetch();
      return route.abort();
    });
    await add(tea, "Đã thêm 2 cuộc trò chuyện vào " + tea + ".");
    await a.button("Hoàn tác").waitFor();
    await p.unroute("**/v1");
    assert(dropped > 1);
    assert.deepEqual([w.stored(shop).length, w.stored(tea).length], [25, 6]);

    // A very long file goes in several requests. The line breaks in the middle.
    w.files();
    const many = Array.from({ length: 700 }, (_, i) => "Chuyện dài " + (i + 1)), words = "nội dung minh họa ".repeat(430);
    const big = file("rat-dai.zip", zip([["conversations.json", chatgpt(many, (t, i) => i + " " + words)]]));
    await give(big);
    await p.getByText(/^\d\/2 phần/).waitFor();
    await a.text("2.100 tin nhắn, tất cả đều mới.").waitFor({ timeout: 20000 });
    let sent = 0;
    await p.route("**/v1", (route) => {
      const { data } = JSON.parse(route.request().postData() || "{}");
      return data?.op === "import" && ++sent > 1 ? route.abort() : route.continue();
    });
    await a.button("Thêm vào " + tea).click();
    await bad.getByText(/^Đã thêm 1\/2 phần\./).waitFor({ timeout: 20000 });
    await a.shot("cut");
    // What is in cannot be taken back from another project.
    assert(await a.p.getByRole("combobox", { name: "Dự án nhận" }).isDisabled());
    const half = w.stored(tea).length;
    assert(half > 6 && half < 2106, "one part is in");
    await p.unroute("**/v1");
    // Used up for this minute, it waits by itself instead of failing. Ten seconds
    // are shorter here.
    w.files(true);
    await p.evaluate(() => {
      const real = window.setTimeout;
      window.setTimeout = (job, ms, ...rest) => real(job, ms === 10000 ? 700 : ms, ...rest);
    });
    await a.button("Thêm tiếp").click();
    await p.getByText("1/2 phần, đang chờ gửi tiếp").waitFor();
    await a.shot("waits");
    w.files();
    await good.getByText("Đã thêm 700 cuộc trò chuyện vào " + tea + ".").waitFor({ timeout: 20000 });
    assert.equal(w.stored(tea).length, 2106, "all of it, once");
    // More than one request can take away.
    await a.button("Hoàn tác").click();
    await a.button("Bỏ 700 cuộc").click();
    await a.text("Đã bỏ 700 cuộc trò chuyện khỏi " + tea + ".").waitFor({ timeout: 20000 });
    assert.equal(w.stored(tea).length, 6);

    // The owner leaves while it is added. Choosing the file again brings the rest.
    w.files();
    await choose(p, "Dự án nhận", shop);
    await give(big);
    await a.text("2.100 tin nhắn, tất cả đều mới.").waitFor({ timeout: 20000 });
    const held = Promise.withResolvers();
    sent = 0;
    await p.route("**/v1", (route) => {
      const { data } = JSON.parse(route.request().postData() || "{}");
      // The second part never arrives.
      if (data?.op !== "import" || ++sent < 2) return route.continue();
      return held.promise.then(() => route.abort()).catch(() => {});
    });
    await a.button("Thêm vào " + shop).click();
    await p.getByText("1/2 phần", { exact: true }).waitFor();
    await p.reload();
    held.resolve();
    await p.unroute("**/v1");
    await place.waitFor();
    const rest = 2125 - w.stored(shop).length;
    assert(rest > 0 && rest < 2100);
    w.files();
    await give(big);
    await p.getByText("2.100 tin nhắn, " + rest.toLocaleString("vi-VN") + " tin mới.").waitFor({ timeout: 20000 });
    await a.button("Thêm vào " + shop).click();
    await good.getByText("tin mới vào " + shop).waitFor({ timeout: 20000 });
    assert.equal(w.stored(shop).length, 2125);
  } catch (e) {
    await a.shot("failed");
    throw e;
  } finally {
    w.close();
  }
}

let browser;
async function open(w, part) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light", reducedMotion: "reduce" });
  await context.route((url) => url.hostname !== "127.0.0.1", (route) => route.abort());
  const window = async (name) => {
    const p = await context.newPage();
    p.setDefaultTimeout(9000);
    p.on("pageerror", (e) => errors.push(part + " " + e.message));
    return hands(p, w, part + name);
  };
  const a = await window("");
  await a.p.goto(w.url + "/#invite=" + w.ticket);
  await a.label("Mật khẩu").fill("Sample-password-2026!");
  await a.label("Nhập lại mật khẩu").fill("Sample-password-2026!");
  await a.text("Ghi nhớ đăng nhập trên máy này").click();
  await a.p.getByRole("button", { name: /^Kích hoạt/ }).click();
  await a.label("Tin nhắn").waitFor();
  return { a, b: part !== "import" ? await window("-second") : undefined };
}
const parts = { import: imports, notes, wishes }, only = process.argv[2];
if (only) {
  const server = await chromium.launchServer({ channel: "msedge" });
  browser = await chromium.connect(server.wsEndpoint());
  try {
    await parts[only](open);
    assert.deepEqual(errors, []);
    console.log("PASS Edge · " + { notes: "ghi nhớ ở hai cửa sổ", wishes: "gợi ý và điều AI ghi nhớ", import: "nhập hội thoại" }[only]);
  } finally {
    if (errors.length) console.log(errors);
    // An orderly end takes Edge up to a minute on a busy PC. Nobody needs it here.
    await server.kill();
  }
} else {
  // Each has a Hub and a browser of its own. Two at a time.
  const rest = Object.keys(parts);
  await Promise.all([0, 1].map(async () => {
    for (let name; (name = rest.shift()); ) {
      const [code] = await once(spawn(process.execPath, [import.meta.filename, name], { stdio: "inherit", windowsHide: true }), "exit");
      if (code) process.exitCode = 1;
    }
  }));
}
