import assert from "node:assert/strict";
import { test } from "node:test";
import { alive, decisions, lookedAgain, machine, moment, overall, placed } from "../src/sync-words.ts";

const now = new Date(2026, 11, 22, 14, 30).getTime(),
  minute = 60000,
  hour = 3600000;
const mirror = (more = {}) => ({
  count: 14,
  fresh: true,
  last: now - 10 * minute,
  issue: "",
  held: 0,
  conflicts: [],
  blocked: [],
  ...more,
});
const place = (name, more = {}, m = mirror()) => ({ name, folder: "D:\\Finora\\" + name, inside: true, missing: false, mirror: m, ...more });
const root = (...projects) => ({ folder: "D:\\Finora", suggestion: "", issue: "", loose: 0, projects });
const conflict = { path: "a.js", kind: "both", local: "1", cloud: "2" };
const off = place("Tắt", {}, null);

test("times are said the way people say them", () => {
  assert.equal(moment(now - 10 * minute, now), "lúc 14:20");
  assert.equal(moment(now - 20 * hour, now), "hôm qua lúc 18:30");
  assert.match(moment(now - 60 * hour, now), /^ngày 20[/-]12$/);
});

test("one sentence tells the state of this PC, the most urgent one first", () => {
  const say = (r, offline) => overall(r, offline, now);
  const fine = say(root(place("A"), place("B", {}, mirror({ count: 28, last: now }))));
  assert.deepEqual(fine, { text: "Mọi thứ đã khớp", hint: "42 tệp trong 2 dự án, lúc 14:20", tone: "good" });
  assert.equal(say(root(place("A"), off)).hint, "14 tệp trong 1 dự án, lúc 14:20");
  assert.equal(say(root(off)).text, "Chưa có dự án nào đồng bộ");
  assert.match(say(root(place("A", {}, mirror({ count: 0 })))).hint, /^Chưa có tệp nào/);
  assert.equal(say(root(place("A", {}, mirror({ last: 0 })))).tone, "busy");
  assert.deepEqual(say(root(place("A"), place("B", {}, mirror({ state: "busy" })))), { text: "Đang đồng bộ…", hint: "B", tone: "busy" });
  assert.equal(say(root(place("A"), place("B", {}, mirror({ state: "wait" })))).text, "Đang có việc trong B");
  const failed = place("B", {}, mirror({ issue: "Chưa cập nhật được a.js.", state: "error" }));
  assert.deepEqual(say(root(place("A"), failed)), { text: "B chưa đồng bộ được", hint: "Chưa cập nhật được a.js.", tone: "bad" });
  const waiting = [
    failed,
    place("C", {}, mirror({ conflicts: [conflict, conflict] })),
    place("D", {}, mirror({ held: 30 })),
    place("E", { missing: true }, mirror({ conflicts: [conflict] })),
  ];
  assert.deepEqual(say(root(...waiting)), {
    text: "Cần bạn quyết định",
    hint: "2 tệp khác nhau ở hai bên · 30 tệp đổi cùng lúc · 1 dự án thiếu thư mục",
    tone: "warn",
  });
  assert.equal(say(root(...waiting), true).text, "Đang ngoại tuyến");
  const gone = { ...root(...waiting), issue: "Không thấy thư mục đồng bộ. Kiểm tra ổ đĩa, hoặc chọn lại thư mục." };
  assert.deepEqual(say(gone, true), {
    text: "Không thấy thư mục đồng bộ",
    hint: "Kiểm tra ổ đĩa, hoặc chọn lại thư mục.",
    tone: "bad",
  });
});

test("a missing folder is one decision and hides what else waited there", () => {
  const lost = place("A", {}, mirror({ state: "missing", conflicts: [conflict], held: 3 }));
  const need = decisions(root(lost, place("B", {}, mirror({ held: 26 })), off));
  assert.deepEqual([need.missing, need.choose, need.held].map((list) => list.map((p) => p.name)), [["A"], [], ["B"]]);
});

test("while the PC is offline, no project is told to be broken", () => {
  const cut = place("A", {}, mirror({ issue: "Mất kết nối VPS.", state: "error" }));
  assert.equal(placed(cut, true, now).text, "Đã khớp 14 tệp lúc 14:20");
  assert.deepEqual(placed(cut, false, now), { text: "Mất kết nối VPS.", tone: "bad" });
});

test("a project that is off or outside says so", () => {
  assert.equal(placed(off, false, now).text, "Đang tắt trên máy này");
  assert.equal(placed(place("A", { inside: false, folder: "E:\\cũ" }, null), false, now).text, "Nằm ngoài thư mục đồng bộ: E:\\cũ");
  assert.equal(placed(place("A", {}, mirror({ count: 0 })), false, now).text, "Chưa có tệp nào");
});

test("another machine tells what is wrong there, also when it is off", () => {
  const files = (more) => ({ files: 21, waiting: 0, at: now - 10 * minute, ...more });
  const d = (more) => ({ id: "1", name: "PC-01", at: now, live: true, projects: [], mirror: [files(), files()], ...more });
  assert.deepEqual(machine(d(), now), { text: "Đã khớp 42 tệp lúc 14:20", tone: "good" });
  assert.equal(machine(d({ mirror: [files({ waiting: 2 }), files({ issue: "Hỏng" })] }), now).text, "2 tệp cần bạn chọn");
  assert.deepEqual(machine(d({ mirror: [files(), files({ issue: "Hỏng" })] }), now), { text: "Hỏng", tone: "warn" });
  assert.equal(machine(d({ mirror: [files({ at: 0 })] }), now).tone, "busy");
  assert.deepEqual(machine(d({ mirror: [files(), files({ state: "busy" })] }), now), { text: "Đang đồng bộ…", tone: "busy" });
  assert.equal(machine(d({ mirror: [files({ state: "ok" }), files({ state: "wait" })] }), now).tone, "info");
  assert.equal(machine(d({ mirror: [files({ state: "wait", waiting: 1 })] }), now).text, "1 tệp cần bạn chọn");
  assert.equal(machine(d({ mirror: undefined }), now).text, "Chưa có dự án nào đồng bộ");
  assert.equal(machine(d({ live: false, at: now - 20 * hour }), now).text, "Ngoại tuyến từ hôm qua");
  assert.equal(
    machine(d({ live: undefined, at: now - 2 * hour, mirror: [files({ waiting: 1 })] }), now).text,
    "Ngoại tuyến từ 12:30, còn 1 tệp cần bạn chọn",
  );
  // An older VPS does not say who is on.
  assert.equal(alive({ at: now - 20000 }, now), true);
  assert.equal(alive({ at: now - 40000 }, now), false);
});

test("the button waits until every machine that is on has looked again", () => {
  const d = (id, at, live = true) => ({ id, name: id, at: now, live, projects: [], mirror: [{ files: 1, waiting: 0, at }] });
  const before = [d("a", 1), d("b", 1), d("c", 1, false)];
  assert.equal(lookedAgain(before, before, now), false);
  assert.equal(lookedAgain(before, [d("a", 2), d("b", 1), d("c", 1, false)], now), false);
  assert.equal(lookedAgain(before, [d("a", 2), d("b", 2), d("c", 1, false)], now), true);
  // It has looked, but files still move.
  const moving = d("a", 2);
  moving.mirror[0].state = "busy";
  assert.equal(lookedAgain(before, [moving, d("b", 2)], now), false);
});
