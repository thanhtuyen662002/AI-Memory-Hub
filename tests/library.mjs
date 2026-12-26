// What a personal Hub does with the PC it runs on: conversations of other AI
// programs, tools, copies and recovery, and another PC that joins with a file,
// a code, the full package or the recovery password. The same PC and the same
// VPS go on from step to step; only programs and windows of Windows are played.
// `node tests/library.mjs sources` runs one part, also `tools`, `copies`, `file`, `key`, `first`.
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { everything, parts, put, until, workspace } from "./pc-fixture.mjs";
import { choose, fits } from "./ui.mjs";

const shop = "Website bán hàng", chủ = "chu@example.test";
const admin = "mat-khau-chu-1", device = "mat-khau-may-2", restore = "mat-khau-khoi-phuc-3";

// Conversations as Codex keeps them.
const talk = (home, name, text, more = "") =>
  put(home, { [".codex/sessions/2026/12/20/rollout-2026-12-20T10-00-00-" + name + ".jsonl"]:
    [["user", text], ["assistant", "Đây là hàm total. " + more]].map(([role, text], i) => JSON.stringify({
      timestamp: new Date(Date.now() - 1000 + i).toISOString(), type: "response_item",
      payload: { type: "message", role, content: [{ type: role === "user" ? "input_text" : "output_text", text }] },
    })).join("\n") + "\n" });
const uid = (n) => "0000000" + n + "-1111-4111-8111-111111111111";
const signUp = async (t) => {
  await t.settings("Tài khoản và thành viên");
  await t.label("Email").fill(chủ);
  await t.label("Mật khẩu").fill(admin);
  await t.label("Nhập lại mật khẩu").fill(admin);
  await t.button("Tạo tài khoản").click();
  await t.toast("Đã tạo tài khoản quản trị.");
};

// ---- Nothing of another program is read before the owner says so.
async function sources({ world, visit }) {
  const w = await world(), pc = await w.main(), { hub } = pc;
  for (const n of [1, 2, 3]) talk(pc.home, uid(n), "Viết hàm tính tổng giỏ hàng số " + n);
  await pc.project(shop);
  const t = await visit(pc.url), { p, button, label, toast } = t;
  const stored = (project) => hub.log.of(project).filter((e) => e.type === "import"), on = p.getByRole("switch", { name: "Lưu hội thoại Codex" });
  await t.settings("Hội thoại trên máy này");
  await t.text("Có 3 cuộc trò chuyện trên máy này").waitFor();
  await hub.inbox.tick();
  assert.equal(stored("Cá nhân").length, 0);
  await t.look("sources", [320, 390, 768, 1024]);
  // Only what comes from now on, unless the owner asks for more.
  await on.click();
  assert.equal(await p.getByRole("radio", { name: /^Chỉ tin mới/ }).isChecked(), true);
  await t.text(/đọc được những gì đã lưu. Đừng bật nếu có nội dung riêng tư/).waitFor();
  await t.shot("sources-begin");
  await p.keyboard.press("Escape");
  assert.equal(await on.isChecked(), false);
  assert.equal(hub.inbox.settings.codex?.enabled || false, false);
  await on.click();
  await button("Bắt đầu lưu").click();
  await toast("Đang lưu Codex vào Cá nhân.");
  await until(() => !hub.inbox.running.size && hub.inbox.settings.codex.checked, "the first look");
  assert.equal(stored("Cá nhân").length, 0);
  // A secret in a conversation is not kept.
  talk(pc.home, uid(4), "Viết hàm giảm giá", "Khóa là sk-" + "a1B2c3D4".repeat(5));
  await hub.inbox.scan("codex");
  assert.deepEqual(stored("Cá nhân").map((e) => e.text)[0], "Viết hàm giảm giá");
  assert(!stored("Cá nhân").some((e) => e.text.includes("a1B2c3D4")), "a key of a conversation was kept");
  await t.text(/^Lưu vào Cá nhân · 2 tin/).waitFor();
  // The whole history, in another project. What was there stays.
  await button("Đổi nơi lưu hoặc lấy lịch sử cũ · Codex").click();
  await choose(t.dialog(), "Lưu vào dự án", shop);
  await t.text("Những gì đã lưu trước đây vẫn ở Cá nhân.").waitFor();
  await p.getByRole("radio", { name: /^Cả lịch sử cũ/ }).click();
  await button("Lưu thay đổi").click();
  await toast("Đang lưu Codex vào " + shop + ".");
  await until(() => stored(shop).length === 8, "four conversations");
  assert.equal(stored("Cá nhân").length, 2);
  await on.click();
  await toast("Đã dừng lưu Codex.");
  talk(pc.home, uid(5), "Tin sau khi tắt");
  await hub.inbox.tick();
  assert.equal(stored(shop).length, 8);
  await on.click();
  await toast("Đang lưu tiếp Codex.");
  // What was said meanwhile stays out, and what comes now is taken.
  await hub.inbox.tick();
  assert.equal(stored(shop).length, 8);
  talk(pc.home, uid(6), "Tin sau khi bật lại");
  await hub.inbox.tick();
  await until(() => stored(shop).length === 10, "what came afterwards");
  assert(!stored(shop).some((e) => e.text === "Tin sau khi tắt"));
  // A site is asked in the same way, its window and the extension apart.
  const site = p.getByRole("switch", { name: "Lưu hội thoại ChatGPT" });
  await site.click();
  await button("Bắt đầu lưu").click();
  await button("Đổi nơi lưu hoặc lấy lịch sử cũ · ChatGPT").waitFor();
  assert.equal(!!hub.inbox.settings.openai.desktop, false);
  await button("Thử nghiệm: đọc cửa sổ ChatGPT và Claude").click();
  await p.getByRole("switch", { name: "Đọc cửa sổ ChatGPT" }).click();
  await toast("Đang đọc cửa sổ ChatGPT.");
  await p.getByRole("switch", { name: "Đọc cửa sổ ChatGPT" }).click();
  await toast("Đã dừng đọc cửa sổ ChatGPT.");
  assert.equal(await site.isChecked(), true);
  await button("Cài tiện ích").click();
  await button("Nối Hub với Edge").click();
  await t.text("Đã nối với Edge").waitFor();
  assert.deepEqual(pc.asked.filter((a) => a.action === "extension").map((a) => a.browser), ["Edge"]);
  await t.look("extension");
  await p.keyboard.press("Escape");
  await t.line("Tên tài khoản khi nhập tệp: Chính").getByRole("button", { name: "Đổi tên" }).click();
  await label("Tên tài khoản").fill("Gói gia đình");
  await button("Lưu tên").click();
  await t.text("Tên tài khoản khi nhập tệp: Gói gia đình").waitFor();
  // The kept conversations are there to read.
  await p.keyboard.press("Escape");
  await choose(p, "Dự án", shop);
  await button("Từ ứng dụng khác · 5").waitFor();
  await button("Viết hàm tính tổng giỏ hàng số 2").click();
  await p.locator(".answer").filter({ hasText: "Đây là hàm total." }).waitFor();
  // The whole group goes after a yes, the open one too, and what the owner wrote stays.
  hub.log.add("viec-rieng", { project: shop, type: "message", text: "Việc tự viết trong Hub" });
  await button("Việc tự viết trong Hub").waitFor();
  await t.look("group", [320, 390, 768, 1440]);
  await button("Xóa cả nhóm").click();
  await t.dialog().getByText("Xóa 5 cuộc trò chuyện từ ứng dụng khác?").waitFor();
  await t.shot("group-ask");
  await button("Hủy").click();
  assert.equal(stored(shop).length, 10, "a no deletes nothing");
  await button("Xóa cả nhóm").click();
  await button("Xóa cả 5 cuộc").click();
  await toast("Đã xóa 5 cuộc trò chuyện.");
  await button("Từ ứng dụng khác · 5").waitFor({ state: "detached" });
  assert.equal(await button("Xóa cả nhóm").count(), 0);
  assert.equal(stored(shop).length, 0);
  assert.equal(stored("Cá nhân").length, 2, "another project keeps its own");
  assert.equal(hub.log.rows("viec-rieng").length, 1, "what was written in the Hub is gone");
  // The program still has them. They do not come back, not even when all is read again.
  await hub.inbox.tick();
  await hub.inbox.scan("codex");
  assert.equal(stored(shop).length, 0, "what was deleted came back");
}

// ---- The AI programs of this PC, a key, and what the Hub can add to itself.
async function tools({ world, visit }) {
  const key = "khoa-thu-khong-that-0123456789", finder = { state: "missing" }, w = await world();
  const pc = await w.main("PC-01", { usual: true, given: { semantic: () => finder, installModel: () => ((finder.state = "downloading"), { ok: true }) } }), { hub } = pc;
  const folder = put(w.folder("kế toán"), { "README.md": "# Kế toán\n" });
  const t = await visit(pc.url), { p, button, label, toast } = t;
  await t.settings("Công cụ AI trên máy");
  await t.text("Bản 0.98.0, có bản mới 0.99.1").waitFor();
  await t.text("Bản 1.6.3, mới nhất").waitFor();
  await t.text("Phần bổ sung").waitFor();
  await t.look("tools", [320, 390, 768, 1024]);
  // Nothing is installed without a yes.
  const done = (action) => pc.asked.filter((a) => a.action === action).map(({ id, action, project, op, ...a }) => a);
  await button("Cập nhật", t.line("Codex")).click();
  await t.dialog("Cập nhật Codex 0.99.1?").getByRole("button", { name: "Hủy" }).click();
  assert.deepEqual(done("installCli"), []);
  await button("Cập nhật", t.line("Codex")).click();
  await button("Cập nhật", t.dialog("Cập nhật Codex 0.99.1?")).click();
  await toast("Codex 0.99.1 đã sẵn sàng.");
  assert.equal(done("installCli")[0].version, "0.99.1");
  await button("Đăng nhập", t.line("Antigravity")).click();
  await until(() => done("loginCli").length, "the sign-in");
  // The key is sealed on this PC and never shown again.
  await button("Thêm khóa").click();
  await label("Khóa API").fill("sai khoa");
  await button("Lưu khóa").click();
  await t.text("Kiểm tra lại khóa API và tên model.").waitFor();
  assert.equal(existsSync(join(pc.folder, "gemini.sealed")), false);
  await label("Khóa API").fill(key);
  assert.equal(await label("Khóa API").getAttribute("type"), "password");
  await button("Lưu khóa").click();
  await toast("Đã lưu khóa Gemini trên máy này.");
  assert.equal(existsSync(join(pc.folder, "gemini.sealed")), true);
  assert(!everything(pc.folder).includes(key), "the key lies open on this PC");
  assert(!(await p.content()).includes(key));
  await button("Thay khóa").waitFor();
  await button("Tùy chọn · Gemini").click();
  await p.getByRole("menuitem", { name: "Gỡ khóa khỏi máy này" }).click();
  await toast("Đã gỡ khóa Gemini.");
  assert.equal(existsSync(join(pc.folder, "gemini.sealed")), false);
  assert.equal(process.env.GEMINI_API_KEY, undefined);
  // Every state of the search by meaning.
  await button("Tải về").click();
  await t.text(/^Đang tải, đã nhận 0\/135 MB…/).waitFor();
  finder.state = "error";
  await button("Tải lại").waitFor();
  Object.assign(finder, { state: "ready", indexed: 40, total: 40 });
  await t.text("Đang dùng. Đã đọc 40/40 mục.").waitFor();
  // The AI programs learn about the Hub only in a folder the owner chose.
  await button("Chọn thư mục").click();
  await label("Thư mục trên máy này").fill(folder);
  await button("Dùng thư mục này").click();
  await button("Chọn tệp để đồng bộ").waitFor();
  await t.settings("Công cụ AI trên máy");
  assert.equal(existsSync(join(folder, ".mcp.json")), false);
  await button("Nối với Hub").click();
  await toast("Đã nối. Mở lại dự án trong ứng dụng AI và cho phép kết nối.");
  await button("Nối lại").waitFor();
  const { mcpServers } = JSON.parse(readFileSync(join(folder, ".mcp.json"), "utf8"));
  assert.equal(mcpServers["memory-hub"].args[1], "Cá nhân");
  assert(![hub.token, hub.clientToken, hub.log.key.toString("hex")].some((k) => everything(folder).includes(k)));
  assert.equal(existsSync(join(folder, ".codex/hooks.json")), false);
  await p.getByRole("switch", { name: "Lưu hội thoại ngay khi AI trả lời trong thư mục này" }).click();
  await toast(/^Đang lưu\. Mở lại dự án/);
  assert.equal(existsSync(join(folder, ".codex/hooks.json")), true);
  assert.equal(hub.bindings[workspace("Cá nhân")].capture, true);
}

// ---- Copies, starting with Windows, and the recovery password.
async function copies({ world, visit }) {
  const w = await world(), pc = await w.main(), { hub } = pc, t = await visit(pc.url), { p, button, label, toast } = t;
  const task = crypto.randomUUID(), secret = "chuyện riêng 4821";
  hub.log.add(task, { project: "Cá nhân", type: "user", title: "Riêng", text: secret });
  await hub.sync();
  await t.settings("Sao lưu và khởi động");
  await button("Sao lưu ngay").click();
  await toast("Đã sao lưu trên máy này.");
  await t.text(/lần gần nhất lúc/).waitFor();
  assert(everything(join(pc.folder, "backups")).startsWith("SQLite format 3"));
  assert(!everything(join(pc.folder, "backups")).includes(Buffer.from(secret).toString("latin1")), "the copy is not sealed");
  // The switch writes one file for Windows, and takes it away again.
  const starts = join(process.env.APPDATA, "Microsoft/Windows/Start Menu/Programs/Startup/AI Memory Hub.vbs"), start = p.getByRole("switch", { name: "Tự mở Hub khi đăng nhập Windows" });
  assert.equal(await start.isChecked(), false);
  await start.click();
  await until(() => existsSync(starts), "the file for Windows");
  assert(readFileSync(starts, "utf16le").includes("agent/launch.mjs"));
  await p.getByRole("switch", { name: "Tự mở Hub khi đăng nhập Windows", checked: true }).click();
  await until(() => !existsSync(starts), "no file for Windows");
  // The recovery needs an account first.
  await signUp(t);
  await t.settings("Sao lưu và khởi động");
  await t.text("Chưa bật").waitFor();
  await t.look("backup", [320, 390, 768]);
  await button("Thiết lập").click();
  const fill = async (admin, one, two = one) => {
    await label("Mật khẩu quản trị").fill(admin);
    await label("Mật khẩu khôi phục mới").fill(one);
    await label("Nhập lại mật khẩu khôi phục").fill(two);
  };
  await label("Mật khẩu quản trị").waitFor();
  await t.look("recovery");
  await fill("sai-mat-khau", restore);
  await button("Bật khôi phục").click();
  await t.text("Email hoặc mật khẩu chưa đúng.").waitFor();
  assert.equal(w.sealed, null);
  await fill(admin, admin);
  await button("Bật khôi phục").click();
  await t.text(/khác mật khẩu/i).first().waitFor();
  assert.equal(w.sealed, null);
  await fill(admin, restore);
  await button("Bật khôi phục").click();
  await button("Đổi mật khẩu khôi phục").waitFor();
  const before = w.sealed;
  assert(![restore, admin, hub.log.key.toString("hex")].some((x) => before.includes(x)), "the VPS could open the recovery");
  await button("Đổi mật khẩu khôi phục").click();
  await fill(admin, restore + "9");
  await button("Đổi mật khẩu").click();
  await until(() => w.sealed !== before, "another password");
  await button("Tắt khôi phục").click();
  await label("Mật khẩu quản trị").fill("sai-mat-khau");
  const off = () => button("Tắt khôi phục", t.dialog()).click();
  await off();
  await t.text("Email hoặc mật khẩu chưa đúng.").waitFor();
  assert.notEqual(w.sealed, null);
  await label("Mật khẩu quản trị").fill(admin);
  await off();
  await until(() => w.sealed === null, "no recovery");
}

// ---- Another PC of the owner, in each of the four ways.
async function owner({ world, visit }) {
  const w = await world(), pc = await w.main(), t = await visit(pc.url), { p, button, label } = t;
  await pc.project(shop);
  const add = async (way) => {
    await t.settings("Đồng bộ");
    await button("Thêm máy").click();
    if (way === "pack") return;
    await label("Mật khẩu cho máy mới").fill(device);
    await label("Nhập lại mật khẩu").fill(device);
    if (!way) return;
    await button("Cách khác").click();
    await p.getByRole("radio", { name: way }).click();
  };
  const open = async (page) => {
    const n = await visit(page.url), get = (id) => n.p.locator("#" + id);
    assert.equal(new URL(n.p.url()).hash, "", "the key stays in the address");
    return { ...n, ...page, get, says: (x) => get("note").filter({ hasText: x }).waitFor(), take: (name, text) => get("file").setInputFiles({ name, mimeType: "application/json", buffer: Buffer.from(text) }) };
  };
  const joined = (folder) => readFileSync(join(folder, "vault.key"), "utf8");
  return { w, pc, t, add, open, joined, vault: pc.hub.log.key.toString("hex") };
}
// With a file: the full package before there is an account, then a small one.
async function byFile(tools) {
  const { w, pc, t, add, open, joined, vault } = await owner(tools), { button, label } = t, { visit } = tools;
  await add("pack");
  await button("Không tạo tài khoản: dùng gói đầy đủ").click();
  await label("Mật khẩu cho máy mới").fill(device);
  await label("Nhập lại mật khẩu").fill(device + "x");
  await button("Tải gói đầy đủ").click();
  await t.text("Hai mật khẩu chưa khớp.").waitFor();
  await label("Nhập lại mật khẩu").fill(device);
  const pack = await t.file(() => button("Tải gói đầy đủ").click());
  assert.equal(pack.name, "Memory-Hub.aimh");
  assert(![device, vault, pc.read("access"), w.key].some((x) => pack.text.includes(x)), "the package shows a secret");
  await button("Xong").click();
  const a = await open(await w.setup("máy gói"));
  // Only this page, with its key, may ask for anything.
  const ask = (path, headers) => a.context.request.post(a.origin + "/" + path, { headers }).then((r) => r.status());
  for (const path of ["pair", "choose-key", "choose-vps", "initial-folder", "inspect", "direct"]) {
    assert.equal(await ask(path, { Origin: a.origin }), 403, path + " without the key");
    assert.equal(await ask(path, { Origin: "https://example.test", "X-Hub-Pair": a.token }), 403, path + " from another site");
    assert.equal(await ask(path, { "X-Hub-Pair": a.token }), 403, path + " from no page");
  }
  assert.equal(await a.get("pass").isVisible(), false);
  await a.look("join", [320, 390, 768]);
  await a.take("ghi-chu.txt", "x");
  await a.says("Chọn tệp .aimember hoặc .aimh");
  await a.take(pack.name, pack.text);
  const own = join(w.dir, "vps.key");
  writeFileSync(own, "invented");
  await a.p.route("**/choose-key", (r) => r.fulfill({ body: own }));
  await a.button("Chọn tệp khóa SSH").click();
  await until(async () => (await a.get("path").inputValue()) === own, "the chosen key");
  await a.get("pass").fill("sai-mat-khau-goi");
  await a.button("Ghép và mở Hub").click();
  await a.says("Chưa ghép được. Kiểm tra mật khẩu và gói .aimh.");
  assert.equal(existsSync(join(a.folder, "profile.json")), false);
  await a.get("pass").fill(device);
  // Another file starts over: nothing typed for the first one stays.
  await a.button("Bỏ tệp").click();
  assert.equal(await a.get("pass").inputValue(), "");
  await a.take(pack.name, pack.text);
  await a.get("path").fill(own);
  await a.get("pass").fill(device);
  await a.button("Ghép và mở Hub").click();
  await a.says("Đã ghép máy. Bạn có thể đóng trang này.");
  assert.equal(joined(a.folder), vault);

  // With an account: a small file, for a PC without any key.
  await signUp(t);
  await add();
  await t.look("add");
  const small = await t.file(() => button("Tải tệp").click());
  assert.equal(small.name, "Hub-may-ca-nhan.aimember");
  assert(![device, admin, vault, pc.read("access"), w.key].some((x) => small.text.includes(x)), "the file shows a secret");
  await t.text("Làm tiếp trên máy mới").waitFor();
  await t.shot("add-done");
  await button("Xong").click();
  const b = await open(await w.setup("máy tệp", false));
  await b.take(small.name, small.text);
  assert.equal(await b.get("path").isVisible(), false);
  await b.get("pass").fill("sai-mat-khau-may");
  await b.button("Đăng nhập").click();
  await b.says("Email hoặc mật khẩu chưa đúng.");
  assert.equal(existsSync(join(b.folder, "vault.key")), false);
  await b.get("pass").fill(device);
  await b.button("Đăng nhập").click();
  await b.says("Đã kết nối. Hub đang mở trên máy này.");
  assert.equal(joined(b.folder), vault);
  assert(!everything(b.folder).includes(device));
  // It has the same data, and passes the file on without a new password.
  const second = await w.start("LAPTOP", b.folder), l = await visit(second.url);
  await second.hub.sync();
  await choose(l.p, "Dự án", shop);
  await l.settings("Đồng bộ");
  await l.button("Thêm máy").click();
  const passed = JSON.parse((await l.file(() => l.button("Tải tệp").click())).text);
  assert.deepEqual([passed.id, passed.ticket], [JSON.parse(small.text).id, undefined]);
}
// With the VPS key: a code of the PC, or the recovery password when the PC is gone.
async function byKey(tools) {
  const { w, t, add, open, joined, vault } = await owner(tools), { button, label } = t;
  await signUp(t);
  await add(/^Qua VPS/);
  await button("Cho phép ghép").click();
  const code = (await t.text(/^Chọn mã máy/).innerText()).match(/mã máy (\S+)/)[1];
  await button("Xong").click();
  const c = await open(await w.setup("máy mã"));
  await c.button(/Dùng khóa VPS/).click();
  await c.p.route("**/choose-vps", (r) => r.fulfill({ body: "D:\\Keys\\VPS" }));
  const look = async (n) => {
    await n.get("folder").fill("D:\\Keys\\VPS");
    await n.button("Kiểm tra VPS").click();
    await n.get("verified").waitFor();
  };
  await c.get("folder").fill("D:\\Trống");
  await c.button("Kiểm tra VPS").click();
  await c.says("Thư mục này không có khóa SSH");
  await c.button("Chọn thư mục").click();
  await until(async () => (await c.get("folder").inputValue()) === "D:\\Keys\\VPS", "the chosen folder");
  await c.button("Kiểm tra VPS").click();
  await c.get("verified").waitFor();
  assert.match(await c.get("fingerprint").innerText(), /^SHA256:a{43}$/);
  const way = c.p.getByRole("radio", { name: new RegExp("^Dùng chung dữ liệu với PC.*" + code) });
  assert.equal(await way.isChecked(), true);
  // The password was made on the PC, so it is asked once.
  assert.deepEqual([await c.get("deviceRepeat").isVisible(), await c.get("adminPassword").isVisible()], [false, false]);
  await c.look("code");
  await c.get("devicePassword").fill("sai-mat-khau-may");
  await c.button("Ghép máy này").click();
  await c.says("Email hoặc mật khẩu chưa đúng.");
  assert.equal(await c.get("devicePassword").inputValue(), "");
  assert.equal(existsSync(join(c.folder, "vault.key")), false);
  await c.get("devicePassword").fill(device);
  await c.get("devicePassword").press("Enter");
  await c.says("Đã ghép với dữ liệu chung. Hub đang mở.");
  assert.equal(joined(c.folder), vault);
  // The code worked once.
  const again = await open(await w.setup("máy mã 2"));
  await again.get("vpsTab").click();
  await look(again);
  assert.equal(await again.p.getByRole("radio", { name: /^Dùng chung/ }).count(), 0);

  await t.settings("Sao lưu và khởi động");
  await button("Thiết lập").click();
  await label("Mật khẩu quản trị").fill(admin);
  await label("Mật khẩu khôi phục mới").fill(restore);
  await label("Nhập lại mật khẩu khôi phục").fill(restore);
  await button("Bật khôi phục").click();
  await button("Đổi mật khẩu khôi phục").waitFor();
  const r = await open(await w.setup("máy khôi phục"));
  await r.get("vpsTab").click();
  await look(r);
  assert.equal(await r.p.getByRole("radio", { name: /^Khôi phục dữ liệu chung/ }).isChecked(), true);
  await r.look("recover", [320, 390]);
  const fill = async (secret, one, two = one) => {
    await r.get("recoveryPassword").fill(secret);
    await r.get("devicePassword").fill(one);
    await r.get("deviceRepeat").fill(two);
    await r.button("Ghép máy này").click();
  };
  await fill(restore, device, device + "x");
  await r.says("Hai lần nhập mật khẩu chưa khớp.");
  await fill(restore, restore);
  await r.says("Dùng mật khẩu máy khác mật khẩu khôi phục.");
  await fill("sai-khoi-phuc", device);
  await r.get("note").filter({ hasText: /mật khẩu khôi phục/i }).filter({ hasNotText: "khác mật khẩu" }).waitFor();
  for (const id of ["recoveryPassword", "devicePassword", "deviceRepeat"]) assert.equal(await r.get(id).inputValue(), "", id);
  assert.equal(existsSync(join(r.folder, "vault.key")), false);
  await fill(restore, device);
  await r.says("Đã ghép với dữ liệu chung. Hub đang mở.");
  assert.equal(joined(r.folder), vault);
  assert(![restore, device].some((x) => everything(r.folder).includes(x)), "a password lies open on the new PC");
}

// ---- The first PC of all makes the account of the owner, with data of its own.
async function newVps({ world, visit }) {
  const w = await world(), page = await w.setup("máy đầu"), t = await visit(page.url), { p, button } = t, get = (id) => p.locator("#" + id);
  const says = (x) => get("note").filter({ hasText: x }).waitFor();
  await get("vpsTab").click();
  await get("folder").fill("D:\\Keys\\VPS");
  await button("Kiểm tra VPS").click();
  await get("verified").waitFor();
  await p.getByRole("radio", { name: /^Tạo dữ liệu riêng cho máy này/ }).click();
  await t.look("own", [320, 390, 768]);
  const fill = async (one, two, mine, agreed) => {
    await get("owner").fill(chủ);
    await get("adminPassword").fill(one);
    await get("adminRepeat").fill(two);
    await get("devicePassword").fill(mine);
    await get("deviceRepeat").fill(mine);
    await get("consent").setChecked(agreed);
    await button("Ghép máy này").click();
  };
  await fill(admin, admin + "x", device, true);
  await says("Hai lần nhập mật khẩu chưa khớp.");
  await fill(admin, admin, admin, true);
  await says("Dùng mật khẩu máy khác mật khẩu quản trị.");
  // Without the tick the form is not sent at all.
  await fill(admin, admin, device, false);
  assert.equal(await get("consent").evaluate((e) => e.validity.valueMissing), true);
  assert.equal(w.accounts.get("owner"), undefined);
  // The link breaks right after the key was entered: nothing half done stays.
  const { set } = w.keys;
  w.keys.set = (...a) => (set.apply(w.keys, a), (w.keys.set = set), (() => { throw Error("Mất kết nối VPS giữa chừng."); })());
  await get("consent").check();
  await button("Ghép máy này").click();
  await get("note").filter({ hasText: "VPS đã có quản trị viên." }).waitFor();
  for (const id of ["adminPassword", "adminRepeat", "devicePassword", "deviceRepeat"]) assert.equal(await get(id).inputValue(), "", id);
  assert.deepEqual([w.keys.size, w.accounts.act({ op: "list" }, true).members.length, existsSync(join(page.folder, "profile.json"))], [0, 0, false]);
  // The account is there now, so its password is asked once.
  await button("Kiểm tra VPS").click();
  await p.getByRole("radio", { name: /^Tạo dữ liệu riêng cho máy này/ }).click();
  assert.equal(await get("adminRepeat").isVisible(), false);
  await get("owner").fill(chủ);
  await get("adminPassword").fill(admin);
  await get("devicePassword").fill(device);
  await get("deviceRepeat").fill(device);
  await get("consent").check();
  await button("Ghép máy này").click();
  await says("Đã tạo dữ liệu riêng cho máy này. Hub đang mở.");
  const { member } = JSON.parse(readFileSync(join(page.folder, "profile.json"), "utf8"));
  assert.equal(w.accounts.actor(member), member, "it is not the shared data");
  assert(![admin, device, chủ].some((x) => everything(page.folder).includes(x)));
  const main = await w.main("PC-01"), own = await w.start("LAPTOP", page.folder);
  assert.notEqual(main.hub.log.key.toString("hex"), own.hub.log.key.toString("hex"));
  own.hub.log.add(crypto.randomUUID(), { project: "Dự án của laptop", type: "user", text: "chỉ ở đây" });
  await own.hub.sync();
  await main.hub.sync();
  assert.deepEqual([main.hub.projects(), own.hub.projects()], [["Cá nhân"], ["Cá nhân", "Dự án của laptop"]]);
  await fits(p, "done");
}

await parts("library", { file: byFile, key: byKey, copies, tools, first: newVps, sources });
