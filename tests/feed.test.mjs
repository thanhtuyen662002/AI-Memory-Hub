// The conversation as the page draws it: which request a row belongs to, and
// what its lines say. The page is bundled as for a browser, its logos left out.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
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
    contents: `export { Turn, exchanges, requestOf } from "./src/feed.tsx"; export { Live } from "./src/live.tsx"; export { bytesOf, textOf } from "./src/hub.ts";
      export { SyncLine, Threads } from "./src/sidebar.tsx";
      export { createElement as h } from "react"; export { renderToStaticMarkup } from "react-dom/server";`,
    resolveDir: fileURLToPath(new URL("..", import.meta.url)),
  },
  bundle: true, format: "cjs", platform: "node", jsx: "automatic", logLevel: "error",
  define: { "import.meta.env.MODE": '"finora"', "process.env.NODE_ENV": '"production"' },
  plugins: [{ name: "logos", setup: (b) => b.onLoad({ filter: /catalog\.ts$/ }, () => ({ contents: 'export const logo = () => "";' })) }],
});
const { Turn, Live, SyncLine, Threads, exchanges, requestOf, bytesOf, textOf, h, renderToStaticMarkup } = createRequire(import.meta.url)(outfile);
rmSync(dir, { recursive: true, force: true });
// The words of a part of the page, as a reader sees them.
const read = (...part) => renderToStaticMarkup(h(...part)).replace(/<[^>]*>/g, "").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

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
  const shown = done.map((x, i) => read(Turn, { x, last: !!i, live: false, accounts: [], acts: {} }));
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
  assert.match(read(Turn, { x, last: true, live: true, accounts: [], acts: {} }), /Mây → Tìm lỗi phiên, Liệt kê tệp liên quan: Mình chia hai phần làm song song\./);
});

test("an answer from another app is headed by that app", () => {
  const head = (more) => {
    const [x] = exchanges([row("u", "import", { role: "user", text: "Chào", source: "openai", ...more }), row("a", "import", { role: "assistant", text: "Chào bạn", source: "openai", ...more })]);
    return read(Turn, { x, last: true, live: false, accounts: [], acts: {} });
  };
  assert.match(head({ alias: "Chính" }), /ChatGPT\d\d:\d\d.*Chào bạn/);
  assert.doesNotMatch(head({ alias: "Chính" }), /Chính/);
  assert.match(head({ alias: "Gói công ty" }), /ChatGPT · Gói công ty/);
});

test("a long list shows its first part, and the open conversation all the same", () => {
  const list = Array.from({ length: 450 }, (_, i) => ({ id: "t" + i, title: "Chuyện " + i, at: 0, state: "saved" }));
  const draw = (n, task) => renderToStaticMarkup(h(Threads, { list: list.slice(0, n), room: { task }, open() {} }));
  const count = (html) => html.match(/class="thread[ "]/g).length;
  assert.deepEqual([count(draw(100)), draw(100).includes("Xem thêm")], [100, false]);
  assert.match(draw(130, "t3"), /Xem thêm 30 cuộc trò chuyện/);
  const html = draw(450, "t400");
  assert.deepEqual([count(html), html.includes("Chuyện 400")], [101, true]);
  assert.match(html, /Xem thêm 200 cuộc trò chuyện/);
});

test("the line at the bottom tells a lost connection apart from what the owner can change", () => {
  const line = (data) => read(SyncLine, { data: { machines: [], online: true, issue: "", ...data }, go() {} });
  assert.equal(line({}), "Đồng bộ với máy tính");
  assert.equal(line({ online: false, issue: "Chưa gửi được lên VPS. Dữ liệu vẫn nằm trên máy này." }), "Đang nối lại máy chủ");
  assert.equal(line({ online: false, full: true, issue: "Chỗ lưu của bạn trên web đã đầy." }), "Web đã hết chỗ lưu");
  assert.equal(line({ issue: "Chưa sao lưu được dữ liệu trên máy này. Kiểm tra dung lượng ổ đĩa." }), "Chưa sao lưu được");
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

test("a file is shown only when its text makes the same file again", () => {
  const same = (text) => assert.equal(textOf(bytesOf(Buffer.from(text).toString("base64"))), text);
  same("\uFEFFMón,Giá\r\nCà phê sữa,29000\r\n");
  same("");
  assert.deepEqual([...bytesOf("/wAB")], [255, 0, 1]);
  for (const bytes of [[0x43, 0xe0, 0x20], [0x50, 0x4b, 0, 1]]) assert.equal(textOf(new Uint8Array(bytes)), undefined);
});
