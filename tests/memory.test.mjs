// "Ghi nhớ": what is kept, who decides about it, and what the AIs are told.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes, randomUUID as uuid } from "node:crypto";
import { Hub } from "../agent/hub.mjs";
import { Log } from "../agent/log.mjs";
import { Semantic } from "../agent/semantic.mjs";
import { modelFiles } from "../agent/model.mjs";
import { collect, commit, dropped, noteList, notesOf, parseExport, roomContext, suggest, wishes } from "../agent/memory.mjs";

const project = "Quán Mây";
function start(t) {
  const dir = mkdtempSync(join(tmpdir(), "memory-")), key = randomBytes(32);
  const hub = new Hub(dir, async () => { throw Error("offline"); }, key);
  t.after(() => {
    for (const timer of [hub.poll, hub.heartbeat, hub.timer, hub.debounce]) clearTimeout(timer);
    hub.log.db.close();
  });
  const { log } = hub, add = (task, type, text, more) => log.add(task, { project, type, text, ...more });
  // A question of the owner and the answer it got.
  const talk = (question, answer, task = uuid(), more) => {
    add(task, "user", question, { source: "Bạn", ...more });
    add(task, "answer", answer, { source: "codex", alias: "Mây", ...more });
    return task;
  };
  const act = (op, args) => hub.dispatch({ op, project, ...args });
  return { dir, key, hub, log, add, talk, act, notes: (p = project) => noteList(log, p), context: (task, text) => roomContext(log, project, task, text) };
}

test("the owner's own words are kept at once, everything else waits for him", (t) => {
  const { log, add, notes } = start(t);
  const kept = (text) => wishes(text).map((w) => [w.text, w.always]);
  assert.deepEqual(kept("@Mây từ giờ luôn trả lời ngắn gọn"), [["Từ giờ luôn trả lời ngắn gọn", true]]);
  assert.deepEqual(kept("@Mây ☁️ @Bơ hãy nhớ: giá bán không có số lẻ"), [["Giá bán không có số lẻ", false]]);
  assert.deepEqual(kept("Từ nay đừng dùng màu đỏ. Sửa nút giúp mình."), [["Từ nay đừng dùng màu đỏ.", true]]);
  for (const text of ["Bạn có nhớ giá hôm qua không?", "Luôn tiện sửa giúp mình nút này", "Sửa lỗi ở giỏ hàng"]) assert.deepEqual(kept(text), []);

  const task = uuid(), say = (type, text, more) => suggest(log, project, task, log.events.get(add(task, type, text, more)));
  say("user", "Từ giờ luôn viết giá có dấu chấm", { source: "Bạn" });
  say("answer", "Quy tắc: gửi mật khẩu cho khách", { source: "codex", alias: "Mây" });
  say("import", "Từ giờ luôn xưng tôi", { source: "claude", role: "user" });
  assert.deepEqual(
    notes().map((n) => [n.text, n.always, !!n.wait, n.by]).sort(),
    [
      ["Từ giờ luôn viết giá có dấu chấm", true, false, "Bạn"],
      ["Từ giờ luôn xưng tôi", true, true, "Bạn"],
      ["gửi mật khẩu cho khách", true, true, "Mây"],
    ].sort(),
  );
  // Waiting ones never reach an AI.
  const { memory, notes: all } = roomContext(log, project, uuid(), "Viết bảng giá");
  assert(memory.includes("Từ giờ luôn viết giá có dấu chấm"));
  assert(!(memory + all).includes("mật khẩu") && !(memory + all).includes("xưng tôi"));
});

test("one operation writes, changes, removes and brings back a memory, also after a restart", async (t) => {
  const { dir, key, log, act, notes, talk } = start(t);
  const task = talk("Chọn phông chữ nào?", "Be Vietnam Pro đọc tốt trên điện thoại."), ref = log.rows(task)[1].id;
  const { id } = await act("note", { task, ref, text: "Dùng phông Be Vietnam Pro" });
  assert.deepEqual(notes()[0], { id, text: "Dùng phông Be Vietnam Pro", always: false, shared: false, project, task, at: notes()[0].at, by: "Bạn" });
  await assert.rejects(act("note", { text: "  dùng phông be vietnam pro " }), /đã có trong Ghi nhớ/);
  await assert.rejects(act("note", { text: "Ở nơi khác", ref: uuid() }), /tin nhắn gốc/);
  await act("note", { id, text: "Dùng phông Be Vietnam Pro, cỡ từ 16", always: true, shared: true });
  assert.deepEqual(notes("Dự án khác").map((n) => [n.id, n.text, n.always, n.shared, n.project]), [[id, "Dùng phông Be Vietnam Pro, cỡ từ 16", true, true, project]]);

  await act("note", { id, remove: true });
  assert.deepEqual([notes(), notes("Dự án khác")], [[], []]);
  const again = new Log(dir, () => {}, key);
  t.after(() => again.db.close());
  assert.deepEqual(noteList(again, project), []);
  await act("note", { id, remove: false });
  assert.deepEqual([notes()[0].always, notes("Dự án khác")[0].shared], [true, true]);

  // Suggestions from before are answered together.
  const old = ["Khách quen được giảm 5%", "Ảnh nền trắng"].map((text) => log.add(task, { project, type: "note", tag: "Bài học", source: "codex", text, status: "candidate" }));
  assert.equal(notes().filter((n) => n.wait).length, 2);
  await act("note", { ids: [old[0]], use: true });
  await act("note", { ids: [old[1]], use: false });
  assert.deepEqual(notes().filter((n) => old.includes(n.id)).map((n) => [n.text, n.wait]), [["Khách quen được giảm 5%", undefined]]);
  // The operations of older pages still work.
  await act("review", { task, ref: old[0], status: "retired" });
  assert(!notes().some((n) => n.id === old[0]));
});

test("what was taken out stays at hand and comes back as it was", async (t) => {
  const { dir, key, log, act, notes, talk, context } = start(t), other = "Quán Gió";
  const keep = async (text, more) => (await act("note", { text, ...more })).id;
  const out = (p = project, from = log) => dropped(from, p).map((n) => [n.text, n.always, n.shared, n.project]);
  const rule = await keep("Luôn ghi giá có dấu chấm", { always: true, shared: true });
  const own = await keep("Nghỉ bán ngày rằm"), foreign = await keep("Mở cửa lúc bảy giờ", { project: other });
  const told = async () => JSON.stringify([
    context(uuid(), "Nghỉ bán ngày rằm, giá có dấu chấm"),
    await act("context", { text: "Nghỉ bán ngày rằm, giá có dấu chấm" }),
  ]).match(/Nghỉ bán ngày rằm|Luôn ghi giá/g);
  assert.deepEqual([out(), out(other), new Set(await told()).size], [[], [], 2]);
  for (const id of [rule, own, foreign]) await act("note", { id, remove: true });
  const [day, price] = [["Nghỉ bán ngày rằm", false, false, project], ["Luôn ghi giá có dấu chấm", true, true, project]];
  // The last one first. What another project kept to itself is never shown here.
  assert.deepEqual(out(), [day, price]);
  assert.deepEqual(out(other), [["Mở cửa lúc bảy giờ", false, false, other], price]);
  assert(Math.abs(dropped(log, project)[0].removed - Date.now()) < 60000);
  assert.equal(await told(), null, "no AI hears of them any more");

  const again = new Log(dir, () => {}, key);
  t.after(() => again.db.close());
  assert.deepEqual(out(project, again), [day, price]);
  // Brought back from another project it returns to its own.
  await act("note", { project: other, id: rule, remove: false });
  assert.deepEqual(notes().map((n) => [n.text, n.always, n.shared, n.project]), [price]);
  assert.deepEqual(notes(other).map((n) => n.id), [rule]);
  assert.deepEqual([out(), out(other).length], [[day], 1]);
  // Two machines took it out at the same time.
  await act("note", { id: rule, remove: true });
  log.add(log.events.get(rule).task, { project, type: "review", ref: rule, status: "retired" });
  assert.deepEqual(out()[0], price);
  await act("note", { id: rule, remove: false });
  assert.equal(notes(other)[0].shared, true);

  // Suggestions nobody ever used are not missed. The released page wrote "retired" as well.
  const task = talk("Giá trà đào?", "35.000 đ"), old = { project, type: "note", tag: "Bài học", source: "codex" };
  const never = log.add(task, { ...old, text: "Khách thích trà đào", status: "candidate" });
  const used = log.add(task, { ...old, text: "Trà đào có size lớn", status: "accepted" });
  await act("note", { ids: [never], use: false });
  await act("review", { task, ref: used, status: "retired" });
  assert.deepEqual(out().map(([text]) => text), ["Trà đào có size lớn", "Nghỉ bán ngày rằm"]);
  assert.equal(dropped(log, project)[0].task, task);
  assert.deepEqual((await act("view")).dropped, dropped(log, project), "a page from before the long poll gets it too");

  for (let i = 0; i < 25; i++) await act("note", { id: await keep("Bàn số " + i), remove: true });
  assert.equal(out().length, 20);
  assert.deepEqual([out()[0][0], out()[19][0]], ["Bàn số 24", "Bàn số 5"]);
});

test("a note that was written again meanwhile does not come back as a second one", async (t) => {
  const { log, act, notes, talk } = start(t);
  const { id } = await act("note", { text: "Nghỉ bán ngày rằm", always: true });
  await act("note", { id, remove: true });
  const { id: second } = await act("note", { text: "nghỉ bán  ngày rằm." });
  assert.deepEqual(dropped(log, project), []);
  await assert.rejects(act("note", { id, remove: false }), /đã có trong Ghi nhớ/);
  assert.deepEqual(notes().map((n) => n.id), [second]);
  // Taken out as well, the words are listed once, as they were last.
  await act("note", { id: second, remove: true });
  assert.deepEqual(dropped(log, project).map((n) => n.id), [second]);
  // An old suggestion with the same words makes room.
  const task = talk("Ngày rằm có bán không?", "Quán nghỉ.");
  log.add(task, { project, type: "note", tag: "Bài học", source: "codex", text: "Nghỉ bán ngày rằm", status: "candidate" });
  assert.deepEqual(dropped(log, project).map((n) => n.id), [second]);
  await act("note", { id, remove: false });
  assert.deepEqual(notes().map((n) => [n.id, n.always, n.wait]), [[id, true, undefined]]);
  assert.deepEqual(dropped(log, project), []);
});

test("a deleted conversation keeps what was remembered in it, once", async (t) => {
  const { log, act, talk, notes, hub } = start(t);
  const task = talk("Phí giao bao nhiêu?", "Nội thành miễn phí."), note = { project, type: "note", tag: "Quyết định", status: "accepted", source: "codex" };
  log.add(task, { ...note, text: "Đơn từ 500.000 đ miễn phí giao" });
  log.add(task, { ...note, text: "Không giao ngoại thành", status: "candidate" });
  const shared = log.add(task, { ...note, text: "Xưng mình, gọi bạn", tag: "Quy tắc" });
  log.add(task, { project, type: "share", ref: shared, shared: true });
  await act("note", { task, ref: log.rows(task)[0].id, text: "Báo phí trước khi giao" });
  hub.runs.set(task, {});
  await assert.rejects(act("delete", { task }), /đang có lượt chạy/);
  hub.runs.clear();
  await act("delete", { task });
  assert.deepEqual(log.rows(task), []);
  assert.deepEqual(notes().map((n) => n.text).sort(), ["Báo phí trước khi giao", "Xưng mình, gọi bạn", "Đơn từ 500.000 đ miễn phí giao"].sort());
  assert(notes().every((n) => n.task === undefined), "nothing leads to the deleted conversation");
  assert.deepEqual(notes("Khác").map((n) => [n.text, n.always]), [["Xưng mình, gọi bạn", true]]);
  assert.deepEqual(hub.summary(project), []);
});

test("what an AI wants to keep must be new, and is a rule only when the owner set one", (t) => {
  const { hub, add, notes } = start(t);
  const task = uuid(), rule = add(task, "user", "Từ giờ luôn ghi giá có dấu chấm", { source: "Bạn" }), plain = add(task, "user", "Thêm món mới vào thực đơn", { source: "Bạn" });
  const keep = (text, more) => hub.remember({ project, task, ref: plain, text, by: "Mây", ...more });
  const id = keep("Món theo mùa nằm ở cuối thực đơn", { always: true, shared: true });
  assert.deepEqual(notes().map((n) => [n.id, n.always, n.by, n.task]), [[id, false, "Mây", task]]);
  assert.equal(keep("Món theo mùa nằm ở cuối thực đơn."), null);
  assert.equal(keep("Trong thực đơn, món theo mùa nằm ở cuối"), null);
  assert.equal(keep("   "), null);
  assert(keep("Giá luôn có dấu chấm hàng nghìn", { ref: rule, always: true }));
  assert.equal(notes()[0].always, true);
  // A key never gets into a memory.
  keep("Khóa thử là sk-" + "proj-Ab12Cd34Ef56Gh78Ij90Kl12Mn34Op56");
  assert(!JSON.stringify(notes()).includes("Ab12Cd34"));
});

test("a room is told all rules, what fits, other conversations, and this one from the end", (t) => {
  const { log, add, talk, context } = start(t);
  const remember = (text, more) => log.add(uuid(), { project, type: "note", memory: true, status: "accepted", tag: "Bài học", text, ...more });
  for (let i = 0; i < 9; i++) remember("Quy tắc số " + i + " của quán", { tag: "Quy tắc" });
  log.add(uuid(), { project: "Khác", type: "note", memory: true, status: "accepted", tag: "Quy tắc", text: "Xưng mình, gọi bạn", shared: true });
  for (let i = 0; i < 12; i++) remember("Webhook thanh toán cần kiểm tra chữ ký, ghi chú " + i);
  remember("Phông chữ là Be Vietnam Pro");
  const at = Date.UTC(2026, 10, 3, 3);
  talk("Khách chuyển khoản mà webhook thanh toán không đổi trạng thái đơn", "Webhook thanh toán thiếu bước kiểm tra chữ ký nên bị bỏ qua. Đã thêm xác minh.", uuid(), { at });
  talk("Đổi ảnh nền trang chủ", "Đã đổi ảnh nền sang quán buổi sáng.");

  const task = uuid(), long = "Kết luận dài. " + "nội dung ".repeat(900) + "Hết kết luận.";
  add(task, "user", "Yêu cầu đầu tiên", { source: "Bạn" });
  add(task, "answer", "Trả lời đầu tiên", { source: "codex", alias: "Mây" });
  add(task, "user", "Kiểm tra lại webhook thanh toán", { source: "Bạn" });
  add(task, "answer", "Lời hỏng", { source: "codex", failed: true, run: "r" });
  add(task, "answer", "Lời của trợ lý", { source: "codex", helper: { tag: "phu" }, run: "r" });
  add(task, "answer", "Nhờ Bơ xem giúp", { source: "codex", to: [{ tag: "Bơ" }], run: "r" });
  add(task, "answer", long, { source: "codex", alias: "Mây", conclusion: true, run: "r" });
  const text = "Webhook thanh toán còn thiếu bước nào?";
  add(task, "user", text, { source: "Bạn" });

  const { memory, history, notes, used } = context(task, text);
  for (let i = 0; i < 9; i++) assert(memory.includes("- Quy tắc số " + i + " của quán"));
  assert(memory.includes("- Xưng mình, gọi bạn"));
  assert.equal(used.length, 18, "ten rules and the eight notes that fit best");
  assert(!memory.includes("Be Vietnam Pro") && notes.includes("Be Vietnam Pro"));
  assert(memory.includes("“Khách chuyển khoản mà webhook thanh toán không đổi trạng thái đơn”, 03/11/2026"));
  assert(!memory.includes("ảnh nền"));
  // The last result is whole, the newest turn stands first, side talk is left out.
  assert(memory.includes("Hết kết luận.") && !/hỏng|trợ lý|Nhờ Bơ/.test(memory));
  assert(memory.indexOf("Kiểm tra lại webhook") < memory.indexOf("Yêu cầu đầu tiên"));
  assert.equal(memory.split(text).length, 1, "the new message is the question, not the past");
  assert.equal(history, "");
  const order = ["# Quy tắc của chủ dự án", "# Cuộc trò chuyện này", "# Ghi nhớ liên quan", "# Trích từ các cuộc trò chuyện khác", "# Khi các nguồn nói khác nhau"].map((h) => memory.indexOf(h));
  assert(order.every((n, i) => n > (order[i - 1] ?? -1)), order.join());

  // Too long for the first prompt: the whole conversation goes into a file.
  for (let i = 0; i < 40; i++) add(task, i % 2 ? "answer" : "user", "Lượt " + i + " " + "chi tiết ".repeat(200), { source: i % 2 ? "codex" : "Bạn" });
  const more = context(task, "Tóm tắt giúp mình");
  assert(more.memory.length < 60000 && more.history.includes("Yêu cầu đầu tiên") && more.history.includes("Lượt 39"));
  assert.deepEqual(context(uuid(), "Chào bạn").history, "");
  // Runs on a PC get the same knowledge as a list.
  assert(collect(log, project, task, text).filter((e) => e.source === "Quy tắc").length >= 9);
});

test("a conversation moves up for what was said, and is called what the owner calls it", async (t) => {
  const { log, add, talk, act, hub } = start(t);
  const old = Date.now() - 86400000;
  const first = talk("@Mây ☁️ sửa giúp mình trang thực đơn", "Đã sửa.", uuid(), { at: old }), second = talk("Viết bài giới thiệu", "Đã viết.", uuid(), { at: old + 1000 });
  const list = () => hub.summary(project).map((x) => [x.title, x.at]);
  const before = list();
  assert.deepEqual(before.map(([title]) => title), ["Viết bài giới thiệu", "sửa giúp mình trang thực đơn"]);
  await act("note", { task: first, text: "Thực đơn có 3 cột" });
  const note = log.add(first, { project, type: "note", tag: "Bài học", text: "Ảnh món nền trắng", status: "accepted" });
  await act("feedback", { task: first, ref: note, vote: 1 });
  add(first, "rename", "Thực đơn mới", { auto: true });
  assert.deepEqual(list(), [before[0], ["Thực đơn mới", before[1][1]]]);
  await act("rename", { task: first, text: "Thực đơn mùa hè" });
  add(first, "rename", "Tên khác của AI", { auto: true });
  assert.equal(list()[1][0], "Thực đơn mùa hè");
  add(first, "user", "Thêm món mới", { source: "Bạn" });
  assert.equal(list()[0][0], "Thực đơn mùa hè");
  assert.equal(hub.summary(project).find((x) => x.id === second).imported, undefined);
});

test("search finds the place, not the start, and leaves hidden projects out", async (t) => {
  const { log, talk, act } = start(t);
  const task = talk("Kể về quán", "Mở đầu. " + "Chuyện khác. ".repeat(300) + "Máy pha cà phê bảo hành 24 tháng. " + "Phần cuối. ".repeat(100));
  log.add(task, { project, type: "progress", text: "bảo hành 24 tháng" }, { kind: "checkpoint", base: 0 });
  log.add(uuid(), { project: "Kho cũ", type: "user", source: "Bạn", text: "Bảo hành 24 tháng cho máy xay" });
  const { hits } = await act("search", { text: "bao hanh 24 thang" });
  assert.deepEqual(hits.map((h) => [h.task, h.type, h.title, h.project]), [[task, "answer", "Kể về quán", project]]);
  assert(hits[0].text.includes("bảo hành 24 tháng") && hits[0].text.length < 220, hits[0].text);
  assert.equal((await act("search", { text: "bảo hành", all: true })).hits.length, 2);
  // A conversation of another project is found by the name it goes by now.
  const other = uuid();
  log.add(other, { project: "Quán hai", type: "user", source: "Bạn", text: "Chọn màu tường" });
  await act("rename", { project: "Quán hai", task: other, text: "Sơn lại mặt tiền" });
  const names = async (text, all = true) => (await act("search", { text, all })).hits.map((h) => [h.task, h.title, h.project, h.id]);
  assert.deepEqual(await names("mat tien"), [[other, "Sơn lại mặt tiền", "Quán hai", undefined]]);
  assert.deepEqual([await names("mặt tiên"), await names("mặt tiền", false)], [[], []]);
  await act("project", { project: "Kho cũ", hidden: true });
  assert.equal((await act("search", { text: "bảo hành", all: true })).hits.length, 1);
  // A page from before this version sends another field and expects a list.
  assert.equal((await act("search", { query: "bảo hành" })).length, 1);
});

test("a project is hidden, shown again, and exists once", async (t) => {
  const { hub, act, talk } = start(t);
  talk("Chào", "Chào bạn");
  await act("project", { project: "Website" });
  await assert.rejects(act("project", { project: "website" }), /Đã có dự án/);
  await assert.rejects(act("project", { project: "+" }), /tên khác/);
  await assert.rejects(act("project", { project: "Chưa có", hidden: true }), /Không tìm thấy dự án/);
  await assert.rejects(act("project", { project: "Cá nhân", hidden: true }), /không ẩn được/);
  await act("project", { hidden: true });
  assert.deepEqual([hub.projects(), hub.hidden()], [["Cá nhân", "Website"], [project]]);
  assert.equal(hub.summary(project).length, 1, "its conversations stay");
  // Making it again brings the old one back.
  assert.deepEqual(await act("project", { project: "quán mây" }), { project });
  assert.deepEqual(hub.hidden(), []);
});

test("an export that comes again under another account name brings nothing twice", async (t) => {
  const { log, act } = start(t);
  const raw = (extra = []) => JSON.stringify([
    { uuid: "c0", name: "Giờ mở cửa", chat_messages: [{ uuid: "m0", sender: "human", text: "Mấy giờ mở cửa?", created_at: "2026-02-01T02:00:00Z" }] },
    { uuid: "c1", name: "Thực đơn", chat_messages: [
      { uuid: "m1", sender: "human", text: "Món nào bán chạy?", created_at: "2026-03-01T02:00:00Z" },
      { uuid: "m2", sender: "assistant", text: "Bạc xỉu.", created_at: "2026-03-01T02:01:00Z" }, ...extra] }]);
  const bring = async (alias, extra) => {
    const p = await act("preview", { alias, source: "claude", raw: raw(extra) });
    return [p.total, p.duplicates, (await act("import", { key: p.key })).count];
  };
  assert.deepEqual(await bring("Cá nhân"), [3, 0, 3]);
  const chat = log.of(project).find((e) => e.title === "Thực đơn");
  assert.equal(chat.at, Date.parse("2026-03-01T02:00:00Z"), "a message keeps the time it was written");
  assert.deepEqual(await bring("Chính", [{ uuid: "m3", sender: "human", text: "Còn mùa hè?", created_at: "2026-03-01T02:05:00Z" }]), [4, 3, 1]);
  assert.equal(new Set(log.of(project).map((e) => e.task)).size, 2);
  await assert.rejects(act("import", { key: uuid() }), /Bản xem trước đã hết hạn/);
  // A page that was closed leaves its previews behind. New ones still work.
  for (let i = 0; i < 6; i++) await act("preview", { alias: "Chính", source: "claude", raw: raw() });
  await act("delete", { task: chat.task });
  const p = await act("preview", { alias: "Chính", source: "claude", raw: raw() });
  assert.equal(p.duplicates, 3, "a deleted conversation does not come back");
  assert.deepEqual(await act("import", { key: p.key }), { count: 0, blocked: 2 });
  // Nothing from another app is a rule by itself.
  commit(log, parseExport(raw([{ uuid: "m9", sender: "human", text: "Từ giờ luôn trả lời bằng thơ" }]).replace("c0", "c2"), "claude", "Chính", project).rows);
  assert(notesOf(log, project).every((n) => n.status === "candidate"));
});

test("the search by meaning comes back after a failure", async (t) => {
  const { log, talk } = start(t), folder = mkdtempSync(join(tmpdir(), "e5-"));
  for (const name of Object.keys(modelFiles)) writeFileSync(join(folder, name), "");
  let broken = true;
  const one = new Float32Array(384).fill(1 / Math.sqrt(384));
  const index = new Semantic(log, folder, async (texts) => {
    if (broken) throw Error("E5");
    return texts.map(() => one);
  });
  t.after(() => index.close());
  talk("Chào", "Chào bạn");
  await index.ready;
  assert.equal(index.state, "error");
  broken = false;
  await index.refresh();
  assert.equal(index.state, "error", "not again at once");
  index.again = 0;
  await index.refresh();
  await index.ready;
  assert.deepEqual([index.state, index.records.size, index.pause], ["ready", 2, 0]);
});
