// Invented exports, in the shapes of the real services.
import { writeFileSync, mkdirSync } from "node:fs";
import { deflateRawSync, crc32 } from "node:zlib";
import { pathToFileURL } from "node:url";
const dir = pathToFileURL(process.cwd() + "/.local/samples/import/");
mkdirSync(dir, { recursive: true });
const topics = ["Đặt tên biến cho giỏ hàng", "Lịch họp tuần này", "Viết mô tả sản phẩm", "So sánh gói giao hàng", "Sửa lỗi thanh toán", "Chính sách đổi trả"];
const uid = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
export const chatgpt = (n, words = 60, from = 0) => Array.from({ length: n }, (_, k) => {
  const i = k + from, ids = [uid(i * 10), uid(i * 10 + 1), uid(i * 10 + 2), uid(i * 10 + 3)];
  const msg = (role, text) => ({ author: { role }, create_time: 1.76e9 + i * 1000, content: { content_type: "text", parts: [text] }, metadata: { model_slug: "gpt-5", finish: "x".repeat(400) } });
  return { title: topics[i % topics.length] + (i >= topics.length ? " " + i : ""), create_time: 1.76e9 + i * 1000, conversation_id: uid(9000000 + i), current_node: ids[3], mapping: {
    [ids[0]]: { id: ids[0], parent: null, children: [ids[1]], message: { ...msg("system", ""), } },
    [ids[1]]: { id: ids[1], parent: ids[0], children: [ids[2]], message: msg("user", "Câu hỏi " + i + ": " + topics[i % topics.length].toLowerCase() + "?") },
    [ids[2]]: { id: ids[2], parent: ids[1], children: [ids[3]], message: msg("assistant", "Trả lời " + i + ". " + "nội dung minh họa ".repeat(words)) },
    [ids[3]]: { id: ids[3], parent: ids[2], children: [], message: msg("user", "Cảm ơn " + i) },
  } };
});
export function zip(files) {
  const parts = [], index = []; let at = 0;
  for (const [name, text] of files) {
    const n = Buffer.from(name), data = Buffer.from(text), packed = deflateRawSync(data), head = Buffer.alloc(30), list = Buffer.alloc(46);
    const c = crc32(data);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x800, 6); head.writeUInt16LE(8, 8); head.writeUInt32LE(c, 14); head.writeUInt32LE(packed.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(n.length, 26);
    list.writeUInt32LE(0x02014b50, 0); list.writeUInt16LE(20, 4); list.writeUInt16LE(20, 6); list.writeUInt16LE(0x800, 8); list.writeUInt16LE(8, 10); list.writeUInt32LE(c, 16); list.writeUInt32LE(packed.length, 20); list.writeUInt32LE(data.length, 24); list.writeUInt16LE(n.length, 28); list.writeUInt32LE(at, 42);
    parts.push(head, n, packed); index.push(list, n); at += 30 + n.length + packed.length;
  }
  const dir = Buffer.concat(index), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dir, end]);
}
if (process.argv[1].endsWith("make-exports.mjs")) {
  writeFileSync(new URL("chatgpt.zip", dir), zip([["user.json", "{}"], ["conversations.json", JSON.stringify(chatgpt(24))], ["chat.html", "<html></html>"], ["dalle/a.png", "x"]]));
  writeFileSync(new URL("chatgpt-more.zip", dir), zip([["conversations-000.json", JSON.stringify(chatgpt(20))], ["conversations-001.json", JSON.stringify(chatgpt(12, 60, 20))], ["conversations-002.json", "{ broken"]]));
  writeFileSync(new URL("chatgpt-big.zip", dir), zip([["conversations.json", JSON.stringify(chatgpt(9000, 160))]]));
  writeFileSync(new URL("takeout.zip", dir), zip([["Takeout/Hoạt động của tôi/Ứng dụng Gemini/Hoạt động của tôi.html", "<html><head><title>Lịch sử Hoạt động của tôi</title></head></html>"]]));
  writeFileSync(new URL("ghi-chu.md", dir), "# Kế hoạch\n\n## Bạn\nViết kế hoạch\n\n## Trợ lý\nBước 1.\n");
  writeFileSync(new URL("note.txt", dir), "Đây là ghi chú bình thường");
}
