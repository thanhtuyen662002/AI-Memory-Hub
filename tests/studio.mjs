// The personal Hub at work on this PC: a talk with the AI programs here, work that
// changes files after a yes, what other programs may ask, and what the Hub reads
// from them. The test plays every AI program.
import assert from "node:assert/strict";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { everything, git, parts, put, until, workspace } from "./pc-fixture.mjs";
import { choose } from "./ui.mjs";

const { revision } = await import("../agent/runner.mjs");
// Git and the steps after it may take a busy PC long.
const slow = { timeout: 40000 };
const over = (pc) => until(() => !pc.hub.runs.size, "the end of the run", slow.timeout);
const box = (t) => t.label("Tin nhắn");
const say = async (t, text) => {
  await box(t).fill(text);
  await t.button("Gửi").click();
};
// Every program that ran, one after another: the test reads its order, and may
// hold one back.
function programs(answer) {
  const ran = [];
  return Object.assign(async (o) => (ran.push(o), answer(o, ran)), { ran });
}
const usage = { input: 190, output: 21, total: 211 };

// Nobody is named: one AI answers, the next one looks at it.
async function talk({ world, visit }) {
  let go;
  const play = programs(async (o) => {
    if (o.prompt.includes("Hỏng nhé")) throw Error("Codex chưa trả lời được.");
    if (o.id !== "codex") return { text: "Đồng ý, bữa trưa đủ món.", usage };
    o.onStep("Đang đọc yêu cầu");
    o.onDelta("Bữa trưa **đang được xếp**");
    await new Promise((done, stop) => {
      go = done;
      o.signal.addEventListener("abort", () => stop(Error("Đã dừng.")));
    });
    return { text: "Bữa trưa có cơm và canh.", usage, reported: "gpt-6.3-astra" };
  });
  const w = await world(), pc = await w.main("PC-01", { play }), t = await visit(pc.url), { p, button } = t;
  // Without a folder nothing may be tested. The message stays to be sent again.
  await button("Cách làm").click();
  const way = p.getByRole("dialog", { name: "Cách làm" });
  await way.getByText("Chạy kiểm thử ở bước cuối").click();
  await t.look("way", [390]);
  await p.keyboard.press("Escape");
  await say(t, "Bữa trưa hôm nay ăn gì?");
  await p.getByText("Chọn thư mục của dự án trong Cài đặt trước khi sửa tệp hoặc kiểm thử.").waitFor();
  assert.equal(await box(t).inputValue(), "Bữa trưa hôm nay ăn gì?");
  assert.deepEqual(play.ran, []);
  await button("Cách làm").click();
  await way.getByText("Chạy kiểm thử ở bước cuối").click();
  await p.keyboard.press("Escape");

  await button("Gửi").click();
  // The answer shows while it is written.
  const live = p.locator(".live");
  await live.getByText("đang được xếp").waitFor();
  await live.getByText("đang viết").waitFor();
  assert.equal(await box(t).inputValue(), "");
  await t.look("live", [390]);
  go();
  const answer = p.locator(".answer", { hasText: "Đồng ý, bữa trưa đủ món." });
  await answer.waitFor();
  await p.getByText("Bữa trưa có cơm và canh.").waitFor();
  assert.deepEqual(play.ran.map((o) => [o.id, o.write]), [["codex", false], ["antigravity", false]]);
  assert.match(play.ran[1].prompt, /Phản biện/);
  assert(play.ran[1].prompt.includes("Bữa trưa có cơm và canh."), "the second one reads the first");
  await t.button("Chi tiết", answer).click();
  await answer.getByText("211 token").waitFor();
  await t.look("talk", [390]);
  // The programs get what was asked, and no key of the Hub.
  for (const o of play.ran) assert(![pc.hub.token, pc.hub.clientToken, pc.hub.log.key.toString("hex")].some((x) => o.prompt.includes(x)));

  // The next one goes on with the work instead.
  await button("Cách làm").click();
  await way.getByRole("radio", { name: "Làm tiếp" }).click();
  await p.keyboard.press("Escape");
  go = undefined;
  await say(t, "Còn bữa tối?");
  await until(() => go, "the program");
  go();
  await over(pc);
  assert.equal(play.ran.length, 4);
  assert(!/Nhiệm vụ duy nhất: Phản biện/.test(play.ran[3].prompt));

  // Stopped: what was written stays, and says it is not all.
  go = undefined;
  await say(t, "Kể thêm món tráng miệng");
  await live.getByText("đang được xếp").waitFor();
  await button("Dừng").click();
  await p.getByText("Dừng giữa chừng, câu trả lời chưa trọn.").waitFor();
  assert.equal(play.ran.length, 5, "nobody follows a stopped one");
  // Failed: says why, and can be sent again.
  await say(t, "Hỏng nhé");
  await p.getByText("Codex chưa trả lời được.").waitFor();
  await button("Gửi lại").waitFor();
  await t.shot("failed");

  // All of it is still there, on the VPS sealed.
  await p.reload();
  await p.getByText("Dừng giữa chừng, câu trả lời chưa trọn.").waitFor();
  await pc.hub.sync();
  const vps = readdirSync(w.dir).filter((n) => n.startsWith("events.db")).map((n) => readFileSync(join(w.dir, n), "utf8")).join("");
  assert(vps.length > 1000 && !vps.includes("tráng miệng") && !vps.includes("đang được xếp"));

  // Another name, and gone everywhere.
  const task = decodeURIComponent(p.url()).split("/").at(-1);
  await choose(p, "Tùy chọn cuộc trò chuyện", "Đổi tên");
  await p.getByLabel("Tên cuộc trò chuyện").fill("Thực đơn");
  await p.keyboard.press("Enter");
  await p.getByRole("navigation", { name: "Các cuộc trò chuyện" }).getByText("Thực đơn").waitFor();
  await choose(p, "Tùy chọn cuộc trò chuyện", "Xóa");
  await t.dialog().getByText(/sẽ mất trên mọi máy/).waitFor();
  assert.equal(pc.hub.log.deleted.has(task), false);
  await t.button("Xóa", t.dialog()).click();
  await p.getByText("Chưa có cuộc trò chuyện nào trong Cá nhân.").waitFor();
  assert(pc.hub.log.deleted.has(task));
}

// A project with a folder. Codex changes one file of it, and the first test fails.
async function shop({ world, visit }) {
  const plan = (steps) => ({ text: JSON.stringify({ steps }) });
  let lucky = false;
  const play = programs(async (o) => {
    if (o.id === "test") {
      const failed = lucky ? 0 : 1;
      lucky = true;
      return { text: failed ? "not ok 1" : "ok 1", ok: !failed, report: { revision: await revision(o.cwd), tests: 1, passed: 1 - failed, failed } };
    }
    if (o.prompt.startsWith("Bạn là điều phối viên")) return plan([{ source: "codex", mode: "do", task: "Đổi giá trong gia.mjs", write: true }]);
    if (o.write) writeFileSync(join(o.cwd, "gia.mjs"), "export const gia = " + play.ran.length + ";\n");
    return { text: "Đã đổi giá." };
  });
  const w = await world(), pc = await w.main("PC-01", { play }), folder = put(join(w.dir, "cua-hang"), { "package.json": '{"type":"module"}', "gia.mjs": "export const gia = 0;\n" });
  git(folder);
  const t = await visit(pc.url);
  return {
    w, pc, folder, t,
    way: t.p.getByRole("dialog", { name: "Cách làm" }),
    now: () => readFileSync(join(folder, "gia.mjs"), "utf8"),
    ran: () => play.ran.splice(0).map((o) => o.id + (o.write ? " writes" : "")),
  };
}

// Files change on this PC only after a yes, and the test runs on what is there.
async function work(o) {
  const { w, pc, folder, t, way, now, ran } = await shop(o), { p, button } = t, before = now();
  await t.settings("Đồng bộ");
  const place = t.label("Thư mục trên máy này");
  await place.fill(join(w.dir, "khong-co"));
  await button("Dùng thư mục này").click();
  await p.locator(".fieldError").waitFor();
  await place.fill(folder);
  await button("Dùng thư mục này").click();
  await button("Chọn tệp để đồng bộ").waitFor();
  assert.equal(pc.hub.bindings[workspace("Cá nhân")].folder, folder);
  await p.keyboard.press("Escape");

  await button("Cách làm").click();
  assert.equal(await way.getByText("Tự sửa khi kiểm thử lỗi").count(), 0);
  for (const x of ["Cho Codex sửa tệp trong thư mục", "Chạy kiểm thử ở bước cuối", "Tự sửa khi kiểm thử lỗi"]) await way.getByText(x).click();
  await p.keyboard.press("Escape");
  await say(t, "Đổi giá trong cửa hàng");
  const sure = t.dialog("Cho Codex sửa tệp?");
  await sure.getByText(folder).waitFor();
  await t.look("allow", [390]);
  await button("Hủy", sure).click();
  await sure.waitFor({ state: "detached" });
  assert.deepEqual([ran(), now(), await box(t).inputValue()], [[], before, "Đổi giá trong cửa hàng"], "no yes, no work");
  await button("Gửi").click();
  await button("Duyệt và chạy", sure).click();
  await p.getByText(/^Đã đổi giá\.$/).last().waitFor(slow);
  await over(pc);
  // Only Codex may write. The failed test was repaired once.
  assert.deepEqual(ran(), ["codex writes", "antigravity", "test", "codex writes", "test"]);
  assert.notEqual(now(), before);
  await p.getByText(/^Cách làm ·/).click();
  await p.getByText("Kiểm thử chưa đạt · 1 lỗi").waitFor();
  await p.getByText("Kiểm thử đạt 1/1").waitFor();
  await t.look("work", [390]);
}

// One AI is named: it plans, and the owner sees the plan before a file changes.
async function plans(o) {
  const { w, pc, folder, t, way, now, ran } = await shop(o), { p, button } = t;
  await pc.hub.dispatch({ op: "bind", project: "Cá nhân", folder });
  await p.reload();
  const card = p.getByRole("region", { name: "Cần bạn duyệt" }), price = now();
  await say(t, "@Codex sửa giá trong gia.mjs thành số khác");
  await card.getByText("Codex được sửa tệp trong thư mục này.").waitFor(slow);
  await card.getByText(folder).waitFor();
  assert.deepEqual([ran(), now()], [["codex"], price]);
  await t.look("approval", [390]);
  await button("Không làm", card).click();
  await card.waitFor({ state: "detached" });
  await over(pc);
  assert.deepEqual([ran(), now()], [[], price], "a no changes nothing");
  await t.shot("declined");
  await say(t, "@Codex sửa giá trong gia.mjs thành số khác nữa");
  await button("Duyệt và làm", card).click(slow);
  await until(() => now() !== price, "the change", slow.timeout);
  await over(pc);
  assert.deepEqual(ran(), ["codex", "codex writes"]);
  // Somebody else changed the files while the owner was reading.
  await say(t, "@Codex sửa giá trong gia.mjs lần nữa");
  await card.waitFor(slow);
  writeFileSync(join(folder, "gia.mjs"), "export const gia = 99;\n");
  await button("Duyệt và làm", card).click();
  await p.getByText("Mã nguồn đã đổi trong lúc chờ duyệt.").waitFor(slow);
  assert.deepEqual([ran(), now()], [["codex"], "export const gia = 99;\n"]);

  // A folder that does not use Git can be read only.
  await pc.hub.dispatch({ op: "bind", project: "Cá nhân", folder: put(join(w.dir, "khong-git"), { "a.txt": "a\n" }) });
  await p.reload();
  await button("Cuộc trò chuyện mới").first().click();
  await button("Cách làm").click();
  await way.getByText("Chạy kiểm thử ở bước cuối").click();
  await p.keyboard.press("Escape");
  await say(t, "Chạy thử giúp mình");
  await button("Duyệt và chạy", t.dialog("Chạy kiểm thử?")).click();
  await p.getByText("Thư mục này chưa dùng Git nên chưa sửa tệp hoặc kiểm thử được.").waitFor(slow);
  assert.deepEqual(ran(), []);
}

// Programs on this PC may read what is kept and ask for work. They start nothing.
async function apps({ world, visit }) {
  const play = programs(async () => ({ text: "Mã đơn hàng luôn bắt đầu bằng DH." }));
  const w = await world(), pc = await w.main("PC-01", { usual: true, play }), t = await visit(pc.url), { p, button } = t;
  await say(t, "Quy tắc đặt mã đơn hàng là gì?");
  const answer = p.locator(".answer", { hasText: "Mã đơn hàng luôn" }).last();
  await until(() => play.ran.length === 2 && !pc.hub.runs.size, "the answer");
  await button("Ghi nhớ", answer).click();
  await button("Đã ghi nhớ, bấm để bỏ", answer).waitFor();
  await button("Mở Ghi nhớ").click();
  const notes = p.getByRole("list", { name: "Ghi nhớ" });
  await notes.getByText("Mã đơn hàng luôn bắt đầu bằng DH.").waitFor();
  const task = p.url().split("/").at(-1);

  // The real program that Codex and Claude Code start. It asks the Hub of this
  // test instead of the one at the usual address.
  const send = "const f=fetch;globalThis.fetch=(u,o)=>f(String(u).replace('http://127.0.0.1:47830','" + pc.origin + "'),o)";
  const cli = new Client({ name: "test", version: "1.0" });
  await cli.connect(new StdioClientTransport({
    command: process.execPath,
    args: ["--import", "data:text/javascript," + encodeURIComponent(send), "agent/mcp.mjs", "Cá nhân"],
    env: { ...process.env, AIMH_PRIMARY: "0" },
  }));
  const ask = async (name, args) => {
    const r = await cli.callTool({ name, arguments: args });
    assert(!r.isError, r.content[0].text);
    return JSON.parse(r.content[0].text);
  };
  try {
    assert.deepEqual((await cli.listTools()).tools.map((x) => x.name).sort(), ["delegate_task", "get_artifact", "get_context", "get_task_status", "propose_knowledge"]);
    // Found without the accents.
    assert((await ask("get_context", { text: "ma don hang" })).some((x) => x.text.includes("bắt đầu bằng DH")));
    await ask("propose_knowledge", { task, text: "Đơn hủy vẫn giữ mã cũ." });
    await p.getByText(/^Gợi ý chưa chọn/).click();
    await p.getByText("Đơn hủy vẫn giữ mã cũ.").waitFor();
    assert.equal(await notes.getByText("Đơn hủy vẫn giữ mã cũ.").count(), 0, "only the owner keeps something");
    const { task: job } = await ask("delegate_task", { source: "codex", text: "Dọn các đơn hàng cũ" });
    assert.equal((await ask("get_task_status", { task: job })).task.state, "pending");
    const list = p.getByRole("navigation", { name: "Các cuộc trò chuyện" });
    await list.getByText("Dọn các đơn hàng cũ").click();
    await p.getByText("Một ứng dụng khác giao việc này. AI chỉ bắt đầu khi bạn gửi.").waitFor();
    await t.look("asked", [390]);
    await button("Xem trước khi gửi").click();
    assert.equal(await box(t).inputValue(), "Dọn các đơn hàng cũ");
    await button("Từ chối").click();
    await p.getByText("Đã từ chối yêu cầu.").waitFor();
    assert.equal(play.ran.length, 2, "nothing started by itself");
    assert.notEqual((await ask("get_task_status", { task: job })).task.state, "pending");
  } finally {
    await cli.close();
  }
  // The key of those programs opens nothing else.
  for (const op of ["view", "settings", "run", "grant", "remember", "delete", "bind", "hybrid", "export"]) {
    const r = await fetch(pc.origin + "/hub/action", { method: "POST", headers: { Authorization: "Bearer " + pc.hub.clientToken }, body: JSON.stringify({ op, project: "Cá nhân", task, action: "state", text: "x", flow: ["codex"] }) });
    assert.equal(r.status, 400, op);
  }
  assert.equal(play.ran.length, 2);

  // An export of another service: read first, added after a yes.
  const said = "Phí giao mẫu hai mươi nghìn", old = [{ id: "mau-1", title: "Phí giao hàng", mapping: { a: { message: { author: { role: "user" }, content: { parts: [said] } } } } }];
  const kept = () => pc.hub.log.of("Cá nhân").filter((e) => e.text === said).length;
  await t.settings("Nhập hội thoại");
  const take = () => t.dialog().locator('input[type="file"]').setInputFiles({ name: "conversations.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(old)) });
  await take();
  await button("Thêm vào Cá nhân").waitFor();
  await button("Hủy").click();
  assert.equal(kept(), 0);
  await take();
  await button("Thêm vào Cá nhân").click();
  await p.getByText(/^Đã thêm 1 cuộc trò chuyện/).first().waitFor();
  assert.equal(kept(), 1);
  await p.keyboard.press("Escape");
  await p.getByRole("navigation", { name: "Các cuộc trò chuyện" }).getByText("Từ ứng dụng khác · 1").click();
  await p.getByText("Phí giao hàng").first().click();
  await p.getByText(said).last().waitFor();

  // Programs that are opened in the folder of the project find the Hub there.
  const folder = put(join(w.dir, "du-an"), { "README.md": "# A\n" });
  await t.settings("Công cụ AI trên máy");
  await t.line("AI mở trong thư mục của Cá nhân").getByText("Chọn thư mục của dự án trong mục Đồng bộ trước.").waitFor();
  await pc.hub.dispatch({ op: "bind", project: "Cá nhân", folder });
  await p.reload();
  await t.settings("Công cụ AI trên máy");
  await button("Nối với Hub").click();
  await button("Nối lại").waitFor();
  const { mcpServers } = JSON.parse(readFileSync(join(folder, ".mcp.json"), "utf8"));
  assert.equal(mcpServers["memory-hub"].args.at(-1), "Cá nhân");
  assert.equal(existsSync(join(folder, ".codex/hooks.json")), false, "its answers are not read before a yes");
  await p.getByRole("switch", { name: /Lưu hội thoại ngay khi AI trả lời/ }).click();
  await until(() => existsSync(join(folder, ".codex/hooks.json")), "the hook");
}

// The section for programs on this PC, and conversations that the Hub reads there.
async function reads({ world, visit }) {
  const w = await world(), pc = await w.main(), { hub, home, asked } = pc;
  const file = (k) => join(home, ".codex/sessions/2026/12/2" + k + "/rollout-2026-12-2" + k + "T10-00-00-0000000" + k + "-1111-4111-8111-111111111111.jsonl");
  const line = (role, text) => JSON.stringify({ timestamp: new Date().toISOString(), type: "response_item", payload: { type: "message", role, content: [{ type: role === "user" ? "input_text" : "output_text", text }] } }) + "\n";
  for (const k of [0, 1, 2]) {
    mkdirSync(dirname(file(k)), { recursive: true });
    writeFileSync(file(k), line("user", "Hàm tính giỏ hàng " + k) + line("assistant", "Đây là hàm số " + k + "."));
  }
  const t = await visit(pc.url), { p, button } = t, said = (text) => [...hub.log.events.values()].some((e) => e.text?.includes(text));
  await t.settings("Hội thoại trên máy này");
  const on = p.getByRole("switch", { name: "Lưu hội thoại Codex" });
  await on.waitFor();
  assert.equal(await on.isChecked(), false);
  assert(!said("Đây là hàm"), "nothing is read before it is asked for");
  await on.click();
  await button("Hủy", t.dialog("Lưu hội thoại Codex")).click();
  assert.equal(await on.isChecked(), false);
  await on.click();
  await t.look("capture", [390]);
  await p.getByRole("radio", { name: /Cả lịch sử cũ/ }).click();
  await button("Bắt đầu lưu").click();
  await t.toast("Đang lưu Codex vào Cá nhân.");
  await until(() => [0, 1, 2].every((k) => said("Đây là hàm số " + k)), "the old conversations");
  await t.look("sources", [390, 320]);
  // What is written from now on follows by itself. Turned off, nothing does.
  appendFileSync(file(2), line("user", "Thêm phí giao") + line("assistant", "Đã thêm phí giao."));
  await hub.inbox.scan("codex");
  await until(() => said("Đã thêm phí giao."), "the new answer");
  await on.click();
  await until(() => !hub.inbox.settings.codex.enabled, "the end of it");
  appendFileSync(file(2), line("assistant", "Nội dung riêng sau khi tắt."));
  await hub.inbox.scan("codex").catch(() => {});
  assert(!said("Nội dung riêng"));
  await p.keyboard.press("Escape");
  const list = p.getByRole("navigation", { name: "Các cuộc trò chuyện" });
  await list.getByText("Từ ứng dụng khác · 3").waitFor();
  await list.getByText("Hàm tính giỏ hàng 2").click();
  await p.getByText("Đã thêm phí giao.").waitFor();

  // The programs, how much is left of them, and a new version after a yes.
  await t.settings("Công cụ AI trên máy");
  const codex = t.line("Bản 0.98.0");
  await codex.getByText("Bản 0.98.0, có bản mới 0.99.1").waitFor();
  await codex.getByText(/64%/).waitFor();
  await t.line("Bản 1.6.3").getByText("Bản 1.6.3, mới nhất").waitFor();
  await p.getByText("Chưa cài trên máy này").waitFor();
  await t.look("tools", [390, 320]);
  await button("Cập nhật", codex).click();
  await button("Hủy", t.dialog()).click();
  const did = (id) => asked.filter((a) => a.id === id || a.action === id).length;
  assert.equal(did("installCli"), 0);
  await button("Cập nhật", codex).click();
  await t.dialog().getByText("Bản bạn đã cài trên máy vẫn giữ nguyên.").waitFor();
  await button("Cập nhật", t.dialog()).click();
  await t.toast("Codex 0.99.1 đã sẵn sàng.");
  assert.equal(did("installCli"), 1);

  // The key of Gemini stays on this PC, sealed.
  const key = "khoa-thu-khong-that-2026";
  await button("Thêm khóa").click();
  await t.label("Khóa API").fill(key);
  await button("Lưu khóa").click();
  await t.toast("Đã lưu khóa Gemini trên máy này.");
  await button("Thay khóa").waitFor();
  await hub.sync();
  assert(!everything(w.dir).includes(key) && !everything(pc.folder).includes(key));
  await choose(p, "Tùy chọn · Gemini", "Gỡ khóa khỏi máy này");
  await button("Thêm khóa").waitFor();
  assert.equal(process.env.GEMINI_API_KEY || "", "");

  // What was given up long ago does not come back: no window of another app is driven.
  assert.equal(await p.getByText(/Gửi vào cửa sổ|Điều khiển/).count(), 0);
}

// ---- Pressed twice, and typed on, before the Hub has taken the message.
async function swift({ world, visit }) {
  const play = programs(async () => ({ text: "Xong." })), w = await world(), pc = await w.main("PC-01", { play }), t = await visit(pc.url), { p } = t;
  const real = pc.hub.dispatch;
  let runs = 0;
  pc.hub.dispatch = async (a, ...rest) => {
    if (a.op === "run" && ++runs) await new Promise((done) => setTimeout(done, 600));
    return real(a, ...rest);
  };
  await box(t).fill("Xếp bữa trưa giúp mình");
  await t.button("Gửi").click();
  await p.keyboard.press("Enter");
  await p.keyboard.type("Thêm món canh");
  await p.locator(".feed").getByText("Xong.", { exact: true }).nth(1).waitFor();
  assert.equal(await box(t).inputValue(), "Thêm món canh");
  assert.equal(runs, 1);
  assert.equal(await p.getByRole("navigation", { name: "Các cuộc trò chuyện" }).locator(".thread").count(), 1);
  // Refused: the text is back, above what was written since.
  pc.hub.dispatch = async (a, ...rest) => {
    if (a.op !== "run") return real(a, ...rest);
    await new Promise((done) => setTimeout(done, 400));
    throw Error("Chưa nhận được.");
  };
  await box(t).press("Enter");
  await box(t).pressSequentially("và cơm");
  await p.getByText("Chưa nhận được.").waitFor();
  assert.equal(await box(t).inputValue(), "Thêm món canh\n\nvà cơm");
}

await parts("studio", { talk, swift, work, plans, apps, reads });
