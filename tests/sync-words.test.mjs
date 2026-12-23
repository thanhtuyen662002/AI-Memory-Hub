import assert from "node:assert/strict";
import { test } from "node:test";
import { alive, compared, decisions, edition, large, lookedAgain, machine, moment, overall, placed, syncing } from "../src/sync-words.ts";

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
  assert.equal(moment(now - 60 * hour, now), "ngày 20/12");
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
  // Not all is well while files have no room on the VPS.
  const full = place("B", {}, mirror({ unsent: 15 }));
  assert.deepEqual(say(root(place("A"), full)), { text: "Còn 15 tệp chưa đồng bộ được", hint: "Lý do nằm trong Cài đặt, mục Đồng bộ.", tone: "warn" });
  assert.deepEqual(placed(full, false, now), { text: "Còn 15 tệp chưa đồng bộ được", tone: "warn" });
  const failed = place("B", {}, mirror({ issue: "Chưa cập nhật được a.js.", state: "error" }));
  assert.deepEqual(say(root(place("A"), failed)), { text: "B chưa đồng bộ được", hint: "Chưa cập nhật được a.js.", tone: "bad" });
  const waiting = [
    failed,
    place("C", {}, mirror({ conflicts: [conflict, conflict] })),
    place("D", {}, mirror({ held: 30 })),
    place("E", { missing: true }, mirror({ conflicts: [conflict] })),
  ];
  assert.deepEqual(say(root(...waiting)), { text: "Cần bạn quyết định", tone: "warn" });
  assert.equal(say(root(...waiting), true).text, "Đang ngoại tuyến");
  const gone = { ...root(...waiting), issue: "Không thấy thư mục đồng bộ. Kiểm tra ổ đĩa, hoặc chọn lại thư mục." };
  assert.deepEqual(say(gone, true), {
    text: "Không thấy thư mục đồng bộ",
    hint: "Kiểm tra ổ đĩa, hoặc chọn lại thư mục.",
    tone: "bad",
  });
});

test("a large change is told as what it is, and where nothing has happened yet", () => {
  const files = (side, gone, n = 26) => Array.from({ length: n }, (_, i) => ({ path: i + ".txt", side, gone }));
  const say = (heldList, held = heldList?.length ?? 26) => {
    const { text, rest } = large(mirror({ held, heldList }));
    return text + ". " + rest;
  };
  assert.equal(say(files("vps", true)), "26 tệp đã bị xóa trên máy này. Trên VPS và các máy khác vẫn còn.");
  assert.equal(say(files("vps", false)), "26 tệp đã đổi trên máy này. Hub chưa gửi tệp nào đi.");
  assert.equal(say(files("here", true)), "26 tệp đã bị xóa trên VPS. Trên máy này vẫn còn.");
  assert.equal(say(files("here", false)), "26 tệp đã đổi trên VPS. Hub chưa ghi tệp nào vào máy này.");
  // Both kinds, a list that names only some of them, and an older Hub without a list.
  const mixed = "tệp đổi cùng lúc. Hub chưa ghi, xóa hay gửi tệp nào.";
  assert.equal(say([...files("vps", true), ...files("vps", false, 1)]), "27 " + mixed);
  assert.equal(say(files("vps", true, 200), 350), "350 " + mixed);
  assert.equal(say(undefined), "26 " + mixed);
  // A newer Hub counts all of them, so a list that was cut still tells what they are.
  const none = { change: 0, gone: 0 };
  const cut = (vps) => large(mirror({ held: 350, heldList: files("vps", true, 200), heldCount: { here: none, vps } })).text;
  assert.equal(cut({ change: 0, gone: 350 }), "350 tệp đã bị xóa trên máy này");
  assert.equal(cut({ change: 100, gone: 250 }), "350 tệp đổi cùng lúc");
});

test("two versions of a text mark only the lines that differ", () => {
  const marks = (a, b) => {
    const { local, cloud } = compared(a.join("\n"), b.join("\n"));
    const say = (parts) => parts.map((p) => (p.hidden ? "~" + p.hidden : (p.changed ? "!" : "") + p.text.replaceAll("\n", "/"))).join(" ");
    return [say(local), say(cloud)];
  };
  // One line at the start and one at the end: what lies between stays plain.
  assert.deepEqual(marks(["a", "b", "c", "d"], ["A", "b", "c", "D"]), ["!a b/c !d", "!A b/c !D"]);
  assert.deepEqual(marks(["a", "b"], ["a", "x", "b"]), ["a b", "a !x b"]);
  assert.deepEqual(marks(["a", "b"], ["a", "b"]), ["a/b", "a/b"]);
  // Long equal parts are counted, with three lines around every difference.
  const long = Array.from({ length: 20 }, (_, i) => String(i));
  assert.deepEqual(marks(long, long.map((l) => (l === "10" ? "x" : l))), [
    "~7 7/8/9 !10 11/12/13 ~6",
    "~7 7/8/9 !x 11/12/13 ~6",
  ]);
  // The other end of a line is not a difference.
  assert.deepEqual(marks(["a\r", "b\r", ""], ["a", "b", ""]), ["a/b/", "a/b/"]);
  // Nothing is lost, whatever the texts are.
  const words = ["x", "y", "z", ""];
  let seed = 7;
  const some = () => Array.from({ length: (seed = (seed * 31 + 11) % 97) % 14 }, () => words[(seed = (seed * 17 + 5) % 89) % 4]).join("\n");
  for (let i = 0; i < 300; i++) {
    const a = some(),
      b = some(),
      { local, cloud } = compared(a, b);
    const lines = (parts) => parts.reduce((n, p) => n + (p.hidden || p.text.split("\n").length), 0);
    assert.equal(lines(local), a.split("\n").length);
    assert.equal(lines(cloud), b.split("\n").length);
    if (!local.some((p) => p.hidden)) assert.equal(local.map((p) => p.text).join("\n"), a);
    const plain = (parts) => parts.filter((p) => !p.changed).map((p) => p.hidden || p.text);
    assert.deepEqual(plain(local).join("\n"), plain(cloud).join("\n"));
  }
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
  const files = (more) => ({ files: 21, waiting: 0, at: now - 10 * minute, state: "ok", ...more });
  const d = (more) => ({ id: "1", name: "PC-01", at: now, live: true, projects: [], mirror: [files(), files()], ...more });
  assert.deepEqual(machine(d(), now), { text: "Đã khớp 42 tệp lúc 14:20", tone: "good" });
  assert.equal(machine(d({ mirror: [files({ waiting: 2 }), files({ issue: "Hỏng" })] }), now).text, "2 tệp cần bạn chọn");
  assert.deepEqual(machine(d({ mirror: [files(), files({ issue: "Hỏng" })] }), now), { text: "Hỏng", tone: "warn" });
  assert.equal(machine(d({ mirror: [files({ at: 0 })] }), now).tone, "busy");
  assert.deepEqual(machine(d({ mirror: [files(), files({ state: "busy" })] }), now), { text: "Đang đồng bộ…", tone: "busy" });
  assert.equal(machine(d({ mirror: [files({ state: "ok" }), files({ state: "wait" })] }), now).tone, "info");
  assert.equal(machine(d({ mirror: [files({ state: "wait", waiting: 1 })] }), now).text, "1 tệp cần bạn chọn");
  // The released Hub sends no state.
  assert.equal(machine(d({ mirror: [files({ state: undefined })] }), now).text, "Cần cập nhật Hub Windows");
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

test("a machine with an old Hub is named, and nothing is said without knowing", () => {
  const at = new Date(2026, 11, 23, 17, 13).getTime();
  assert.deepEqual(edition(at, at), { text: "Hub Windows mới nhất", old: false });
  assert.deepEqual(edition(at + 1, at), { text: "Hub Windows mới nhất", old: false });
  const old = edition(at, at + 1);
  assert.equal(old.old, true);
  assert.match(old.text, /17:13.*23\/12.*đang có bản mới hơn/);
  assert.deepEqual(edition(undefined, at), { text: "", old: true });
  // Started from the source, or a website without a package.
  assert.deepEqual([edition(0, at), edition(at, undefined), edition(undefined, undefined)], [null, null, null]);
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
  // Nothing is synced on this one, so there is no news to wait for.
  const none = { ...d("b", 1), mirror: [] };
  assert.equal(lookedAgain([d("a", 1), none], [d("a", 2), none], now), true);
  assert.deepEqual([syncing([d("a", 1), none], now).length, syncing([none], now).length], [1, 1]);
});
