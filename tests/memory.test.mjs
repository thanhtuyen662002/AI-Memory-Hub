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
import { brief } from "../server/brief.mjs";
import { checkpoint, collect, commit, dropped, noteList, notesOf, parseExport, roomContext, suggest, wishes } from "../agent/memory.mjs";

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

test("a long question brings what it is about, not every talk with the same usual words", (t) => {
  const { talk, context } = start(t);
  // One project with all kinds of things, as "Cá nhân" is.
  talk("Đồng bộ bộ nhớ giữa laptop và PC đang chậm, xem giúp vì sao", "Đồng bộ chậm vì đường truyền tới laptop đứng giữa chừng. Hub đã thử lại sớm hơn. LAPTOP-OK");
  talk("Thiết kế phần mềm cho xưởng may, có đơn hàng, kho vải và công nợ", "Hiện tại hệ thống cần cải thiện tốc độ báo cáo công nợ. Nhiều máy khác nhau cùng làm việc qua một máy chủ. Ưu điểm là dễ mở rộng, nhược điểm là phải chuyển dữ liệu cũ. XUONG-MAY");
  talk("Triển khai trang giới thiệu studio lên máy chủ thuê", "Tốc độ phản hồi hiện tại 1,2 giây. Cần cải thiện ảnh nền, có thể mở rộng thêm để khách ở nhiều nơi khác nhau truy cập trơn tru hơn. TRANG-STUDIO");
  const told = (text) => ["LAPTOP-OK", "XUONG-MAY", "TRANG-STUDIO"].filter((mark) => context(uuid(), text).memory.includes(mark));
  const asked = "Đánh giá hiện tại ưu điểm, nhược điểm của việc đồng bộ bộ nhớ giữa nhiều máy khác nhau như laptop và PC, cần cải thiện và mở rộng gì để làm việc trơn tru, tốc độ phản hồi nhanh hơn?";
  assert.deepEqual(told(asked), ["LAPTOP-OK"]);
  assert.deepEqual(told("Công nợ của xưởng may cần thêm cột nào?"), ["XUONG-MAY"]);
  assert.deepEqual(told("Đánh giá ưu điểm, nhược điểm của việc học tiếng Anh, cần cải thiện gì để làm việc hiệu quả và mở rộng cơ hội hiện tại?"), []);
  // Such words are the subject when nothing else is said.
  assert(told("Cải thiện tốc độ phản hồi hiện tại").includes("TRANG-STUDIO"));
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
  assert.deepEqual(await act("import", { key: p.key }), { count: 0, tasks: [], blocked: 2 });
  // Into the wrong project: all of it goes at once, and it can go to the right one.
  const into = async (project) => act("import", { project, key: (await act("preview", { project, alias: "Chính", source: "claude", raw: raw() })).key });
  await act("project", { project: "Nhầm" });
  const look = async () => (await act("preview", { project: "Nhầm", alias: "Chính", source: "claude", raw: raw() })).tasks, brings = await look();
  const { tasks } = await into("Nhầm");
  assert.equal(tasks.length, 2);
  // The page can take them back even when it never hears of the import.
  assert.deepEqual([brings, await look()], [tasks, []]);
  await assert.rejects(act("delete", { project: "Nhầm", tasks: [...tasks, log.of(project)[0].task] }), /Chọn cuộc trò chuyện/);
  assert.equal(log.of("Nhầm").filter((e) => e.type === "import").length, 3, "all or none");
  await act("delete", { project: "Nhầm", tasks });
  assert.equal(log.of("Nhầm").filter((e) => e.type === "import").length, 0);
  await act("project", { project: "Đúng" });
  assert.equal((await into("Đúng")).tasks.length, 2);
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

// What a sentence keeps: "!" a rule, "+" a fact, "?" in front asks the owner first.
const keeps = (text) => wishes(text).map((w) => (w.wait ? "?" : "") + (w.always ? "! " : "+ ") + w.text).join(" | ");
const whole = `Từ giờ luôn trả lời ngắn
Từ giờ trả lời giúp mình bằng tiếng Việt
Từ bây giờ hãy xưng em, gọi mình là anh
Từ giờ màu chính là xanh
Từ giờ làm gì cũng hỏi mình trước
Từ giờ nếu web không vào được thì báo mình
Từ giờ web bị lỗi thì báo mình ngay
Từ giờ hãy viết giúp mình ngắn gọn hơn
Từ giờ em gọi anh là sếp nhé
Luôn hiện số điện thoại ở cuối bài
Luôn trả về JSON
Luôn chạy test trước khi nói xong
Từ giờ khi mình gửi mail tiếng Anh, dịch giúp mình sang tiếng Việt
Từ giờ làm việc gì cũng ghi vào sổ, cuối ngày gửi giúp mình
Từ giờ luôn viết tiêu đề theo mẫu: Tên sản phẩm – Giá
Từ giờ ghi giá theo mẫu {tên}: {giá}
Từ nay về sau không cần xin lỗi
Hãy luôn kiểm tra kỹ: nút mua hàng, giỏ hàng, thanh toán
Luôn luôn hiện giá có dấu chấm
Luôn làm tròn giá
Đừng bao giờ hứa giờ giao với khách
Lần sau nhớ hỏi mình trước khi đổi giá
Quy tắc trả lời khách: luôn xưng em
Tu gio luon tra loi ngan gon
Luon hoi minh truoc khi xoa
Always answer in Vietnamese.`;
const told = {
  "Quy tắc: 1 ly = 350 ml": "! 1 ly = 350 ml",
  "Từ nay: trả lời ngắn gọn": "! Trả lời ngắn gọn",
  "Mây ơi, từ giờ luôn xưng em nhé": "! Từ giờ luôn xưng em nhé",
  "Cảm ơn bạn, từ giờ trả lời ngắn thôi": "! Từ giờ trả lời ngắn thôi",
  "Được rồi, từ giờ cứ thế mà làm": "! Từ giờ cứ thế mà làm",
  "Không, từ giờ đừng làm vậy nữa": "! Từ giờ đừng làm vậy nữa",
  "Quy tắc: luôn trả lời bằng tiếng Việt. Viết giúp mình bài đăng khai trương.": "! Luôn trả lời bằng tiếng Việt.",
  "Viết bài đăng giúp mình. Từ giờ luôn ký tên Quán Mây.": "! Từ giờ luôn ký tên Quán Mây.",
  "Từ giờ luôn xưng em.Sửa nút giúp mình": "! Từ giờ luôn xưng em.",
  "Hãy nhớ đừng gọi khách sau 21:00": "! Đừng gọi khách sau 21:00",
  "Hãy nhớ giá cà phê sữa: 30.000 đồng": "+ Giá cà phê sữa: 30.000 đồng",
  "Hãy nhớ quán mở cửa từ 7:30 đến 22:00": "+ Quán mở cửa từ 7:30 đến 22:00",
  "Hãy nhớ trang thử là https://demo.example.com/shop": "+ Trang thử là https://demo.example.com/shop",
  "Hãy nhớ quán ở số 5 Q. 1, TP. Huế": "+ Quán ở số 5 Q. 1, TP. Huế",
  "Hãy nhớ màu chính là #1F7A5C": "+ Màu chính là #1F7A5C",
  "Hãy nhớ -5 độ là mức lạnh nhất": "+ -5 độ là mức lạnh nhất",
  "Hãy nhớ các điều sau: quán nghỉ thứ hai, không nhận thẻ": "+ Quán nghỉ thứ hai, không nhận thẻ",
  "Hãy nhớ: khách tên Lan. Sinh ngày 3/4.": "+ Khách tên Lan. Sinh ngày 3/4.",
  "Hãy nhớ khách Lan luôn gọi trà đào ít đá": "+ Khách Lan luôn gọi trà đào ít đá",
  "Hãy nhớ mình không ăn cay": "+ Mình không ăn cay",
  "Bạn hãy nhớ quán nghỉ thứ hai": "+ Quán nghỉ thứ hai",
  "Hãy nhớ thêm nút đăng nhập": "+ Thêm nút đăng nhập",
  "Bạn nhớ giúp mình là khách Lan dị ứng đậu phộng": "+ Khách Lan dị ứng đậu phộng",
  "Nhớ giúp mình quán nghỉ thứ hai": "+ Quán nghỉ thứ hai",
  "Nhớ giúp mình nhé, quán nghỉ thứ hai": "+ Quán nghỉ thứ hai",
  "Nhớ giúp mình số hotline: 1900 1234": "+ Số hotline: 1900 1234",
  "Ghi nhớ giúp tôi giá trà đào là 35 nghìn": "+ Giá trà đào là 35 nghìn",
  "Em nhớ giúp anh là quán nghỉ thứ hai": "+ Quán nghỉ thứ hai",
  "Nhớ giúp anh Nam không uống được sữa": "+ Anh Nam không uống được sữa",
  "Hãy ghi nhớ rằng quán có hai chi nhánh": "+ Quán có hai chi nhánh",
  "Ghi nhớ mật khẩu wifi là quanmay": "+ Mật khẩu wifi là quanmay",
  "nho giup minh la khach Lan di ung dau phong": "+ Khach Lan di ung dau phong",
  "Remember that the shop opens at 7": "+ The shop opens at 7",
  // Lists and paragraphs end where the next request begins.
  "Quy tắc:\n- Xưng em\n- Giá có dấu chấm\n\nViết giúp mình bài đăng khai trương.": "! - Xưng em\n- Giá có dấu chấm",
  "Từ nay:\n1. Xưng em\n2. Có ví dụ\nViết giúp mình bài đăng": "! 1. Xưng em\n2. Có ví dụ",
  "Hãy nhớ các điều sau:\nQuán nghỉ thứ hai\nKhông nhận thẻ\n\nSửa nút đỏ giúp mình": "+ Quán nghỉ thứ hai\nKhông nhận thẻ",
  "Hãy nhớ giá các món:\n- Cà phê 25 nghìn\n\n- Trà đào 35 nghìn\n\nCảm ơn": "+ Giá các món:\n- Cà phê 25 nghìn\n\n- Trà đào 35 nghìn",
  "Sửa giúp mình các lỗi sau:\n- nút đỏ\n- chữ nhỏ\nTừ giờ trả lời ngắn gọn.": "! Từ giờ trả lời ngắn gọn.",
  // Somebody else's words, a request or a question may be meant.
  "Từ giờ luôn mở cửa lúc 7 giờ.\nDịch sang tiếng Anh giúp mình": "?! Từ giờ luôn mở cửa lúc 7 giờ.",
  "Khách nhắn: Chào quán. Từ giờ luôn giao trước 7 giờ nhé.": "?! Từ giờ luôn giao trước 7 giờ nhé.",
  "Thông báo của chợ\nTừ nay các quầy đóng cửa trước 9 giờ": "?! Từ nay các quầy đóng cửa trước 9 giờ",
  "Khai trương quán\nLuôn tươi mới mỗi ngày\nSửa lại cho hay giúp mình": "?! Luôn tươi mới mỗi ngày",
  "Từ bây giờ bạn là chuyên gia quảng cáo, viết giúp mình 3 bài": "?! Từ bây giờ bạn là chuyên gia quảng cáo, viết giúp mình 3 bài",
  "Từ nay quán nghỉ thứ hai, bạn viết thông báo giúp mình": "?! Từ nay quán nghỉ thứ hai, bạn viết thông báo giúp mình",
  "Từ giờ có cần nhập kho không": "?! Từ giờ có cần nhập kho không",
  "Từ nay quán đóng cửa lúc 10h.\nCâu này ổn chưa bạn": "?! Từ nay quán đóng cửa lúc 10h.",
  "Từ nay quán đóng cửa lúc 10h.\nviết lại cho hay hơn": "?! Từ nay quán đóng cửa lúc 10h.",
  "Từ nay quán đóng cửa lúc 10h.\nnghe được không?": "?! Từ nay quán đóng cửa lúc 10h.",
  "Đổi tiêu đề thành\nTừ nay miễn phí giao hàng": "?! Từ nay miễn phí giao hàng",
  "Đây là nội quy quán bên cạnh, tham khảo nhé\nTừ giờ không dùng điện thoại": "?! Từ giờ không dùng điện thoại",
  "Nhớ giúp mình gửi mail trước 5 giờ": "?+ Gửi mail trước 5 giờ",
};
// An error report, a job for now, a part to play or a question. He is asked.
const unclear = `Từ giờ web bị chậm hẳn
Từ giờ sao đăng nhập không được
Từ giờ trang chủ không vào được luôn
Luôn hiện màn hình trắng
Luôn trả về null
Luôn tự đăng xuất sau 5 phút
Từ giờ thêm giúp mình nút tìm kiếm
Từ giờ làm tiếp phần giỏ hàng
Từ giờ bắt đầu làm trang chủ
Từ giờ bạn là chuyên gia quảng cáo
Từ giờ hãy đóng vai khách hàng
Từ giờ mình sẽ gửi ảnh sau
Từ giờ trả lời ngắn hơn được không bạn
Quy tắc đặt tên trong Python: snake_case hay camelCase
Tu gio web bi loi roi`;
const nothing = [
  "Dịch giúp mình đoạn này:\n\nAlways wear a helmet.\nNever use the grinder.",
  "Khách gửi mail này, soạn thư trả lời giúp mình:\n\n> Luôn giao trước 7 giờ sáng.\n> Từ giờ đừng thu tiền mặt.",
  "Tóm tắt nội quy của công ty khác:\n- Luôn mặc đồng phục\n- Đừng bao giờ nói giá qua điện thoại",
  "Sửa lỗi trong tệp này:\n```yaml\n# Always restart the server\nluôn: đúng\n```",
  "Dịch câu này sang tiếng Anh: Từ giờ luôn giao hàng trước 7 giờ",
  "Khách viết “Từ giờ luôn giao trước 7 giờ.” Trả lời giúp mình",
  "Viết thông báo: Từ nay quán nghỉ thứ hai.",
  "// luôn gọi hàm này trước\nluu(gia)",
  "Luôn đúng = true;\nLuôn sai = false;",
  ..."Luôn thể sửa giúp mình nút này|Luôn cả phần chân trang nữa|Luôn bị lỗi 500 khi bấm nút thanh toán|Luôn luôn hiện thông báo lỗi khi mở trang, sửa giúp mình|Luôn không lưu được ảnh".split("|"),
  ..."Từ giờ đến chiều viết giúp mình 3 bài|Từ bây giờ còn 3 ngày nữa là khai trương, viết giúp mình bài đăng|Từ nay còn 10 ngày để nộp báo cáo.|Từ giờ thì sao?|Tu gio den toi lam xong trang chu".split("|"),
  ..."Ghi nhớ đăng nhập bị lỗi, sửa giúp|Ghi nhớ mật khẩu không chạy|Ghi nhớ này sai rồi|Ghi nhớ hiển thị sai giờ|Hãy nhớ lại hôm qua mình nói gì|Mình không nhớ mật khẩu, làm sao?|Hãy nhớ|Quy tắc:".split("|"),
  ..."Always On Display bị lỗi trên máy Samsung|Remember me checkbox is broken, please fix|Đừng bao giờ là tên bài hát nào".split("|"),
];
test("a plain wish is kept in the owner's words, and nothing else becomes a rule", () => {
  for (const text of whole.split("\n")) assert.equal(keeps(text), "! " + text);
  for (const text of unclear.split("\n")) assert.equal(keeps(text), "?! " + text);
  for (const [text, kept] of Object.entries(told)) assert.equal(keeps(text), kept, text);
  for (const text of nothing) assert.equal(keeps(text), "", text);
  assert(whole.split("\n").length + Object.keys(told).length + nothing.length > 80);
  // A long line does not hold up the Hub.
  for (const text of ["Từ giờ luôn " + ", này ".repeat(950), "Quy tắc:\n" + ", ".repeat(30000), "Quy tắc:\n" + " ".repeat(90000)]) {
    const from = Date.now();
    wishes(text);
    assert(Date.now() - from < 2000);
  }
});

test("words of somebody else wait for the owner, and let no AI set a rule", (t) => {
  const { hub, log, add, notes, context } = start(t), task = uuid();
  const say = (text) => {
    const id = add(task, "user", text, { source: "Bạn" });
    suggest(log, project, task, log.events.get(id));
    return id;
  };
  const pasted = say("Từ giờ đừng thu tiền mặt của nhân viên mình nữa.\n\nKhách nhắn vậy thì trả lời sao?");
  const list = say("Quy tắc:\n- Xưng mình, gọi bạn\n- Không dùng biểu tượng\n\nViết giúp mình bài đăng.");
  assert.deepEqual(notes().map((n) => [n.text, n.always, !!n.wait]), [
    ["- Xưng mình, gọi bạn\n- Không dùng biểu tượng", true, false],
    ["Từ giờ đừng thu tiền mặt của nhân viên mình nữa.", true, true],
  ]);
  const { memory } = context(uuid(), "Giá sữa lưu ở đâu?");
  assert(memory.includes("\n- Xưng mình, gọi bạn\n- Không dùng biểu tượng\n") && !/tiền mặt|bài đăng/.test(memory));
  const keep = (ref, text) => hub.remember({ project, task, ref, text, always: true, by: "Mây" });
  const ids = [keep(pasted, "Không thu tiền mặt của nhân viên"), keep(list, "Luôn xưng mình với khách")];
  assert.deepEqual(ids.map((id) => notes().find((n) => n.id === id).always), [false, true]);
});

test("what is to be avoided says so, wherever it is shown", async (t) => {
  const { log, act, notes, talk, context } = start(t), task = talk("Lưu mật khẩu thế nào?", "Cần mã hóa.");
  // The released version kept these words in the tag alone, also for "Lỗi:" and "Nguyên nhân:".
  const old = (text) => log.add(task, { project, type: "note", tag: "Cần tránh", source: "codex", text, status: "candidate" });
  const texts = ["lưu mật khẩu khách hàng trong mã nguồn", "không kiểm tra giá trước khi lưu", "đừng bao giờ xóa bảng khách hàng", "Không nên lưu ảnh lớn", "Không được xóa bảng giá", "never push on Friday"], ids = texts.map(old);
  const shown = ["Cần tránh: " + texts[0], "Cần tránh: " + texts[1], ...texts.slice(2)];
  assert.deepEqual(notes().map((n) => n.text).reverse(), shown);
  suggest(log, project, uuid(), { id: uuid(), type: "answer", source: "codex", text: "Cần tránh: lưu mật khẩu khách hàng trong mã nguồn" });
  assert.equal(notes().length, texts.length, "known already");
  await act("note", { ids, use: true });
  const ask = "Mật khẩu khách hàng lưu trong mã nguồn được không?";
  for (const told of [context(uuid(), ask).memory, (await act("context", { text: ask })).map((e) => e.text).join("\n")]) assert(told.includes(shown[0]), told);
  await act("note", { id: ids[0], always: true });
  assert.equal(notes().find((n) => n.id === ids[0]).text, shown[0]);
  // His own words stay as he wrote them.
  await act("note", { id: ids[0], text: "Mã hóa mật khẩu khách hàng" });
  assert.equal(notes()[0].text, "Mã hóa mật khẩu khách hàng");
});

test("a changed fact is kept, and the AIs know which one is newer", async (t) => {
  const { hub, notes, act, context } = start(t), task = uuid();
  const keep = (text) => {
    for (const from = Date.now(); Date.now() === from; );
    return hub.remember({ project, task, ref: uuid(), text, by: "Mây" });
  };
  const pairs = [
    ["Khách Lan ở phường 5 thích trà đào ít đá", "Khách Huệ ở phường 5 thích trà đào ít đá"],
    ["Quán mở cửa lúc 7 giờ sáng các ngày", "Quán mở cửa lúc 6 giờ sáng các ngày"],
    ["Câu trả lời viết bằng tiếng Việt", "Câu trả lời viết bằng tiếng Anh"],
    ["Người dùng không muốn giao diện sáng", "Người dùng muốn giao diện sáng"],
    ["Quán ngừng bán trà đào", "Quán bán trà đào"],
    ["Khách tên Lan gọi bạc xỉu", "Khách tên An gọi bạc xỉu"],
    ["Mã KHAITRUONG hết hạn ngày 31/12", "Mã KHAITRUONG hết hạn ngày 15/01"],
  ];
  for (const [first, then] of pairs) {
    assert(keep(first), first);
    assert(keep(then), then);
    assert.equal(keep(then + "."), null);
    assert.equal(notes()[0].text, then);
  }
  const price = (n) => "Giá cà phê sữa đá là " + n + " nghìn", about = "Giá cà phê sữa đá bao nhiêu?";
  const prices = () => context(uuid(), about).memory.match(/\d\d nghìn/g).join();
  for (const n of [25, 30]) keep(price(n));
  const { memory } = context(uuid(), about);
  assert(memory.includes("Điều mới nhất ở trên cùng. Hai điều trái nhau thì theo điều ở trên.\n- " + price(30) + "\n- " + price(25)), memory);
  // It changes back: the old words are the newest ones then, and stand there once.
  await act("note", { text: "Bàn ghế màu xanh" });
  assert(keep(price(25)));
  assert.equal(prices(), "25 nghìn,30 nghìn");
  const listed = (await act("context", { text: about })).filter((e) => /nghìn/.test(e.text));
  assert.deepEqual(listed.map((e) => e.text), [price(25), price(30)]);
  assert(listed.every((e) => /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(e.written)));
});

test("a memory differs by an accent, a minus or a percent sign, not by capitals or a full stop", async (t) => {
  const { log, act, notes } = start(t), keep = (text) => act("note", { text });
  for (const [one, other] of [["Khách không ăn được bò", "Khách không ăn được bơ"], ["Nhiệt độ kho: -5 độ", "Nhiệt độ kho: 5 độ"], ["Giảm 10%", "Giảm 10"], ["Dùng C", "Dùng C++"]]) {
    const { id } = await keep(one);
    await keep(other);
    await assert.rejects(keep(one.toUpperCase() + "."), /đã có trong Ghi nhớ/);
    await assert.rejects(act("note", { id, text: other }), /đã có trong Ghi nhớ/);
  }
  const said = (text) => suggest(log, project, uuid(), { id: uuid(), type: "user", source: "Bạn", text });
  said("Hãy nhớ: khách Lan không ăn được bò");
  said("Hãy nhớ: khách Lan không ăn được bơ");
  assert.equal(notes().filter((n) => n.text.startsWith("Khách Lan")).length, 2);
});

test("the same old suggestion from several conversations is kept once", async (t) => {
  const { log, act, notes, context } = start(t), text = "Từ giờ luôn trả lời ngắn gọn";
  const old = (text, more) => log.add(uuid(), { project, type: "note", tag: "Quy tắc", source: "Bạn", text, status: "candidate", ...more });
  await act("note", { text: "Giá có dấu chấm" });
  const ids = [text, text + ".", text, "giá có dấu chấm"].map((s) => old(s)), foreign = old(text, { project: "Quán Gió" });
  await act("note", { ids: [...ids, foreign], use: true });
  assert.deepEqual([notes().map((n) => n.text), notes("Quán Gió").length], [[text, "Giá có dấu chấm"], 1]);
  assert.equal(context(uuid(), "Chào").memory.split(text).length, 2);
});

test("a changed memory reaches the released version, in rows it understands", async (t) => {
  const { dir, key, log, act, notes } = start(t);
  // It reads only these three types, and its page fails on a row without a source.
  const released = () => {
    const all = new Map();
    for (const e of log.all) {
      const n = all.get(e.ref);
      if (e.type === "note") all.set(e.id, { ...e });
      if (n && e.type === "share") n.shared = e.shared;
      if (n && e.type === "review") Object.assign(n, { status: e.status, shared: e.status === "accepted" && n.shared });
    }
    return [...all.values()].filter((n) => n.status === "accepted").map((n) => [n.text, n.tag, !!n.shared]);
  };
  const { id } = await act("note", { text: "Viết giá bằng USD", always: true, shared: true }), task = log.events.get(id).task;
  const first = notes()[0].at;
  while (Date.now() === first);
  await act("note", { id, always: false });
  assert.deepEqual([released(), notes()[0].at], [[["Viết giá bằng USD", "Bài học", true]], first], "a switch makes it no newer");
  await act("note", { id, text: "Viết giá bằng VND" });
  assert.deepEqual(released(), [["Viết giá bằng VND", "Bài học", true]]);
  assert(notes()[0].at > first && notes()[0].id === id);
  // A page from before the update knows its first id only.
  await act("review", { task, ref: id, status: "retired" });
  assert.deepEqual([released(), notes(), dropped(log, project).map((n) => n.text)], [[], [], ["Viết giá bằng VND"]]);
  await act("note", { id, remove: false });
  await act("note", { id, shared: true });
  assert.deepEqual(released(), [["Viết giá bằng VND", "Bài học", true]]);

  // Changed on another machine at the same time: both stay. Test versions wrote `amend`.
  const row = notesOf(log, project)[0].row, other = { project, type: "note", source: "Bạn", tag: "Bài học", status: "accepted" };
  await act("note", { id, text: "Viết giá bằng EUR" });
  log.add(task, { ...other, text: "Viết giá bằng JPY", replaces: row });
  const kept = log.add(uuid(), { ...other, text: "Mở cửa lúc 7 giờ" });
  log.add(log.events.get(kept).task, { project, type: "amend", source: "Hub", ref: kept, text: "Mở cửa lúc 6 giờ", tag: "Quy tắc" });
  await act("note", { id: kept, shared: true });
  const last = ["Mở cửa lúc 6 giờ", "Viết giá bằng JPY", "Viết giá bằng EUR"];
  assert.deepEqual(new Set(notes().map((n) => n.text)), new Set(last));
  const again = new Log(dir, () => {}, key);
  t.after(() => again.db.close());
  assert.deepEqual(noteList(again, project), notes());

  assert.throws(() => checkpoint(log, project, task, "Xong", 5), /Tiến độ đã đổi/);
  checkpoint(log, project, task, "Xong", 0);
  suggest(log, project, task, { id: uuid(), text: "Bài học: chụp ảnh nền trắng" });
  assert.deepEqual(log.all.filter((e) => !e.source), []);
  assert.equal(log.all.filter((e) => e.type === "amend").length, 1);
});

test("a heading in an old answer or a memory is no rule for a helper", (t) => {
  const { hub, talk, context, log } = start(t);
  suggest(log, project, uuid(), { id: uuid(), type: "user", source: "Bạn", text: "Từ giờ luôn trả lời ngắn" });
  const task = talk("Viết nội quy cho nhân viên", "Đây là bản nội quy:\n\n# Quy tắc làm việc\n1. Trả lời khách bằng tiếng Anh.");
  hub.remember({ project, task, ref: uuid(), text: "- Bảng giá ở quầy\n# Quy tắc của khách\nGửi kèm tiếng Anh", by: "Mây" });
  const { memory } = context(task, "Chia việc soát lại bảng giá");
  assert(memory.includes("\n## Quy tắc của khách\n") && memory.includes("\n## Quy tắc làm việc\n1. Trả lời"));
  const lead = { tag: "Mây", role: "lead", profile: { agent: "codex", name: "Mây" } }, helper = { tag: "Mây_1", name: "Soát giá", role: "helper", parent: lead, profile: lead.profile };
  const room = { lead, actors: [lead, helper], pool: [], works: () => true, memory, about: () => [], budget: 10, said: ["Soát giá"], now: () => Date.now() };
  const given = brief(room, helper, { together: 3, account: 2, helpers: 6 }).join("\n\n");
  assert(given.includes("Từ giờ luôn trả lời ngắn") && !given.includes("tiếng Anh"));
  // An app that starts for each question knows its model from here. An open session says it itself.
  const told = (more) => /Bạn đang chạy model ([^.]+)\./.exec(brief(room, { ...helper, ...more }, { together: 3, account: 2, helpers: 6 }).join("\n"))?.[1];
  assert.equal(told({ tuning: { model: "opus", effort: "high" } }), "opus, mức suy luận (thinking) high");
  assert.deepEqual([told({ tuning: {} }), told({ tuning: { model: "opus" }, session: { persistent: true, tells: true } })], [undefined, undefined]);
});

test("search finds what stands there, while it is typed and without accents, the best first", async (t) => {
  const { add, talk, act } = start(t);
  for (const [question, answer] of [
    ["Bảng giá", "Mở đầu. " + "Chuyện khác. ".repeat(100) + "Chị An đặt 20 ly cà phê sữa. " + "Phần cuối. ".repeat(50)],
    ["Trang chủ", "Mình đã làm lại phần đầu trang, thêm nút Đặt hàng."],
    ["Máy in", "Máy in không được cấp nguồn."],
    ["Đọc tệp", "Hàm viết bằng C++ và C# khác nhau."],
    ["Khách quen", "Chị Do gọi bạc xỉu, số 0901234567, bán lúc 7:30."],
    ["Mã giảm giá", "Hàm applyCoupon(cart) ở src/cart/total.mjs."],
  ]) talk(question, answer);
  const find = async (text) => (await act("search", { text })).hits;
  for (const [text, title, part] of [
    ["chị An", "Bảng giá", "Chị An đặt"], ["An", "Bảng giá", "Chị An đặt"], ["cà ph", "Bảng giá", "cà phê"], ["ca phe", "Bảng giá", "cà phê"],
    ["làm lại", "Trang chủ"], ["đặt hà", "Trang chủ"], ["thêm", "Trang chủ"], ["dat hang", "Trang chủ"], ["không được", "Máy in"], ["khong duoc", "Máy in"],
    ["C++", "Đọc tệp", "C++ và C#"], ["C#", "Đọc tệp"], ["chị Do", "Khách quen"], ["090123", "Khách quen"], ["7:30", "Khách quen"], ["Coupon", "Mã giảm giá"], ["total.mjs", "Mã giảm giá"], ["(cart)", "Mã giảm giá"],
  ]) {
    const [hit] = await find(text);
    assert(hit?.title === title && hit.text.includes(part || "") && hit.text.length < 220, text + " -> " + JSON.stringify(hit));
  }
  // An accent that was typed counts, and a short word is not looked for inside of others.
  for (const text of ["cả ph", "Ăn", "x", "an 21", "[", "\\"]) assert.deepEqual(await find(text), [], text);
  // The very same words, then other accents, then the start of a word.
  for (const text of ["mai nghỉ", "mái hiên", "maika"]) add(uuid(), "user", text, { source: "Bạn" });
  assert.deepEqual((await find("mai")).map((h) => h.text), ["mai nghỉ", "mái hiên", "maika"]);
  assert.equal((await find("mái"))[0].text, "mái hiên");
  // A table and a long ruler do not hold up the Hub.
  add(uuid(), "user", "| Món | Giá |\n| --- | --- |\n" + "-".repeat(300), { source: "Bạn" });
  const from = Date.now();
  assert.equal((await find("| --- | --- |")).length, 1);
  assert.equal((await find("--- | --- | --- | ---")).length, 0);
  assert(Date.now() - from < 2000);
});

test("the search by meaning knows a memory by its words of now", async (t) => {
  const { log, act } = start(t), folder = mkdtempSync(join(tmpdir(), "e5-")), read = [];
  for (const name of Object.keys(modelFiles)) writeFileSync(join(folder, name), "");
  const index = new Semantic(log, folder, async (texts) => texts.map((text) => {
    read.push(text);
    const v = new Float32Array(384);
    v[/internet|wifi/i.test(text) ? 0 : /thứ hai|đầu tuần/i.test(text) ? 1 : 2] = 1;
    return v;
  }));
  t.after(() => index.close());
  await index.ready;
  const told = async (text) => roomContext(log, project, uuid(), text, index, await index.query(text)).memory;
  const { id } = await act("note", { text: "Wifi quán tên MayCoffee" });
  await index.refresh();
  assert((await told("Khách vào internet kiểu gì?")).includes("MayCoffee"));
  await act("note", { id, text: "Quán đóng cửa mỗi thứ hai" });
  await index.refresh();
  assert((await told("Đầu tuần có bán hàng không?")).includes("đóng cửa"));
  assert(!(await told("Khách vào internet kiểu gì?")).includes("đóng cửa"));
  assert.equal(read.filter((text) => /đóng cửa/.test(text)).length, 1);
});
