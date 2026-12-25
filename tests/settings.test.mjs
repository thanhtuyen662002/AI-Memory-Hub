// What the settings screens decide in the page, compared with the code that
// has the last word: server/files.mjs, server/engine.mjs and agent/memory.mjs.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { crc32, deflateRawSync } from "node:zlib";
import { extract } from "../agent/ingest.mjs";
import { lastCopy, linked } from "../agent/settings.mjs";
import { parseExport } from "../agent/memory.mjs";
import { chooseProfiles } from "../server/engine.mjs";
import { checkFiles, pathIssue as onVps } from "../server/files.mjs";
import { roomPool } from "../server/room.mjs";
import { condition, freeName, gauge, lineup, low, when } from "../src/account-words.ts";
import { chats, pieces } from "../src/export-files.ts";
import { compare, pathIssue, refused, sort, tree } from "../src/file-rules.ts";
import { entries, exported, pack, unpack } from "../src/zip.ts";

/* Files */

test("N16 · Dockerfile suffixes never extend into a subfolder", () => {
  for (const name of ["Dockerfile.dev/run.bat", "a/Dockerfile.test/x/run.exe"]) {
    assert.ok(onVps(name), name);
    assert.ok(pathIssue(name), name);
  }
  for (const name of ["Dockerfile", "app/Dockerfile.dev", "Dockerfile.dev/readme.md"]) {
    assert.equal(onVps(name), "");
    assert.equal(pathIssue(name)?.why || "", "");
  }
});

test("the page and the VPS agree on every file name", () => {
  const names = [
    "a.js", "src/auth.ts", "src/tokens.css", "src/key-utils.ts", "credentials.js", ".eslintrc.json", "app/.prettierrc.yaml", "Dockerfile",
    "docs/Hướng dẫn.md", "auth.json", "token.yaml", "password.txt", "credentials.json", ".credentials.json", "secrets/a.ts", "Secret/a.md",
    "id_rsa.txt", "id_ed25519", "service-account.json", ".env", ".env.json", ".mcp.json", ".gitignore", ".github/ci.yml", "node_modules/x/a.js",
    "dist/a.js", "src/Build/a.js", "logo.png", "../a.js", "a//b.js", "D:/a.js", "a\\b.js", "CON.js", "com1.txt", "a.js ", " a.js", "a?.js",
    "a/".repeat(16) + "a.js", "x".repeat(148) + ".js", "a~1.js",
  ];
  for (const name of names) assert.equal(pathIssue(name)?.why || "", onVps(name), name);
  // A folder that stays out is named once.
  assert.deepEqual(pathIssue("shop/node_modules/react/index.js"), { at: "shop/node_modules/", why: "Thư mục tạo tự động" });
});

test("the page learns whether a folder knows this Hub and when the last copy was made", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hub-state-")), mcp = join(import.meta.dirname, "../agent/mcp.mjs");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const write = (args) => writeFileSync(join(dir, ".mcp.json"), JSON.stringify({ mcpServers: { "memory-hub": { command: "node", args } } }));
  assert.deepEqual([linked("", "Web"), linked(dir, "Web"), lastCopy(dir), lastCopy(join(dir, "none"))], [false, false, undefined, undefined]);
  write([mcp, "Web"]);
  assert.deepEqual([linked(dir, "Web"), linked(dir, "Khác")], [true, false]);
  // The Hub was unpacked somewhere else since then.
  write(["C:/Hub cũ/agent/mcp.mjs", "Web"]);
  assert.equal(linked(dir, "Web"), false);
  writeFileSync(join(dir, "2026-12-21.sqlite"), "");
  writeFileSync(join(dir, "2026-12-22.sqlite"), "");
  utimesSync(join(dir, "2026-12-22.sqlite"), 1000, 1000);
  assert.equal(lastCopy(dir), 1000000);
});

test("unsuitable files are named with the reason and never stop the others", async () => {
  const file = (path, data = "x") => ({ path, file: new Blob([data]) });
  const picks = [
    file("src/a.js", "\uFEFFlet a = 1;\n"), file("SRC/A.js"), file("src/latin.txt", new Uint8Array([0xe9, 0x20, 0xff])), file("big.txt", "a".repeat(400001)),
    file("node_modules/x/a.js"), file("node_modules/x/b.js"), { path: "vendor/a.txt" }, { path: "src/khoa/", closed: true }, { path: "src/mat.txt" }, file("logo.png"), { path: "gone.md", file: { size: 1, arrayBuffer: async () => { throw Error("gone"); } } }, file("khóa.md", '{"api_key": "9f8e7d6c5b4a39281706"}'),
  ];
  const { files, left } = await sort(picks);
  assert.deepEqual(files.map((f) => f.path), ["src/a.js", "khóa.md"]);
  // Not a letter changes on the way, or every sync would see another file.
  assert.equal(files[0].text, "\uFEFFlet a = 1;\n");
  assert.deepEqual(left, [
    { path: "SRC/A.js", why: "Trùng tên với tệp khác, chỉ khác chữ hoa" },
    { path: "src/latin.txt", why: "Không phải văn bản UTF-8" },
    { path: "big.txt", why: "Lớn hơn 400 KB" },
    { path: "src/khoa/", why: "Máy không mở được thư mục này" },
    { path: "src/mat.txt", why: "Máy không mở được tệp này" },
    { path: "gone.md", why: "Máy không mở được tệp này" },
    { path: "logo.png", why: "Không phải tệp mã hoặc văn bản" },
    { path: "node_modules/", why: "Thư mục tạo tự động" },
    { path: "vendor/", why: "Thư mục tạo tự động" },
  ]);
  // Only the VPS looks for keys. The page understands which file it refused.
  let message = "";
  try {
    checkFiles(files);
  } catch (e) {
    message = e.message;
  }
  assert.deepEqual(refused(message, files), { path: "khóa.md", why: "Có khóa hoặc mật khẩu ở dòng 1" });
  assert.equal(refused("Dự án đang chạy.", files), undefined);
  assert.equal(checkFiles(files.slice(0, 1)).length, 1);

  const first = await sort([...Array.from({ length: 3 }, (_, i) => file(i + ".png")), file("nm/node_modules/a.js"), file("big.txt", "a".repeat(400001))]);
  assert.deepEqual(first.left.map((f) => f.path), ["big.txt", "0.png", "1.png", "2.png", "nm/node_modules/"]);
  const many = await sort(Array.from({ length: 602 }, (_, i) => file(i + ".txt")));
  assert.deepEqual([many.files.length, many.left.length, many.left[0].why], [600, 2, "Quá 600 tệp cho một dự án"]);
  const heavy = await sort(Array.from({ length: 9 }, (_, i) => file(i + ".txt", "a".repeat(390000))));
  assert.deepEqual([heavy.files.length, heavy.left[0].why], [7, "Quá 3 MB cho một dự án"]);
});

test("an upload tells what is new, what changes and what stays", async () => {
  const hash = async (text) => createHash("sha256").update(text).digest("hex");
  const known = [{ path: "Src/A.js", bytes: 1, hash: await hash("1") }, { path: "b.js", bytes: 1, hash: await hash("2") }];
  const plan = await compare([{ path: "src/a.js", text: "new" }, { path: "b.js", text: "2" }, { path: "c.js", text: "3" }], known, hash);
  // The project keeps its own spelling, or the VPS would hold two files.
  assert.deepEqual(plan, { fresh: [{ path: "c.js", text: "3" }], changed: [{ path: "Src/A.js", text: "new" }], same: 1 });
  const top = tree([...known, { path: "Src/lib/tệp10.js" }, { path: "Src/lib/tệp9.js" }]);
  assert.deepEqual(top.dirs.map((d) => d.name), ["Src"]);
  assert.deepEqual(top.dirs[0].dirs[0].files.map((f) => f.path), ["Src/lib/tệp9.js", "Src/lib/tệp10.js"]);
  assert.deepEqual(top.files.map((f) => f.path), ["b.js"]);
});

/* ZIP */

const text = (data) => new TextDecoder().decode(data);
// Written the way other programs do it, with compression.
function zip(files, { zip64 } = {}) {
  const parts = [], index = [];
  let at = 0;
  for (const [name, body, { flags = 0x800, size } = {}] of files) {
    const title = Buffer.from(name), data = Buffer.from(body), packed = deflateRawSync(data), head = Buffer.alloc(30);
    const extra = Buffer.alloc(zip64 ? 28 : 0), row = Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50), head.writeUInt16LE(8, 8), head.writeUInt16LE(title.length, 26);
    row.writeUInt32LE(0x02014b50), row.writeUInt16LE(flags, 8), row.writeUInt16LE(8, 10), row.writeUInt32LE(crc32(data), 16);
    row.writeUInt16LE(title.length, 28), row.writeUInt16LE(extra.length, 30);
    const real = [size ?? data.length, packed.length, at];
    if (zip64) {
      extra.writeUInt16LE(1), extra.writeUInt16LE(24, 2);
      real.forEach((n, i) => extra.writeBigUInt64LE(BigInt(n), 4 + 8 * i));
    }
    [24, 20, 42].forEach((o, i) => row.writeUInt32LE(zip64 ? 0xffffffff : real[i], o));
    parts.push(head, title, packed);
    index.push(row, title, extra);
    at += 30 + title.length + packed.length;
  }
  const list = Buffer.concat(index), end = Buffer.alloc(22), more = [];
  end.writeUInt32LE(0x06054b50);
  if (zip64) {
    const big = Buffer.alloc(56), where = Buffer.alloc(20);
    big.writeUInt32LE(0x06064b50), big.writeBigUInt64LE(BigInt(files.length), 32), big.writeBigUInt64LE(BigInt(list.length), 40), big.writeBigUInt64LE(BigInt(at), 48);
    where.writeUInt32LE(0x07064b50), where.writeBigUInt64LE(BigInt(at + list.length), 8);
    more.push(big, where);
    end.fill(0xff, 10, 20);
  } else end.writeUInt16LE(files.length, 10), end.writeUInt32LE(list.length, 12), end.writeUInt32LE(at, 16);
  return new Blob([...parts, list, ...more, end]);
}

test("a downloaded project opens again with every name and letter", async () => {
  const files = [{ path: "src/Giỏ hàng.js", text: "// Tổng tiền\r\nexport const a = 1;\n" }, { path: "rỗng.txt", text: "" }];
  const file = pack(files, new Date(2026, 11, 22, 16, 5));
  const back = [];
  for (const e of await entries(file)) back.push({ path: e.name, text: text(await unpack(file, e)) });
  assert.deepEqual(back, files);
  // Other programs need to be told that the names are UTF-8.
  assert.equal(new DataView(await file.arrayBuffer()).getUint16(6, true), 0x800);
});

test("an archive of a chat service is read with the limits of agent/archive.mjs", async () => {
  const read = async (file) => Promise.all((await exported(file)).map(async (e) => [e.name, text(await unpack(file, e))]));
  const inside = [["user.json", "{}"], ["conversations.json", "[1]"], ["old/conversations-001.json", "[2]"], ["chat.html", "x"]];
  for (const zip64 of [false, true])
    assert.deepEqual(await read(zip(inside, { zip64 })), [["conversations.json", "[1]"], ["old/conversations-001.json", "[2]"]]);
  // Google in Vietnamese, also with the marks written apart as on a Mac.
  const mine = "Takeout/Hoạt động của tôi/Ứng dụng Gemini/Hoạt động của tôi.json";
  assert.equal((await exported(zip([[mine.normalize("NFD"), "[]"], ["Takeout/Mail/a.json", "[]"]]))).length, 1);
  assert.deepEqual((await exported(zip([["chat/a.md", "x"], ["__MACOSX/chat/a.md", "x"], ["b.png", "x"]]))).map((e) => e.name), ["chat/a.md"]);

  const refuse = (file, why) => assert.rejects(exported(file), why);
  await refuse(zip([["a.png", "x"]]), /Không tìm thấy cuộc trò chuyện/);
  await refuse(zip([["conversations.json", "[]", { flags: 1 }]]), /mật khẩu/);
  await refuse(zip([["../conversations.json", "[]"]]), /bị hỏng/);
  await refuse(zip([["conversations.json", "a".repeat(2e6)]]), /bị hỏng/);
  await refuse(zip(Array.from({ length: 151 }, (_, i) => [`conversations-${i}.json`, "[]"])), /quá lớn/);
  await refuse(new Blob(["not an archive"]), /không phải tệp ZIP/);
  await refuse(zip(inside).slice(0, -40), /không phải tệp ZIP/);
  // More or less inside than the list says.
  for (const size of [1, 9]) {
    const file = zip([["conversations.json", "[1,2]", { size }]]);
    await assert.rejects(unpack(file, (await exported(file))[0]), /bị hỏng/);
  }
});

/* Conversations of other services */

const openai = {
  title: "Đặt tên biến", conversation_id: "c1", create_time: 1,
  mapping: {
    root: { id: "root", parent: null, children: ["a"], message: null },
    a: { id: "a", parent: "root", children: ["b", "c"], message: { author: { role: "user" }, create_time: 5, content: { content_type: "text", parts: ["Đặt tên thế nào?"] }, metadata: { big: "x".repeat(4000) } } },
    t: { id: "t", parent: "a", children: [], message: { author: { role: "tool" }, content: { parts: ["kết quả công cụ"] } } },
    b: { parent: "a", children: [], message: { author: { role: "assistant" }, content: { content_type: "multimodal_text", parts: ["Tên ngắn", { asset_pointer: "file://1" }] } } },
    c: { id: "other", parent: "a", children: [], message: { author: { role: "assistant" }, content: { content_type: "text", parts: ["Dùng danh từ"] } } },
  },
};
const claude = {
  uuid: "u1", name: "Lịch họp", created_at: "2026-01-01",
  chat_messages: [
    { uuid: "m1", sender: "human", text: "Lên lịch họp", content: [{ type: "text", text: "Lên lịch họp" }], attachments: [{ extracted_content: "z".repeat(9000) }], files: [], created_at: "2026-01-01T00:00:00Z" },
    { uuid: "m2", sender: "assistant", text: "", content: [{ type: "thinking", thinking: "…" }, { type: "text", text: "Thứ hai, 9 giờ." }], parent_message_uuid: "m1" },
  ],
};
const gemini = { header: "Gemini Apps", title: "Prompted Kể chuyện", titleUrl: "https://gemini.google.com/app/1", time: "2026-02-01T00:00:00Z", response: "<p>Ngày xưa</p>" };
const rows = (raw, source) => parseExport(raw, source, "Chính", "P").rows;
const from = (data, name = "conversations.json") => chats(typeof data === "string" ? data : JSON.stringify(data), name);
const say = (list) => list.map((c) => [c.source, c.title, ...c.messages.map((m) => m.message.role + ": " + m.message.content)]);

test("what the page sends gives the same messages and ids as the whole export", () => {
  const plain = { title: "Không mã", create_time: 7, model: "gpt-5", messages: [{ role: "system", content: "x" }, { role: "user", content: "Chào" }, { role: "assistant", content: "Chào bạn" }] };
  for (const [source, data] of [["openai", [openai]], ["claude", [claude]], ["gemini", [gemini]], ["openai", [plain]]]) {
    const whole = JSON.stringify(data),
      { parts } = pieces(from(whole));
    assert.deepEqual(parts.map((p) => p.source), [source]);
    assert.deepEqual(rows(parts[0].raw, source), rows(whole, source));
  }
  // The long file inside a message stays behind.
  assert.ok(pieces(from([claude])).parts[0].raw.length < 600);
});

test("a large export goes in small parts and loses nothing", () => {
  const long = { uuid: "big", name: "Dài", chat_messages: Array.from({ length: 900 }, (_, i) => ({ uuid: "m" + i, sender: i % 2 ? "assistant" : "human", text: "Số " + i + " " + "ă".repeat(900) })) };
  const { parts } = pieces(from([long, claude, openai]), 200000);
  assert.ok(parts.length > 8 && parts.every((p) => Buffer.byteLength(p.raw) < 210000));
  assert.deepEqual(parts.flatMap((p) => rows(p.raw, p.source)), [...rows(JSON.stringify([long, claude]), "claude"), ...rows(JSON.stringify([openai]), "openai")]);
  const huge = { uuid: "h", chat_messages: [{ sender: "human", text: "a".repeat(1000001) }, { sender: "assistant", text: "ngắn" }] };
  const { parts: rest, long: skipped } = pieces(from([huge]));
  assert.deepEqual([skipped, rows(rest[0].raw, "claude").map((r) => r.text)], [1, ["ngắn"]]);
});

test("copied pages, Markdown and plain lists are recognised", () => {
  assert.deepEqual(say(from("You said:\nXin chào\nChatGPT said:\nBạn thử:\n- một\nYou can also ask.\nYou said:\nCảm ơn\n", "chat.txt")), [
    ["openai", "chat", "user: Xin chào", "assistant: Bạn thử:\n- một\nYou can also ask.", "user: Cảm ơn"],
  ]);
  assert.deepEqual(say(from("# Kế hoạch\n\n## You\nViết kế hoạch\n\n## Claude\nBước 1\n**User:** giữ nguyên\n", "Kế hoạch.md")), [
    ["claude", "Kế hoạch", "user: Viết kế hoạch", "assistant: Bước 1\n**User:** giữ nguyên"],
  ]);
  assert.deepEqual(say(from("Bạn đã nói:\nGiá bao nhiêu\nTrợ lý:\n10.000 đồng", "a.txt")), [["", "a", "user: Giá bao nhiêu", "assistant: 10.000 đồng"]]);
  assert.deepEqual(say(from([{ role: "user", content: "Hỏi" }, { role: "assistant", content: "Đáp" }], "gemini.json")), [["gemini", "gemini", "user: Hỏi", "assistant: Đáp"]]);
  // An unknown service still needs a name the Hub accepts.
  assert.equal(pieces(from("User: a\nAssistant: b", "x.txt")).parts[0].source, "openai");
  for (const [data, name, why] of [
    ["Ghi chú bình thường", "note.txt", /Không tìm thấy cuộc trò chuyện/],
    ['{"a":1}', "a.json", /Không tìm thấy cuộc trò chuyện/],
    ["[{", "a.json", /Không tìm thấy cuộc trò chuyện/],
    ["<!DOCTYPE html><title>Hoạt động của tôi</title>", "Takeout/Gemini/MyActivity.html", /định dạng JSON/],
    ["<html></html>", "chat.html", /trang HTML/],
  ])
    assert.throws(() => from(data, name), why);
});

test("Google's own export carries its answers as web text, the oldest first", () => {
  const item = (n, day) => ({ header: "Ứng dụng Gemini", title: "Câu " + n, time: day, safeHtmlItem: [{ html: "<p>Một &amp; hai</p><ul><li>ba</li></ul>" }] });
  assert.deepEqual(say(from([item(2, "2026-02-02"), item(1, "2026-02-01")], "Hoạt động của tôi.json")), [
    ["gemini", "Câu 1", "user: Câu 1", "assistant: Một & hai\nba"],
    ["gemini", "Câu 2", "user: Câu 2", "assistant: Một & hai\nba"],
  ]);
});

test("session files of the command line programs are read like on the PC", () => {
  const sessions = {
    claudecode: [
      { type: "summary", summary: "x" },
      { type: "user", sessionId: "s1", uuid: "q0", isMeta: true, message: { role: "user", content: "ẩn" } },
      { type: "user", sessionId: "s1", uuid: "q1", message: { role: "user", content: "<system-reminder>x</system-reminder>" } },
      { type: "user", sessionId: "s1", uuid: "q2", message: { role: "user", content: "Sửa lỗi" } },
      { type: "assistant", sessionId: "s1", uuid: "q3", message: { role: "assistant", content: [{ type: "thinking", text: "ẩn" }, { type: "text", text: "Đã sửa" }, { type: "tool_use", name: "x" }] } },
    ],
    codex: [
      { type: "session_meta", payload: { id: "abc" } },
      { type: "response_item", payload: { type: "message", role: "user", content: [{ type: "input_text", text: "<environment_context>x" }] } },
      ...["# AGENTS.md instructions for D:\\Quán trà\n\n<INSTRUCTIONS>\nx\n</INSTRUCTIONS>", "# AGENTS.md instructions\n\n<INSTRUCTIONS>\nx\n</INSTRUCTIONS>"]
        .map((text) => ({ type: "response_item", payload: { type: "message", role: "user", content: [{ type: "input_text", text }] } })),
      { type: "response_item", payload: { type: "message", role: "user", content: [{ type: "input_text", text: "Chạy thử" }] } },
      { type: "response_item", payload: { type: "function_call", name: "shell" } },
      { type: "response_item", payload: { type: "message", role: "assistant", content: [{ type: "output_text", text: "Xong" }] } },
    ],
    antigravity: [
      { type: "USER_INPUT", step_index: 0, content: "<USER_REQUEST>Tạo trang</USER_REQUEST><ADDITIONAL_METADATA>x</ADDITIONAL_METADATA>" },
      { type: "PLANNER_RESPONSE", step_index: 2, content: "Đã tạo" },
      { type: "TOOL", step_index: 3, content: "bỏ" },
    ],
  };
  for (const [source, lines] of Object.entries(sessions)) {
    const [chat, ...others] = from(lines.map((x) => JSON.stringify(x)).join("\n"), "session.jsonl");
    const expected = lines.map((x, i) => extract(x, source, i)).filter(Boolean);
    assert.deepEqual([chat.source, others.length], [source, 0]);
    assert.equal(expected.length, 2, source);
    assert.deepEqual(chat.messages.map((m) => [m.message.role, m.message.content]), expected.map((m) => [m.role, m.text]));
    assert.equal(rows(pieces([chat]).parts[0].raw, source).length, expected.length);
  }
});

/* Accounts */

const now = new Date(2026, 11, 22, 14, 0).getTime();
test("K1 R187 · main selection works in both directions across providers with an API backup", () => {
  const profiles = [
    account({ name:"Google", agent:"antigravity", method:"browser" }),
    account({ name:"Claude", agent:"claudecode", method:"subscription" }),
    account({ name:"Codex" }), account({ name:"API", method:"api" })
  ].map(p=>({...p,enabled:true}));
  const routes={antigravity:{primary:"Google",backup:"API"}};
  for(const first of [profiles[1],profiles[0],profiles[2],profiles[1]]) {
    for(const {agent,primary,backup} of lineup({profiles,routes}).routes(first,profiles[3])) {
      if(primary) routes[agent]={primary,backup};
      else delete routes[agent];
    }
    const view=lineup({profiles,routes}), room=roomPool(profiles,routes,[]);
    assert.equal(view.main.id,first.id);
    assert.equal(room.members[0],first.id);
    assert.equal(view.spare?.id,room.spare?.id);
    if(first.method==="subscription") {
      assert.equal(view.spare,undefined);
      assert.equal(view.fits(first,profiles[3]),false);
    }
  }
});

const account = (more) => ({ id: more.name, agent: "codex", method: "device", state: "ready", ...more });

test("an account tells what it can do now and what helps", () => {
  const state = (more) => condition(account({ name: "Mây", ...more }), now);
  assert.deepEqual(state({}), { text: "Gói ChatGPT" });
  assert.deepEqual(state({ method: "api" }), { text: "Khóa API, tính phí theo lượt" });
  assert.equal(state({ state: "pending" }).fix, "wait");
  assert.equal(state({ state: "failed" }).fix, "login");
  assert.deepEqual(state({ state: "login" }), { text: "Cần đăng nhập lại", tone: "bad", fix: "login" });
  assert.equal(state({ issue: "x" }).fix, "login");
  assert.equal(state({ method: "token", state: "login" }).fix, "token");
  assert.equal(state({ method: "api", state: "failed" }).fix, undefined);
  assert.equal(state({ blockedUntil: now + 3600000 }).text, "Hết hạn mức đến 15:00");
  assert.equal(state({ blocked: now - 1 }).tone, undefined);
  assert.equal(when(now + 3 * 86400000, now), "ngày 25/12");
});

test("limits always say what is left", () => {
  const limit = (remaining, reset = now + 3600000, extra) => ({ name: "5 giờ", remaining, reset, extra });
  assert.deepEqual(gauge(limit(72.4), now), { value: 72, tone: undefined, text: "còn 72%, đặt lại 15:00" });
  assert.equal(gauge(limit(20), now).tone, "warn");
  assert.deepEqual(gauge(limit(0), now), { value: 0, tone: "bad", text: "đã hết, đặt lại 15:00" });
  // A limit that started again since the last look says nothing about now.
  assert.deepEqual(gauge(limit(3, now - 1), now), { value: 100, text: "vừa đặt lại" });
  const has = (...limits) => low(account({ name: "Mây", limits }), now);
  assert.deepEqual([has(limit(50), limit(9)), has(limit(21)), has(limit(3, now - 1)), has(limit(null)), has(limit(5, 0, true))], [true, false, false, false, false]);
});

test("a new account gets a free name that is not the name of an AI", () => {
  assert.equal(freeName("codex", []), "Codex 1");
  assert.equal(freeName("claudecode", [{ name: "claude 1" }, { name: "Bơ", tag: "claude_2" }]), "Claude 3");
});

test("the main account and the backup on the screen are the ones the engine uses", () => {
  const all = [
    account({ name: "Mochi", agent: "antigravity" }), account({ name: "Mây" }), account({ name: "Nho", agent: "antigravity" }), account({ name: "Bơ" }),
    account({ name: "Quế", agent: "claudecode", method: "api" }), account({ name: "Sen", agent: "gemini", method: "api" }), account({ name: "Cam", method: "api" }),
    account({ name: "Tắt", agent: "gemini", method: "api", enabled: false }),
  ].map((p) => ({ enabled: true, ...p }));
  // What the engine does with each step, see "route" in server/engine.mjs.
  const send = (profiles, routes, steps) => {
    const next = { ...routes };
    for (const { agent, primary, backup } of steps) {
      if (!primary) delete next[agent];
      else {
        assert.deepEqual(chooseProfiles(profiles, agent, { primary, backup }).map((p) => p.id), [primary, ...(backup ? [backup] : [])]);
        next[agent] = { primary, backup };
      }
    }
    return next;
  };
  const used = (profiles, routes) => {
    const { members, spare } = roomPool(profiles, routes, []);
    return [members[0], spare?.id];
  };
  const names = (list) => ["", ...list];
  let tried = 0;
  for (let turn = 0; turn < 4; turn++)
    for (const without of ["", "Bơ", "Mây", "Nho"]) {
      const profiles = [...all.slice(turn), ...all.slice(0, turn)].filter((p) => p.name !== without);
      const of = (agent) => profiles.filter((p) => p.agent === agent && p.method !== "api").map((p) => p.id);
      for (const codex of names(of("codex")))
        for (const google of names(of("antigravity")))
          for (const backup of ["", "Quế", "Sen"]) {
            const routes = { ...(google && { antigravity: { primary: google, backup: backup === "Quế" ? backup : "" } }), ...(codex && { codex: { primary: codex, backup } }) };
            const { main, spare, spares, fits, routes: steps } = lineup({ profiles, routes });
            assert.deepEqual([main.id, spare?.id], used(profiles, routes));
            // Choosing a backup, or none, never changes who leads.
            for (const s of [undefined, ...spares.filter((s) => fits(main, s))]) {
              assert.deepEqual(used(profiles, send(profiles, routes, steps(main, s))), [main.id, s?.id]);
              tried++;
            }
            // Another main account keeps the backup when its provider allows that.
            for (const first of profiles.filter((p) => p.method !== "api"))
              assert.deepEqual(used(profiles, send(profiles, routes, steps(first, spare))), [first.id, spare && fits(first, spare) ? spare.id : undefined]);
          }
    }
  assert.ok(tried > 300, String(tried));
  const shown = lineup({ profiles: all, routes: {} });
  // Nothing was chosen, so the first account leads and nothing has to be sent for it.
  assert.deepEqual([shown.main.id, shown.spare, shown.several], ["Mochi", undefined, true]);
  assert.deepEqual(shown.spares.map((p) => p.id), ["Quế", "Sen", "Cam"]);
  assert.deepEqual(shown.routes(shown.main, all[4]), [{ agent: "antigravity", primary: "Mochi", backup: "Quế" }]);
  // Both belong to Google, so Sen has to wait until an account of Codex leads.
  assert.deepEqual([shown.fits(shown.main, all[5]), shown.fits(all[1], all[5])], [false, true]);
  // An older Hub kept one backup for each provider. One is left when a new one is chosen.
  const old = { codex: { primary: "Bơ", backup: "Quế" }, antigravity: { primary: "Nho", backup: "Quế" } };
  assert.deepEqual(lineup({ profiles: all, routes: old }).routes(all[3], all[5]), [{ agent: "codex", primary: "Bơ", backup: "Sen" }, { agent: "antigravity", primary: "Nho", backup: "" }]);
  assert.equal(lineup({ profiles: all.slice(4), routes: {} }).main, undefined);
});
