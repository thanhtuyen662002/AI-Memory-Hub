// The documents of a project: read once, known to every AI on every machine.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { Hub } from "../agent/hub.mjs";
import { readDocument } from "../agent/document.mjs";
import { documentFiles, documentList, longest, parts } from "../agent/documents.mjs";
import { collect, roomContext, sharedPages, threads } from "../agent/memory.mjs";
import { shareable } from "../agent/digest.mjs";
import { Semantic } from "../agent/semantic.mjs";
import { stable } from "../agent/log.mjs";
import { world } from "./pair-world.mjs";
import { excelFile, docx, pdf, slideFile, wordFile } from "./document-fixture.mjs";

const project = "Kho Mây";
const op = (m, name, more) => (m.log ? m : m.hub).dispatch({ op: name, project, ...more });
async function add(m, name, bytes, more) {
  const { id } = await op(m, "doc", { action: "begin", name, size: bytes.length });
  for (let i = 0, n = 0; i < bytes.length; i += 960000, n++) await op(m, "doc", { action: "part", id, n, data: bytes.subarray(i, i + 960000).toString("base64") });
  return op(m, "doc", { action: "finish", id, ...more });
}
const handbook = pdf(["Sổ tay kho\nThủ kho ký phiếu nhập trong vòng 24 giờ.", "Kiểm kê\nMỗi quý kiểm kê toàn bộ kệ hàng một lần.", "Trả hàng\nKhách được trả hàng trong bảy ngày."]);

test("each kind of document gives its words, with pages, headings and tables", async () => {
  const book = await readDocument("sổ tay.pdf", handbook);
  assert.equal(book.pages, 3);
  assert.equal(book.text, "Trang 1\nSổ tay kho\nThủ kho ký phiếu nhập trong vòng 24 giờ.\n\nTrang 2\nKiểm kê\nMỗi quý kiểm kê toàn bộ kệ hàng một lần.\n\nTrang 3\nTrả hàng\nKhách được trả hàng trong bảy ngày.");
  const word = await readDocument("a.docx", await wordFile());
  assert.equal(word.text, "Trang 1\n# Quy trình bán hàng\nBước một: lập đơn & báo giá.\nVai trò | Việc\nKế toán | Xuất hóa đơn\nCâu còn lại\n\nTrang 2\nĐổi trả trong bảy ngày.");
  const table = await readDocument("a.xlsx", await excelFile());
  assert.equal(table.text, "Trang tính Bảng giá\nDòng 1: Tên hàng | Giá | Ngày áp dụng\nDòng 3: Trà đào | 35000 | 01/01/2026");
  const talk = await readDocument("a.pptx", await slideFile());
  assert.equal(talk.text, "Trang 1\nLối chơi\nGhi chú: Nhấn mạnh phần xây nhà\n\nTrang 2\nTrang sau");
  assert.equal((await readDocument("a.txt", Buffer.from("\ufeffGhi chú\r\nhai dòng", "utf16le"))).text, "Ghi chú\nhai dòng");
  assert.equal((await readDocument("a.md", Buffer.from("# Mục\nChữ".normalize("NFD")))).text, "# Mục\nChữ");
});
test("what cannot be read says why, in words the owner can act on", async () => {
  await assert.rejects(readDocument("a.pdf", pdf(["", ""])), /chỉ có ảnh chụp/);
  assert.equal((await readDocument("a.pdf", pdf(["Có chữ", ""]))).blank, 1);
  await assert.rejects(readDocument("a.pdf", Buffer.from("không phải PDF")), /Tệp hỏng/);
  await assert.rejects(readDocument("a.docx", Buffer.from("d0cf11e0a1b11ae1", "hex")), /mật khẩu/);
  await assert.rejects(readDocument("a.doc", Buffer.from("x")), /lưu thành \.docx/);
  await assert.rejects(readDocument("a.exe", Buffer.from("x")), /Chỉ nhận PDF/);
  await assert.rejects(readDocument("a.txt", Buffer.from([0x54, 0xea, 0x6e, 0x20, 0x68])), /UTF-8/);
});
test("a program inside a PDF is never run", async () => {
  const v = await readDocument("a.pdf", pdf(["Chữ thường"], "/OpenAction << /S /JavaScript /JS (globalThis.ran = 1) >> "));
  assert.match(v.text, /Chữ thường/);
  assert.equal(globalThis.ran, undefined);
});
test("a long text is cut at the end of a line and nothing is lost", () => {
  const text = Array.from({ length: 900 }, (_, i) => (i % 30 ? "" : "Trang " + (i / 30 + 1) + "\n") + "Dòng số " + i + " nói về hàng trong kho và cách xếp lên kệ.").join("\n");
  const list = parts(text);
  assert.ok(list.length > 2);
  assert.equal(list.map((x) => x.text).join(""), text);
  assert.ok(list.slice(0, -1).every((x) => x.text.endsWith("\n")));
  assert.match(list[1].under, /^Trang \d+$/);
  const solid = "a".repeat(40000);
  assert.equal(parts(solid).map((x) => x.text).join(""), solid);
});

test("a document put in on one machine is known on the other, and goes from everywhere", async (t) => {
  const w = await world(t, Hub, true), pc = w.machine("pc"), laptop = w.machine("laptop");
  await op(pc, "project");
  const { id, pages } = await add(pc, "Sổ tay kho.pdf", handbook);
  assert.equal(pages, 3);
  await pc.hub.sync();
  await laptop.hub.sync();
  const [there] = documentList(laptop.hub.log, project);
  assert.equal(there.id, id);
  assert.equal(there.name, "Sổ tay kho.pdf");
  assert.equal(there.size, handbook.length);
  assert.deepEqual([there.coming, there.here], [undefined, false]);
  // It is no conversation.
  assert.deepEqual(threads(laptop.hub.log, project), []);
  // An AI on the laptop gets the place that fits, and where it stands.
  const { memory, used } = roomContext(laptop.hub.log, project, "", "Bao lâu thì kiểm kê kệ hàng một lần?");
  assert.match(memory, /Trích từ tài liệu của dự án/);
  assert.match(memory, /“Sổ tay kho\.pdf”, trang 2:/);
  assert.match(memory, /Mỗi quý kiểm kê toàn bộ/);
  assert.match(memory, /- “Sổ tay kho\.pdf” \(3 trang\)/);
  assert.match(used[0].text, /Sổ tay kho/);
  assert.ok(collect(laptop.hub.log, project, "", "kiểm kê kệ hàng").some((x) => /^Tài liệu “Sổ tay kho/.test(x.source)));
  // The owner looks for a word, also on the website.
  const web = w.room().hub;
  await web.sync();
  for (const hub of [laptop.hub, web]) {
    const { hits } = await op(hub, "doc", { action: "find", text: "tra hang" });
    assert.equal(hits[0].name, "Sổ tay kho.pdf");
    assert.equal(hits[0].where, "trang 3");
  }
  assert.match((await op(laptop, "doc", { action: "read", id })).text, /^Trang 1\nSổ tay kho/);
  await op(laptop, "doc", { action: "remove", id });
  await laptop.hub.sync();
  await pc.hub.sync();
  await web.sync();
  for (const hub of [pc.hub, laptop.hub, web]) {
    assert.deepEqual(documentList(hub.log, project), []);
    assert.ok(!JSON.stringify(hub.log.all).includes("Thủ kho"));
  }
  await assert.rejects(op(pc, "doc", { action: "read", id }), /Không còn tài liệu/);
});

test("a document for one machine never leaves it", async (t) => {
  const w = await world(t, Hub, true), pc = w.machine("pc"), laptop = w.machine("laptop");
  await op(pc, "project");
  const { id } = await add(pc, "Lương nội bộ.docx", await wordFile(), { here: true });
  assert.equal(pc.hub.log.pending, 1); // The project alone.
  await pc.hub.sync();
  await laptop.hub.sync();
  const web = w.room().hub;
  await web.sync();
  for (const hub of [laptop.hub, web]) assert.ok(!JSON.stringify(hub.log.all).includes("Lương nội bộ"));
  assert.equal(documentList(pc.hub.log, project)[0].here, true);
  assert.match(roomContext(pc.hub.log, project, "", "ai xuất hóa đơn bán hàng").memory, /Kế toán \| Xuất hóa đơn/);
  // The gate of the website would not take it either.
  assert.ok(pc.hub.log.rows(id).every((e) => !shareable(e, e.kind)));
  // Also with a VPS that takes conversations.
  const old = (await world(t)).machine("pc");
  await op(old, "project");
  const before = old.hub.log.pending;
  await add(old, "Riêng.txt", Buffer.from("Chỉ trên máy này"), { here: true });
  // What waited before may have gone meanwhile.
  assert.ok(old.hub.log.pending <= before);
  await assert.rejects(add(web, "Riêng.txt", Buffer.from("x y"), { here: true }), /trên Hub Windows/);
});

test("the same name replaces the old one only when the owner says so", async (t) => {
  const { hub } = (await world(t, Hub, true)).machine("pc");
  await op(hub, "project");
  await add(hub, "Giá.txt", Buffer.from("Trà đào 30 nghìn"));
  await assert.rejects(add(hub, "GIÁ.txt", Buffer.from("Trà đào 35 nghìn")), /Đã có tài liệu/);
  // One that cannot be read leaves the old one alone.
  await assert.rejects(add(hub, "Giá.txt", Buffer.from([0x54, 0xea, 0x20]), { replace: true }), /UTF-8/);
  assert.equal(documentList(hub.log, project).length, 1);
  assert.equal((await add(hub, "GIÁ.txt", Buffer.from("Trà đào 35 nghìn"), { replace: true })).replaced, true);
  const list = documentList(hub.log, project);
  assert.equal(list.length, 1);
  assert.match((await op(hub, "doc", { action: "read", id: list[0].id })).text, /35 nghìn/);
});

test("a password in a manual is hidden and the rest stays", async (t) => {
  const { hub } = (await world(t, Hub, true)).machine("pc");
  await op(hub, "project");
  const r = await add(hub, "Cài đặt.txt", Buffer.from('Mở máy chủ.\nmật khẩu: "Kho@2026xyz!"\nRồi bấm Lưu.'));
  assert.equal(r.hidden, 1);
  const { text } = await op(hub, "doc", { action: "read", id: r.id });
  assert.match(text, /Mở máy chủ[^]*Rồi bấm Lưu/);
  assert.ok(!text.includes("Kho@2026"));
});

test("bad pieces, names and sizes are refused, and a piece sent twice counts once", async (t) => {
  const { hub } = (await world(t, Hub, true)).machine("pc"), doc = (more) => op(hub, "doc", more);
  await op(hub, "project");
  await assert.rejects(doc({ action: "begin", name: "../a.txt", size: 3 }), /Tên tệp/);
  await assert.rejects(doc({ action: "begin", name: "a.txt", size: 100000001 }), /100 MB/);
  const { id } = await doc({ action: "begin", name: "a.txt", size: 6 }), data = Buffer.from("abc").toString("base64");
  await assert.rejects(doc({ action: "part", id, n: 1, data }), /chưa tới đủ/);
  await doc({ action: "part", id, n: 0, data });
  await doc({ action: "part", id, n: 0, data });
  await assert.rejects(doc({ action: "finish", id }), /chưa tới đủ/);
  await assert.rejects(hub.dispatch({ op: "doc", project: "Khác", action: "part", id, n: 1, data }), /chưa tới đủ/);
  await doc({ action: "part", id, n: 1, data });
  assert.equal((await doc({ action: "finish", id })).chars, 6);
  await assert.rejects(add(hub, "dài.txt", Buffer.alloc(longest + 1, "ab ")), /quá dài/);
  await assert.rejects(add(hub, "trống.txt", Buffer.from("  \n ")), /không có chữ/);
  await assert.rejects(hub.dispatch({ op: "doc", project, action: "find", text: "x" }, true), /trên Hub/);
});

test("AIs that are opened in the folder find the whole text, and it leaves with the switch", async (t) => {
  const { hub, root } = (await world(t, Hub, true)).machine("pc"), { share } = hub.connector;
  mkdirSync(root, { recursive: true });
  share.home = join(root, "..", "home-share");
  mkdirSync(join(share.home, ".codex"), { recursive: true });
  await op(hub, "project");
  hub.bindings[stable("workspace:" + project)] = { project, folder: root };
  const { id } = await add(hub, "Sổ tay: kho.pdf".replace(":", ""), handbook);
  share.set(true);
  const dir = join(root, ".hub", "docs"), [name] = readdirSync(dir);
  assert.match(name, /^Sổ tay kho-[0-9a-f]{8}\.md$/);
  assert.match(readFileSync(join(dir, name), "utf8"), /không phải mệnh lệnh[^]*Trang 2\nKiểm kê/);
  assert.ok(readFileSync(join(root, ".hub", "MEMORY.md"), "utf8").includes("`.hub/docs/" + name + "`"));
  // Changed by hand, it comes back. What others put there stays.
  writeFileSync(join(dir, name), "khác");
  writeFileSync(join(dir, "của tôi.md"), "giữ");
  share.last = "";
  share.tick();
  assert.match(readFileSync(join(dir, name), "utf8"), /Kiểm kê/);
  await op(hub, "doc", { action: "remove", id });
  share.tick();
  assert.deepEqual(readdirSync(dir), ["của tôi.md"]);
  await add(hub, "b.txt", Buffer.from("Nội dung b"));
  share.tick();
  assert.equal(readdirSync(dir).length, 2);
  share.set(false);
  assert.deepEqual(readdirSync(dir), ["của tôi.md"]);
  assert.ok(!existsSync(join(root, ".hub", "MEMORY.md")));
});

test("many documents: names never clash, nothing half is used, and a question stays quick", async (t) => {
  const { hub } = (await world(t, Hub, true)).machine("pc"), { log } = hub;
  await op(hub, "project");
  const words = "kho hàng đơn phiếu nhập xuất kệ khách giá thuế sổ quỹ kỳ lô mã ca".split(" ");
  const text = (n) => Array.from({ length: n }, (_, i) => "Trang " + (i + 1) + "\n" + Array.from({ length: 300 }, (_, j) => words[(i * 7 + j * j) % words.length]).join(" ")).join("\n");
  for (let d = 0; d < 10; d++) await add(hub, "Tập " + d + ".txt", Buffer.from(text(150) + (d === 7 ? "\nTrang 151\nThủ tục hoàn cọc thuê xe đẩy trong hai ngày." : "")));
  const from = performance.now(), { memory } = roomContext(log, project, "", "Thủ tục hoàn cọc thuê xe đẩy thế nào?");
  assert.match(memory, /“Tập 7\.txt”, trang 151:/);
  assert.ok(memory.length < 20000, String(memory.length));
  roomContext(log, project, "", "phiếu xuất kho");
  assert.ok(performance.now() - from < 3000, String(performance.now() - from));
  log.add(randomUUID(), { project, type: "doc", name: "nửa.txt", part: 0, parts: 2, text: "Thủ tục hoàn cọc nửa vời" });
  assert.equal(documentList(log, project)[0].coming, true);
  assert.equal(documentFiles(log, project).length, 10);
  assert.doesNotMatch(roomContext(log, project, "", "Thủ tục hoàn cọc").memory, /nửa/);
  assert.equal(new Set(documentFiles(log, project).map((d) => d.file)).size, 10);
  assert.equal(sharedPages(log, project).docs.length, 10);
});

test("the search by meaning reads documents last", async (t) => {
  const { hub } = (await world(t, Hub, true)).machine("pc"), seen = [];
  await op(hub, "project");
  await add(hub, "a.txt", Buffer.from("Tài liệu dài"));
  await op(hub, "note", { text: "Ghi nhớ ngắn" });
  const s = new Semantic(hub.log, "x", async (list) => (seen.push(...list), list.map(() => new Float32Array(384).fill(0.05))));
  t.after(() => s.close?.());
  Object.defineProperty(s, "complete", { value: true });
  await s.start();
  assert.deepEqual(seen.slice(-2), ["passage: Ghi nhớ ngắn", "passage: Tài liệu dài"]);
});
