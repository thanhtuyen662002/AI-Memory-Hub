// The room as the page draws it: which request a row belongs to, what its lines
// say, and who a message goes to. The page is bundled as for a browser, its logos left out.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mock, test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

// What the page asks a browser for while it loads.
Object.assign(globalThis, {
  location: { hash: "" }, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }),
  document: { documentElement: { dataset: {} }, cookie: "", querySelector() {} },
});
const dir = mkdtempSync(join(tmpdir(), "hub-feed-")), outfile = join(dir, "page.cjs");
await build({
  outfile,
  stdin: {
    contents: `export { Turn, exchanges, facts, nobody, requestOf, when } from "./src/feed.tsx"; export { Live } from "./src/live.tsx"; export { bytesOf, textOf } from "./src/hub.ts";
      export { SyncLine, Threads, syncState } from "./src/sidebar.tsx"; export { gist } from "./src/panel.tsx"; export { scanTags } from "./src/mentions.mjs";
      export { decode, named, readdress, suggested } from "./src/composer.tsx";
      export { createElement as h } from "react"; export { renderToStaticMarkup } from "react-dom/server";`,
    resolveDir: fileURLToPath(new URL("..", import.meta.url)),
  },
  bundle: true, format: "cjs", platform: "node", jsx: "automatic", logLevel: "error",
  define: { "import.meta.env.MODE": '"finora"', "process.env.NODE_ENV": '"production"' },
  plugins: [{ name: "logos", setup: (b) => {
    b.onLoad({ filter: /catalog\.ts$/ }, () => ({ contents: 'export const logo = () => "";' }));
    b.onResolve({ filter: /\.svg\?inline$/ }, ({ path }) => ({ path, namespace: "picture" }));
    b.onLoad({ filter: /./, namespace: "picture" }, () => ({ contents: 'export default "";' }));
  } }],
});
const { Turn, Live, SyncLine, Threads, exchanges, facts, nobody, requestOf, when, bytesOf, textOf, syncState, gist, scanTags, decode, named, readdress, suggested, h, renderToStaticMarkup } =
  createRequire(import.meta.url)(outfile);
rmSync(dir, { recursive: true, force: true });
// The words of a part of the page, as a reader sees them.
const read = (...part) => renderToStaticMarkup(h(...part)).replace(/<[^>]*>/g, "").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
const turn = (x, more) => [Turn, { x, last: true, live: false, accounts: [], acts: {}, notes: new Map(), ...more }];

let clock = Date.UTC(2026, 11, 1);
const row = (id, type, more) => ({ id, type, at: (clock += 1000), source: "codex", alias: "Mây", text: "", task: "t", project: "Shop", ...more });
const ids = (list) => list.map((e) => e.id);
const saves = { state: "done", text: "Kiểm thử đạt.", took: 9000 };
// A message, its approved plan and how that ended. The run of a plan has the id
// of the plan row, as agent/vps-run.mjs writes it.
const build2 = (n, end) => [
  row("ask" + n, "user", { text: "Việc " + n }),
  row("go" + n, "start", { run: "ask" + n }),
  row("say" + n, "answer", { run: "ask" + n, conclusion: true, text: "Kế hoạch " + n }),
  row("plan" + n, "plan", { run: "ask" + n, steps: [{ source: "codex", task: "Viết", write: true }] }),
  row("wait" + n, "finish", { run: "ask" + n, state: "approval", ref: "plan" + n }),
  row("yes" + n, "decision", { run: "plan" + n, ref: "plan" + n, state: "granted" }),
  row("begin" + n, "start", { run: "plan" + n }),
  row("edit" + n, "answer", { run: "plan" + n, text: "Đã viết " + n }),
  row("end" + n, "finish", { run: "plan" + n, ref: "plan" + n, ...end }),
];
const talk = () => [
  ...build2(1, { state: "unverified", text: "Chưa lưu, còn 1 bài kiểm thử không đạt.", draft: "d1" }),
  ...build2(2, { ...saves, saved: ["b.mjs"], save: "s2" }),
];
// The draft of the first request goes on. Its run has the id of the old end.
const more = [
  row("again", "start", { run: "end1" }),
  row("edit3", "answer", { run: "end1", text: "Đã sửa bài kiểm thử" }),
  row("test3", "test", { run: "end1", source: "test", ok: true, text: "# pass 6" }),
];

test("a draft that goes on works and ends in its own request, not in the newest one", () => {
  const before = exchanges(talk());
  assert.deepEqual(before.map((x) => x.end.id), ["end1", "end2"]);

  const [first, last, none] = exchanges([...talk(), ...more]);
  assert.equal(none, undefined);
  assert.deepEqual(ids(first.work).slice(-2), ["edit3", "test3"]);
  assert.deepEqual([ids(last.work), ids(last.answers), last.end.id], [ids(before[1].work), ids(before[1].answers), "end2"]);
  // While it runs, this is where the page shows it.
  assert.equal(requestOf([first, last], "end1"), first);

  const done = exchanges([...talk(), ...more, row("end3", "finish", { run: "end1", ref: "plan1", ...saves, saved: ["a.mjs"], save: "s1" })]);
  assert.deepEqual(done.map((x) => x.end.id), ["end3", "end2"]);
  const shown = done.map((x, i) => read(...turn(x, { last: !!i })));
  assert.match(shown[0], /Đã lưu 1 tệp.*a\.mjs.*Hoàn tác/);
  assert.match(shown[1], /Đã lưu 1 tệp.*b\.mjs.*Hoàn tác/);
  // Put back later, it says so there too.
  const back = exchanges([...talk(), ...more, row("end3", "finish", { run: "end1", ...saves, saved: ["a.mjs"], save: "s1" }), row("back", "undone", { run: "end1", ref: "end3" })]);
  assert.deepEqual(back.map((x) => !!x.undone), [true, false]);
});

test("a message to the AIs at work and its file belong to the request they work on", () => {
  const said = row("say", "user", { live: true, run: "end1", text: "Nhớ mã hết hạn" });
  const [first, last] = exchanges([...talk(), ...more, said, row("file", "artifact", { ref: "say", name: "ma.csv", text: "Tệp đầu vào · ma.csv" })]);
  assert.equal(first.work.at(-1).id, "say");
  assert.deepEqual([ids(first.files), ids(last.files), last.end.id], [["file"], [], "end2"]);
});

test("an old draft can go on twice, be dropped, or its plan be approved late", () => {
  const cut = row("end3", "finish", { run: "end1", ref: "plan1", state: "cancelled", draft: "end1" });
  const twice = exchanges([...talk(), ...more, cut, row("edit4", "answer", { run: "end3", text: "Lần hai" }), row("end4", "finish", { run: "end3", ref: "plan1", ...saves })]);
  assert.deepEqual(twice.map((x) => x.end.id), ["end4", "end2"]);
  assert.equal(twice[0].work.at(-1).id, "edit4");

  const dropped = exchanges([...talk(), row("bin", "finish", { run: "plan1", state: "declined", ref: "end1", text: "Đã bỏ bản nháp." })]);
  assert.deepEqual(dropped.map((x) => x.end.id), ["bin", "end2"]);

  const [asked, , , plan, wait, ...late] = build2(3, { ...saves });
  const failed = [row("ask4", "user", { text: "Gọi hụt" }), row("lost", "finish", { run: "ask4", state: "failed", text: "Mất kết nối." })];
  assert.deepEqual(exchanges([asked, plan, wait, ...failed, ...late]).map((x) => x.end.id), ["end3", "lost"]);
});

test("rows of older versions and of runs on a PC stay with the message above them", () => {
  const list = exchanges([
    row("u1", "user", { text: "Một" }), row("a1", "answer", { run: "ticket-1", text: "Xong một" }), row("f1", "finish", { run: "ticket-1", state: "done" }),
    row("u2", "user", { text: "Hai" }), row("a2", "answer", { run: "ticket-2", text: "Xong hai" }), row("f2", "finish", { run: "ticket-2", state: "done" }),
    row("x", "answer", { text: "Không có tên lượt" }),
  ]);
  assert.deepEqual(list.map((x) => [ids(x.answers), x.end.id]), [[["a1"], "f1"], [["a2", "x"], "f2"]]);
  assert.equal(requestOf(list, "ticket-1"), list[1]);
  assert.equal(requestOf([], "ticket-1"), undefined);
});

test("the names of new tasks and the sentence after them are kept apart", () => {
  const e = row("a", "answer", { text: "Mình chia hai phần làm song song.", to: [{ tag: "Mây_1", name: "Tìm lỗi phiên" }, { tag: "Mây_2", name: "Liệt kê tệp liên quan" }] });
  const [x] = exchanges([row("u", "user", { text: "Rà soát" }), e, row("b", "answer", { conclusion: true, text: "Xong." })]);
  assert.match(read(...turn(x, { live: true })), /Mây → Tìm lỗi phiên, Liệt kê tệp liên quan: Mình chia hai phần làm song song\./);
});

test("an answer from another app is headed by that app", () => {
  const head = (more) => {
    const [x] = exchanges([row("u", "import", { role: "user", text: "Chào", source: "openai", ...more }), row("a", "import", { role: "assistant", text: "Chào bạn", source: "openai", ...more })]);
    return read(...turn(x));
  };
  assert.match(head({ alias: "Chính" }), /ChatGPT\d\d:\d\d \d\d\/\d\d.*Chào bạn/);
  assert.doesNotMatch(head({ alias: "Chính" }), /Chính/);
  assert.match(head({ alias: "Gói công ty" }), /ChatGPT · Gói công ty/);
});

test("a long list shows its first part, and the open conversation all the same", () => {
  const list = Array.from({ length: 450 }, (_, i) => ({ id: "t" + i, title: "Chuyện " + i, at: 0, state: "saved" }));
  const draw = (n, task) => renderToStaticMarkup(h(Threads, { list: list.slice(0, n), room: { task }, open() {} }));
  const count = (html) => html.match(/class="thread[ "]/g).length;
  assert.deepEqual([count(draw(100)), draw(100).includes("Xem thêm")], [100, false]);
  assert.match(draw(130, "t3"), /Xem thêm 30 cuộc/);
  const html = draw(450, "t400");
  assert.deepEqual([count(html), html.includes("Chuyện 400")], [101, true]);
  assert.match(html, /Xem thêm 200 cuộc/);
});

test("the line at the bottom tells a lost connection apart from what the owner can change", () => {
  const line = (data) => read(SyncLine, { data: { machines: [], online: true, issue: "", ...data }, go() {} });
  assert.equal(line({}), "Đồng bộ với máy tính");
  assert.equal(line({ online: false, issue: "Chưa gửi được lên VPS. Dữ liệu vẫn nằm trên máy này." }), "Đang nối lại máy chủ");
  assert.equal(line({ online: false, full: true, issue: "Chỗ lưu của bạn trên web đã đầy." }), "Web đã hết chỗ lưu");
  assert.equal(line({ issue: "Chưa sao lưu được dữ liệu trên máy này. Kiểm tra dung lượng ổ đĩa." }), "Chưa sao lưu được");
});

test("the state of the sync comes before the name, and only PCs with files in sync count", () => {
  const pc = (name, more) => ({ id: name, name, live: true, files: 3, waiting: 0, ...more });
  const says = (...list) => Object.values(syncState(list)).filter(Boolean).join(" / ");
  assert.equal(says(pc("PC-A")), "Đang đồng bộ · PC-A / good");
  assert.equal(says(pc("PC-A"), pc("PC-B")), "Đang đồng bộ · 2 máy / good");
  assert.equal(says(pc("PC-A"), pc("PC-B", { files: 0 }), pc("PC-C", { live: false })), "Đang đồng bộ · PC-A / good");
  assert.equal(says(pc("PC-A", { files: 0 })), "Chưa đồng bộ · PC-A");
  assert.equal(says(pc("PC-A", { live: false })), "Ngoại tuyến · PC-A");
  assert.equal(says(pc("PC-A", { live: false }), pc("PC-B", { live: false })), "Ngoại tuyến · 2 máy");
  assert.equal(says(pc("PC-A"), pc("PC-B", { issue: "Đầy ổ đĩa." })), "Cần kiểm tra · PC-B / warn");
  assert.equal(says(pc("PC-A", { waiting: 2 })), "2 tệp cần bạn chọn / warn");
});

const team = [["Codex_1", "Codex 1"], ["Codex_2", "Codex 2 🌸"], ["Hoa_Mai", "Hoa Mai"], ["Mây", "Mây ☁️"], ["Bơ", "Bơ 🥑"], ["Codex", "Codex"]]
  .map(([tag, name]) => ({ id: tag, tag, name, agent: "codex" }));
test("a name typed as it is written, or without its marks, calls that AI and no other", () => {
  const called = (text) => {
    const same = named(text, team);
    assert.equal(same.length, text.length);
    return scanTags(same, team).found.map((f) => f.profile?.id);
  };
  assert.deepEqual(called("@Codex 2 xem giúp mình"), ["Codex_2"]);
  assert.deepEqual(called("@codex_2: xem"), ["Codex_2"]);
  assert.deepEqual(called("@hoa mai, @bo và @may so sánh"), ["Hoa_Mai", "Bơ", "Mây"]);
  // The longest name first. A number that belongs to the sentence is not a name.
  assert.deepEqual(called("@Codex 25 dòng này sai"), ["Codex"]);
  assert.deepEqual(called("@Codex 2🌸 xem"), ["Codex_2"]);
  // Nobody is called this, so nothing changes and the box says so.
  for (const text of ["@Lan xem", "@Hoa xem", "@Mấy giờ rồi", "gửi a@bo.vn"]) assert.equal(named(text, team), text);
  assert.match(scanTags("@Lan xem", team).problem, /Không tìm thấy @Lan/);
  // Two names that differ in their marks only: without marks nobody can tell.
  const two = [{ tag: "Bơ", name: "Bơ" }, { tag: "Bò", name: "Bò" }];
  assert.deepEqual(["@bo xem", "@bò xem", "@BƠ xem"].map((t) => named(t, two)), ["@bo xem", "@Bò xem", "@Bơ xem"]);
});

test("the list after @ finds names without marks and by the name of the program", () => {
  const find = (q) => suggested(q, team).map((p) => p.tag);
  assert.deepEqual(find("ma"), ["Mây"]);
  assert.deepEqual(find("bơ"), ["Bơ"]);
  assert.deepEqual(find("hoa m"), ["Hoa_Mai"]);
  assert.deepEqual(find("codex 2"), ["Codex_2"]);
  assert.equal(find("cod").length, team.length);
  assert.deepEqual(find("lan"), []);
});

test("choosing another AI at work replaces the name and keeps the text", () => {
  const to = (text) => readdress(text, team, team[1]);
  assert.equal(to("nhớ mã hết hạn"), "@Codex 2 🌸 nhớ mã hết hạn");
  assert.equal(to("@Mây ☁️ nhớ mã hết hạn"), "@Codex 2 🌸 nhớ mã hết hạn");
  assert.equal(to("@hoa mai nhớ hỏi @Bơ"), "@Codex 2 🌸 nhớ hỏi @Bơ");
});

test("a table saved by Excel or an old program is read, a picture is not", () => {
  const read = (...bytes) => decode(new Uint8Array(bytes.flat()));
  const wide = [...Buffer.from("\uFEFFMón\t29.000\r\n", "utf16le")];
  assert.equal(read(wide), "Món\t29.000\r\n");
  assert.equal(read([...Buffer.from("Cà phê sữa đá")]), "Cà phê sữa đá");
  // Windows-1258 writes some marks as a sign of their own.
  assert.equal(read([0x54, 0x69, 0xea, 0xec, 0x6e, 0x67, 0x20, 0x56, 0x69, 0xea, 0xf2, 0x74]), "Tiếng Việt");
  assert.equal(read([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]), undefined);
  assert.equal(read([0x50, 0x4b, 3, 4, 0x14, 0, 6, 0]), undefined);
});

test("a time that is not of today names its day", () => {
  mock.timers.enable({ apis: ["Date"], now: new Date(2026, 11, 22, 21, 5) });
  try {
    const at = (...parts) => when(+new Date(...parts));
    assert.equal(at(2026, 11, 22, 0, 4), "00:04");
    assert.equal(at(2026, 11, 21, 23, 59), "23:59 hôm qua");
    assert.equal(at(2026, 11, 23, 5, 0), "05:00 ngày mai");
    assert.equal(at(2026, 11, 16, 20, 22), "20:22 16/12");
    assert.equal(at(2025, 2, 6, 21, 26), "21:26 06/03/2025");
  } finally {
    mock.timers.reset();
  }
});

test("a request sent again stands there once, with its newest try", () => {
  const lost = (n, text = "Tính tiền lưu trữ") => [row("q" + n, "user", { text }), row("z" + n, "finish", { run: "q" + n, state: "failed", error: "login", text: "Mây cần đăng nhập lại." })];
  const good = [row("q3", "user", { text: "Tính tiền lưu trữ" }), row("a3", "answer", { run: "q3", conclusion: true, text: "58.000 đồng." }), row("z3", "finish", { run: "q3", state: "done" })];
  const list = exchanges([...lost(1), ...lost(2), ...good]);
  assert.deepEqual(list.map((x) => x.id), ["q3"]);
  // A search that finds the older row still leads here.
  assert.equal(list[0].rows.has("q1") && list[0].rows.has("z2"), true);
  assert.deepEqual(exchanges([...lost(1, "Việc khác"), ...good]).map((x) => x.id), ["q1", "q3"]);
  // With another file it is another request.
  const file = row("f", "artifact", { ref: "q1", name: "gia.csv", text: "Tệp đầu vào · gia.csv" });
  assert.deepEqual(exchanges([...lost(1), file, ...good]).map((x) => x.id), ["q1", "q3"]);
  assert.deepEqual(exchanges([...lost(1), ...lost(2)]).map((x) => x.id), ["q2"]);
});

const failed = (more) => exchanges([row("u", "user", { text: "Việc" }), row("e", "finish", { run: "u", state: "failed", ...more })])[0];
test("a run that nobody could take says what to do, and only at the newest request", () => {
  const login = failed({ error: "login", text: "Mở Cài đặt → Tài khoản AI để đăng nhập." });
  const says = (all) => read(...turn(login, { none: nobody(all, "Shop") }));
  assert.match(says([]), /Chưa có tài khoản AI nào\. Kết nối một tài khoản rồi bấm Gửi lại\.Kết nối tài khoản AIGửi lại/);
  assert.match(says([{ enabled: false }]), /Mọi tài khoản AI đang tắt trong Shop\. Bật một tài khoản rồi bấm Gửi lại\.Mở Tài khoản AI/);
  assert.match(says([{ state: "login" }]), /đều cần đăng nhập lại.*Đăng nhập lạiGửi lại/);
  // One of them can answer, or nothing is known yet: the words of the Hub stay.
  for (const all of [undefined, [{ state: "login" }, { state: "ready" }]]) assert.match(says(all), /Mở Cài đặt → Tài khoản AI để đăng nhập\.Đăng nhập lại/);
  assert.doesNotMatch(read(...turn(login, { last: false })), /Đăng nhập lại|Gửi lại/);
  // Where that button is not offered, the words of the Hub tell what to do.
  const draft = failed({ error: "login", account: "Mây", draft: "n1", text: "Chưa lưu: Mây cần đăng nhập lại. Bản nháp được giữ lại." });
  assert.match(read(...turn(draft, {})), /Chưa lưu: Mây cần đăng nhập lại\. Bản nháp được giữ lại\..*Làm tiếp/);
  const part = failed({ state: "partial", error: "login", account: "Bơ", text: "Còn phần chưa xong. Nhắn tiếp để làm tiếp." });
  assert.match(read(...turn(part, {})), /Nhắn tiếp để làm tiếp\./);
  for (const x of [draft, part]) assert.doesNotMatch(read(...turn(x, {})), /Gửi lại/);

  const at = Date.now() + 3600000, account = (name, more) => ({ id: name, tag: name, name, state: "blocked", left: 0, ...more });
  const quota = read(...turn(failed({ error: "quota", text: "Mây đã hết hạn mức." }), {
    accounts: [account("Mây", { reset: at + 9e6 }), account("Bơ", { reset: at }), account("Quế", { method: "api", reset: at - 1000 }), account("Mochi", { state: "ready", left: 40, reset: at - 2000 })],
  }));
  const told = read(...turn(failed({ error: "quota", text: "Các tài khoản AI đều đã hết hạn mức. Sớm nhất dùng lại được lúc 02:21." }), { accounts: [account("Bơ", { reset: at })] }));
  assert.equal(told.match(/Sớm nhất/g).length, 1);
  assert.match(quota, new RegExp("Sớm nhất là Bơ, dùng lại được lúc " + when(at) + "\\.Xem hạn mức"));
});

test("a plan the owner refused, a dropped draft and an edit without changes end in their own words", () => {
  const plan = [row("u", "user", { text: "Việc" }), row("p", "plan", { run: "u", steps: [] })];
  const end = (more) => read(...turn(exchanges([...plan, row("e", "finish", { run: "u", ...more })])[0]));
  assert.match(end({ state: "declined", ref: "p", text: "Chưa có tệp nào thay đổi." }), /Bạn chọn không làm\. Chưa có tệp nào thay đổi\.Lập lại kế hoạch$/);
  assert.match(end({ state: "declined", ref: "e0", text: "Đã bỏ bản nháp. Chưa có tệp nào thay đổi." }), /Đã bỏ bản nháp\. Chưa có tệp nào thay đổi\.Gửi lại$/);
  for (const state of ["done", "partial"]) assert.match(end({ state, ref: "p", text: "Không cần sửa thêm." }), /Không cần sửa thêm\.$/);
  assert.match(end({ state: "unverified", ref: "p", draft: "d", text: "Chưa lưu.", missing: ["Thiếu bài kiểm thử."] }), /Thiếu bài kiểm thử\.Làm tiếpXem bản nhápBỏ$/);
});

test("files outside the plan lead to a new plan, not back to the same draft", () => {
  const end = (more) => read(...turn(exchanges([row("u", "user", { text: "Việc" }), row("p", "plan", { run: "u", steps: [] }), row("e", "finish", { run: "u", ref: "p", text: "Chưa lưu.", need: ["gia.js"], ...more })])[0]));
  assert.match(end({ state: "unverified", draft: "d" }), /Chưa lưu\.Lập lại kế hoạchXem bản nhápBỏ$/);
  assert.match(end({ state: "partial" }), /Chưa lưu\.Lập lại kế hoạch$/);
});

test("who did not answer is named above a plan that waits", () => {
  const end = (missing) => read(...turn(exchanges([row("u", "user", { text: "Việc" }), row("e", "finish", { run: "u", state: "approval", text: "Kế hoạch sửa 1 tệp đang chờ bạn duyệt.", missing })])[0]));
  assert.match(end(["Bơ chưa xong: cần đăng nhập lại"]), /Bơ chưa xong: cần đăng nhập lại$/);
  assert.doesNotMatch(end(undefined), /chờ bạn duyệt/);
});

test("what another app asks for is a request of its own", () => {
  const list = exchanges([row("u", "user", { text: "Hỏi" }), row("a", "answer", { text: "Đáp" }), row("r", "request", { source: "claudecode", text: "Sửa giá" })]);
  assert.deepEqual(list.map((x) => x.ask.id), ["u", "r"]);
  assert.match(read(...turn(list[1])), /Sửa giá/);
});

test("the bookmark shows what is kept, and a note that is gone is not named any more", () => {
  const [x] = exchanges([row("u", "user", { text: "Hỏi" }), row("a", "answer", { text: "Giá lưu bằng đồng.", remembered: [{ id: "n1", text: "Giá theo đồng" }] })]);
  const draw = (notes) => renderToStaticMarkup(h(...turn(x, { notes: new Map(notes) })));
  assert.match(draw([]), /aria-label="Ghi nhớ"/);
  assert.doesNotMatch(draw([]), /Giá theo đồng/);
  assert.match(draw([["Giá lưu bằng đồng.", "n2"], ["n2", "n2"]]), /aria-label="Đã ghi nhớ, bấm để bỏ"/);
  assert.match(draw([["Giá theo đồng", "n1"], ["n1", "n1"]]), /Đã ghi nhớ: Giá theo đồng/);
});

test("model, time and tokens wait behind a button, unless another model answered", () => {
  const draw = (reported) => read(...turn(exchanges([
    row("u", "user", { text: "Hỏi" }), row("a", "answer", { text: "Đáp", tuning: { model: "sonnet" }, reported, usage: { input: 18000, output: 800 } }), row("e", "finish", { run: "u", state: "done", took: 2000 }),
  ])[0]));
  assert.doesNotMatch(draw("claude-sonnet-5"), /token|giây/);
  assert.match(draw("claude-haiku-5"), /claude-haiku-5 · 2 giây · 18,8k token/);
  // What nobody chose is told as well, and nothing is told twice or made up.
  for (const [tuning, reported, line] of [
    [{ model: "gpt-6.2-sol", effort: "high", speed: "fast" }, "gpt-6.2-sol", "gpt-6.2-sol · Suy luận Cao · Tốc độ nhanh"],
    [{ model: "gpt-6.2-sol", effort: "minimal", speed: "standard" }, undefined, "gpt-6.2-sol"],
    [{ model: "gemini-4-neon", effort: "medium" }, "gemini-4-neon-medium", "gemini-4-neon-medium"],
    [{ effort: "high" }, undefined, ""], [undefined, undefined, ""],
  ]) assert.equal(facts({ tuning, reported }), line);
});

test("the details say where the time of an answer went", () => {
  const draw = (more, took = 12000) => read(...turn(exchanges([
    row("u", "user", { text: "Hỏi" }), row("a", "answer", { text: "Đáp", tuning: { model: "x" }, reported: "y", ...more }), row("e", "finish", { run: "u", state: "done", took }),
  ])[0]));
  assert.match(draw({ pace: { open: 1500, think: 7000, write: 2300 } }), /12 giây.*Hub chuẩn bị 1,2 giây · mở AI 1,5 giây · AI suy nghĩ 7 giây · AI viết 2,3 giây/);
  // Without news from the program there is one part less, and older answers have none.
  assert.match(draw({ pace: { open: 0, think: 11000, write: 0 } }), /Hub chuẩn bị 1 giây · AI suy nghĩ 11 giây/);
  assert.doesNotMatch(draw({ pace: { open: 0, think: 11000, write: 0 } }), /mở AI|AI viết/);
  assert.doesNotMatch(draw({}), /chuẩn bị/);
});

test("a long note shows its first lines without the signs of Markdown", () => {
  assert.equal(gist("## Giá\n\n**Theo đồng**, không dùng `float`.\n\n| Món | Giá |\n|---|---:|\n| Trà | 9 |\n\n- Một\n- Hai\n\n```js\nconst a = 1;\n```"), "Giá\nTheo đồng, không dùng float.\nMón · Giá\nTrà · 9\nMột\nHai\nconst a = 1;");
  assert.equal(gist("Giá luôn lưu bằng số nguyên."), "Giá luôn lưu bằng số nguyên.");
});

test("the one who waits names the others as the same block shows them", () => {
  const seat = (tag, name, more) => ({ tag, name, agent: "codex", role: "helper", state: "working", step: "Đang đọc", partial: "", ...more });
  const members = [
    seat("Mây", "Mây ☁️", { role: "lead", state: "waiting", waitingFor: ["Mây_1", "Mây_2", "Mochi"] }),
    seat("Mây_1", "Tìm lỗi phiên"), seat("Mây_2", "Liệt kê tệp liên quan"), seat("Mochi", "Mochi 🍡", { role: "member" }),
  ];
  const text = read(Live, { running: { source: "codex", partial: "", step: "", crew: { used: 2, limit: 10, members } }, accounts: [] });
  assert.match(text, /Chờ Tìm lỗi phiên, Liệt kê tệp liên quan, Mochi 🍡/);
  assert.doesNotMatch(text, /@Mây/);
});

test("the AIs at work say who writes, and how many turns are left when it gets close", () => {
  const seat = (tag, state) => ({ tag, name: tag, agent: "codex", role: "lead", state, step: "", partial: "" });
  const draw = (used, state) => read(Live, { accounts: [], running: { source: "codex", partial: "", step: "", live: { tag: "Mây", name: "Mây", agent: "codex", text: "Có hai chỗ" }, crew: { used, limit: 10, members: [seat("Mây", state), seat("Mochi", "working")] } } });
  assert.match(draw(3, "working"), /Mâyđang viếtCó hai chỗ/);
  assert.doesNotMatch(draw(3, "waiting"), /đang viết/);
  assert.match(draw(3, "waiting"), /MâyCó hai chỗ/);
  assert.deepEqual([7, 8, 9, 10].map((n) => draw(n, "working").match(/Còn \d lượt AI|Lượt AI cuối/)?.[0]), [undefined, "Còn 2 lượt AI", "Còn 1 lượt AI", "Lượt AI cuối"]);
  // One AI alone has no list of members to look at.
  assert.match(read(Live, { accounts: [], running: { source: "codex", partial: "Đang nghĩ", step: "" } }), /đang viết/);
});

test("a file is shown only when its text makes the same file again", () => {
  const same = (text) => assert.equal(textOf(bytesOf(Buffer.from(text).toString("base64"))), text);
  same("\uFEFFMón,Giá\r\nCà phê sữa,29000\r\n");
  same("");
  assert.deepEqual([...bytesOf("/wAB")], [255, 0, 1]);
  for (const bytes of [[0x43, 0xe0, 0x20], [0x50, 0x4b, 0, 1]]) assert.equal(textOf(new Uint8Array(bytes)), undefined);
});

test("a name that stands in the text is not said again below it", () => {
  const says = (text) => read(...turn(exchanges([row("u", "user", { text, people: ["Mây", "Bơ"] })])[0]));
  // On another computer the accounts of the web are not known.
  assert.doesNotMatch(says("@Mây @Bơ xem giúp"), /Gửi @/);
  assert.match(says("Xem giúp"), /Gửi @Mây, @Bơ/);
});
