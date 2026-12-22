// Several people and several PCs on one VPS: an invitation that opens the Hub
// once and only for its person, data that stays apart, a lock that works at
// once, and work that one PC of the owner gives to another.
// `node tests/peers-ui.mjs work` runs one part, also `invite`, `guest`, `consent`.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { everything, git, parts, put, until } from "./pc-fixture.mjs";
import { choose } from "./ui.mjs";

const shop = "Website bán hàng", chủ = "chu@example.test", linh = "linh@example.test";
const admin = "mat-khau-chu-1", hers = "mat-khau-linh-2", device = "mat-khau-may-3";
// What the VPS itself keeps, without the folders of the PCs beside it.
const stored = (w) => readdirSync(w.dir).map((n) => join(w.dir, n)).filter((f) => statSync(f).isFile()).map((f) => readFileSync(f)).map((b) => b.toString("utf8")).join("\n");
const signUp = async (t) => {
  await t.settings("Tài khoản và thành viên");
  await t.label("Email").fill(chủ);
  await t.label("Mật khẩu").fill(admin);
  await t.label("Nhập lại mật khẩu").fill(admin);
  await t.button("Tạo tài khoản").click();
  await t.toast("Đã tạo tài khoản quản trị.");
};
// The page on a PC that has no Hub yet, with the file that was sent to it.
async function enter({ visit }, page, name, text) {
  const n = await visit(page.url), get = (id) => n.p.locator("#" + id);
  await get("file").setInputFiles({ name, mimeType: "application/json", buffer: Buffer.from(text) });
  return { ...n, ...page, get, says: (x) => get("note").filter({ hasText: x }).waitFor() };
}

const private1 = "Lương tháng 12 của quán", private2 = "Kế hoạch mở tiệm của Linh";
// Asks the Hub of a PC about its account, as a page would.
const ask = (m, op, more, { headers = {}, session = m.hub.token, origin = m.origin } = {}) => fetch(m.origin + "/hub/account", {
  method: "POST", headers: { "Content-Type": "application/json", Origin: origin, "X-Hub-Session": session, ...headers }, body: JSON.stringify({ op, ...more }),
}).then((r) => r.status);
const cookies = async (t) => ({ Cookie: (await t.context.cookies()).map((c) => c.name + "=" + c.value).join("; ") });
async function send(t, email) {
  await t.button("Mời người").click();
  await t.label("Email", t.dialog("Mời người dùng Hub")).fill(email);
  return t.button("Tải tệp mời");
}
async function owner({ world, visit }) {
  const w = await world(), pc = await w.main(), t = await visit(pc.url), vault = pc.hub.log.key.toString("hex");
  w.engine.scope("owner").save("profiles", [{ id: crypto.randomUUID(), name: "Nắng", agent: "codex", method: "device", state: "ready", created: 1, checked: Date.now(), limits: [] }]);
  await pc.project("Sổ của chủ");
  pc.hub.log.add(crypto.randomUUID(), { project: "Sổ của chủ", type: "user", text: private1 });
  await pc.hub.sync();
  return { w, pc, t, vault };
}

// ---- The file of an invitation opens a Hub once, and shows nothing of the owner.
async function invite(tools) {
  const { w, pc, t, vault } = await owner(tools), { p, button, label, text } = t;
  await t.settings("Tài khoản và thành viên");
  for (const [password, says] of [["ngan", "Mật khẩu cần từ 10 ký tự."], [admin + "x", "Hai mật khẩu chưa khớp."]]) {
    await label("Email").fill(chủ);
    await label("Mật khẩu").fill(password);
    await label("Nhập lại mật khẩu").fill(password === "ngan" ? password : admin);
    await button("Tạo tài khoản").click();
    await text(says).waitFor();
  }
  await signUp(t);
  await text("Chưa mời ai").waitFor();
  await t.look("people-none");
  // Since there is an account, the key of the page is not enough any more.
  for (const op of ["list", "invite", "companion", "deviceFile", "recoveryStatus"]) assert.equal(await ask(pc, op, { email: "x@example.test" }), 403, op);
  const headers = await cookies(t);
  assert.equal(await ask(pc, "list", {}, { headers }), 200);
  assert.equal(await ask(pc, "list", {}, { headers, session: "0".repeat(64) }), 403);
  assert.equal(await ask(pc, "list", {}, { headers, origin: "https://example.test" }), 403);

  const press = await send(t, linh), file = await t.file(() => press.click());
  assert.equal(file.name, "Memory-Hub-linh.aimember");
  assert(![vault, admin, chủ, pc.read("access"), w.key, private1].some((x) => file.text.includes(x)), "the file shows something of the owner");
  assert.deepEqual(Object.keys(JSON.parse(file.text)).filter((k) => /pass|vault|access/i.test(k)), []);
  await text("Đã tạo tệp mời").waitFor();
  await t.look("invited");
  await button("Xong").click();
  await (await send(t, linh)).click();
  await text("Email đã được mời hoặc đã đăng ký.").waitFor();
  await p.keyboard.press("Escape");
  // Taken back: that file opens nothing.
  const wrong = await send(t, "nam@example.test"), lost = await t.file(() => wrong.click());
  await button("Xong").click();
  await button("Hủy lời mời", t.line("nam@example.test")).click();
  await button("Hủy lời mời", t.dialog("Hủy lời mời cho nam@example.test?")).click();
  await t.line("nam@example.test").waitFor({ state: "detached" });
  const outside = await enter(tools, await w.setup("máy của Nam", false), lost.name, lost.text);
  await outside.get("pass").fill(hers);
  await outside.get("again").fill(hers);
  await outside.button("Đăng ký và mở Hub").click();
  // Its key is gone from the VPS, so it does not even reach the accounts.
  await outside.says(/^Không vào được VPS/);
  assert.equal(existsSync(join(outside.folder, "vault.key")), false);

  const g = await enter(tools, await w.setup("máy của Linh", false), file.name, file.text);
  assert.equal(await g.get("path").isVisible(), false);
  await g.look("register", [320, 390]);
  await g.get("pass").fill(hers);
  await g.get("again").fill(hers + "x");
  await g.button("Đăng ký và mở Hub").click();
  await g.says("Hai mật khẩu chưa khớp.");
  assert.equal(existsSync(join(g.folder, "vault.key")), false);
  await g.get("again").fill(hers);
  await g.button("Đăng ký và mở Hub").click();
  await g.says("Đã kết nối. Hub đang mở trên máy này.");
  assert.notEqual(readFileSync(join(g.folder, "vault.key"), "utf8"), vault, "the guest got the key of the owner");
  assert(![vault, admin, hers, private1].some((x) => everything(g.folder).includes(x)));
  // The same file a second time, with a password of somebody else.
  const thief = await enter(tools, await w.setup("máy lạ", false), file.name, file.text);
  await thief.get("pass").fill(hers + "9");
  await thief.get("again").fill(hers + "9");
  await thief.button("Đăng ký và mở Hub").click();
  await thief.says("Lời mời không hợp lệ, đã hết hạn hoặc đã được dùng.");
  assert.equal(existsSync(join(thief.folder, "vault.key")), false);
}

// ---- Two people on one VPS: neither sees the other, and a lock works at once.
async function guest(tools) {
  const { visit } = tools, { w, pc, t } = await owner(tools), { button, text } = t;
  await signUp(t);
  const press = await send(t, linh), file = await t.file(() => press.click());
  await button("Xong").click();
  const g = await enter(tools, await w.setup("máy của Linh", false), file.name, file.text);
  await g.get("pass").fill(hers);
  await g.get("again").fill(hers);
  await g.button("Đăng ký và mở Hub").click();
  await g.says("Đã kết nối. Hub đang mở trên máy này.");
  // Each has the own data, on the PC and on the VPS.
  const other = await w.start("LAPTOP-LINH", g.folder), l = await visit(other.url);
  await other.project("Tiệm của Linh");
  other.hub.log.add(crypto.randomUUID(), { project: "Tiệm của Linh", type: "user", text: private2 });
  await other.hub.sync();
  await pc.hub.sync();
  assert.deepEqual([pc.hub.projects(), other.hub.projects()], [["Cá nhân", "Sổ của chủ"], ["Cá nhân", "Tiệm của Linh"]]);
  assert(![private1, private2].some((x) => stored(w).includes(x)), "a conversation lies on the VPS in plain words");
  await l.settings("Tài khoản AI");
  await l.text(/Chưa có tài khoản nào/).waitFor();
  assert.equal(await l.text("Nắng").count(), 0, "the guest saw an account of the owner");
  await l.settings("Tài khoản");
  await l.text("Cuộc trò chuyện và ghi nhớ trong Hub này là của riêng bạn.").waitFor();
  assert.equal(await l.button("Mời người").count(), 0);
  await l.look("guest", [390]);
  const mine = await cookies(l);
  for (const op of ["list", "invite", "disable", "recoveryStatus"]) assert.equal(await ask(other, op, { email: "x@example.test", id: "x" }, { headers: mine }), 403, op + " by a guest");
  // Her own key does not open the door of somebody else on the VPS.
  const { member } = JSON.parse(other.read("profile.json")), access = other.read("access").trim();
  const knock = (id, path = "/api/sync") => fetch(w.url + path, { method: "POST", headers: { "X-Hub-Person": id, Authorization: "Member " + access }, body: JSON.stringify({ cursor: 0, batch: [] }) }).then((r) => r.status);
  assert.equal(await knock(member), 200);
  for (const id of ["owner", "", crypto.randomUUID()]) assert.equal(await knock(id), 403, "as " + (id || "nobody"));

  // Locked: at once on her PC too. Unlocked, the password is asked again.
  await t.settings("Giao diện");
  await t.settings("Tài khoản và thành viên");
  await button("Khóa", t.line(linh)).click();
  await text("Người này bị đăng xuất và ngừng đồng bộ. Dữ liệu của họ vẫn còn, bạn mở khóa lại được.").waitFor();
  await t.shot("lock");
  await button("Khóa", t.dialog()).last().click();
  await t.line(linh).getByText("Đã khóa").waitFor();
  await t.look("people", [320, 390, 768]);
  assert.equal(await knock(member), 403);
  await other.hub.sync().catch(() => {});
  assert.equal(other.hub.suspended, true);
  await l.p.reload();
  await l.p.getByRole("heading", { name: "Đăng nhập" }).waitFor();
  assert(!(await l.p.content()).includes("Tiệm của Linh"), "a locked Hub still shows its projects");
  assert.equal((await fetch(other.origin + "/hub/action", { method: "POST", headers: { "Content-Type": "application/json", Origin: other.origin, "X-Hub-Session": other.hub.token, ...mine }, body: JSON.stringify({ op: "view", project: "Tiệm của Linh" }) })).status, 403);
  await l.look("signin", [320, 390]);
  const again = async (password) => {
    await l.label("Mật khẩu").fill(password);
    await l.button("Đăng nhập").click();
  };
  await again(hers);
  await l.p.locator(".fieldError").first().waitFor();
  await button("Mở khóa", t.line(linh)).click();
  await t.line(linh).getByText("Đang dùng").waitFor();
  await again("sai-mat-khau-linh");
  await l.text("Email hoặc mật khẩu chưa đúng.").waitFor();
  await again(hers);
  await l.p.getByRole("heading", { name: "Đăng nhập" }).waitFor({ state: "detached" });
  await until(() => !other.hub.suspended, "the Hub of the guest");
  await other.hub.sync();
  assert(other.hub.log.all.some((e) => e.text === private2));
}

// A second PC of the owner, let in with a small file.
async function pair(tools, play) {
  const { world, visit } = tools, w = await world(), pc = await w.main("PC-01", { play: async () => ({ text: "PC-01 trả lời." }) }), t = await visit(pc.url);
  await pc.project(shop);
  await pc.hub.sync();
  await signUp(t);
  await t.settings("Đồng bộ");
  await t.button("Thêm máy").click();
  await t.label("Mật khẩu cho máy mới").fill(device);
  await t.label("Nhập lại mật khẩu").fill(device);
  const file = await t.file(() => t.button("Tải tệp").click());
  await t.button("Xong").click();
  const n = await enter(tools, await w.setup("laptop", false), file.name, file.text);
  await n.get("pass").fill(device);
  await n.button("Đăng nhập").click();
  await n.says("Đã kết nối. Hub đang mở trên máy này.");
  const laptop = await w.start("LAPTOP", n.folder, { play }), l = await visit(laptop.url);
  await laptop.hub.sync();
  // The same project in a folder of each PC, as Git keeps it.
  for (const m of [pc, laptop]) {
    const folder = put(join(w.dir, "ma-nguon-" + m.name), { "package.json": "{}", "gia.test.mjs": 'import test from "node:test";\ntest("giá trên ' + m.name + '", () => {});\n' });
    git(folder);
    await m.hub.dispatch({ op: "bind", project: shop, folder });
    m.live();
  }
  for (const x of [t, l]) {
    await x.p.keyboard.press("Escape");
    await choose(x.p, "Dự án", shop);
  }
  return { w, pc, t, laptop, l };
}
const work = (x) => x.p.getByRole("switch", { name: "Nhận việc từ các máy khác của bạn" });
const places = async (t) => {
  await t.settings("Giao diện");
  await t.settings("Dự án & tệp");
  await t.p.getByRole("combobox", { name: /^Nơi AI làm việc/ }).or(t.p.getByRole("button", { name: /^Nơi AI làm việc/ })).first().click();
  const list = (await t.p.locator(".popover").last().innerText()).split("\n");
  await t.p.keyboard.press("Escape");
  return list;
};

// ---- A question goes to a PC that allows it, and the answer comes back, both ways.
async function questions(tools) {
  const { w, pc, t, laptop, l } = await pair(tools, async (o) => ({ text: "LAPTOP trả lời. Quyền sửa: " + !!o.write }));
  const say = async (x, what) => {
    await x.p.keyboard.press("Escape");
    await x.label("Tin nhắn").fill(what);
    await x.label("Tin nhắn").press("Enter");
  };
  // Without a yes on that PC it is not offered, and the Hub refuses it too.
  await until(async () => (await pc.act("state", {}, shop)).devices.some((d) => d.id === laptop.hub.log.device) || laptop.hub.connector.pulse(true).then(() => false), "the laptop in the list");
  assert(!(await places(t)).some((x) => x.startsWith("LAPTOP")), "offered without permission");
  await assert.rejects(pc.act("configure", { target: laptop.hub.log.device }, shop), /chưa cấp quyền/);
  for (const [here, there, from, to] of [[t, l, pc, laptop], [l, t, laptop, pc]]) {
    await there.settings("Đồng bộ");
    assert.equal(await work(there).isChecked(), false);
    await work(there).click();
    await until(() => to.hub.connector.describe(shop).allow, "the permission");
    await until(async () => (await from.act("state", {}, shop)).devices.some((d) => d.id === to.hub.log.device && d.projects.length), "the permission on the other PC");
    await until(async () => (await places(here)).some((x) => x.startsWith(to.name)), "the choice", 25000);
    await choose(here.dialog(), "Nơi AI làm việc", to.name);
    await until(() => from.hub.connector.target(shop) === to.hub.log.device, "the place");
    await here.p.keyboard.press("Escape");
    await here.text(to.name + " chỉ trả lời câu hỏi, không sửa tệp.").waitFor();
    if (from === pc) await here.look("place", [390]);
    await here.button("Cuộc trò chuyện mới").first().click();
    const question = "Cửa hàng mở lúc mấy giờ? Hỏi từ " + from.name, busy = from.did.length;
    await say(here, question);
    await here.text(new RegExp("^" + to.name + " trả lời\\.")).first().waitFor({ timeout: 25000 });
    assert.equal(from.did.length, busy, "the PC that asked worked as well");
    assert(to.did.length && !to.did.some((x) => x.includes("writes")), "a question could change files");
    // The conversation is on both PCs, and nothing of it is readable in between.
    assert(to.hub.log.all.some((e) => e.type === "user" && e.text === question));
    assert(!stored(w).includes(question), "the question lies on the VPS in plain words");
    // Back to this PC, so the other direction starts from a clean choice.
    await until(() => !from.hub.connector.sending.size && !to.hub.runs.size, "the end of the run");
    await places(here);
    await choose(here.dialog(), "Nơi AI làm việc", "Máy này");
    await until(() => from.hub.connector.target(shop) === "local", "the place, back");
  }
  // Taken back while the other PC still points there: nothing runs any more.
  await pc.act("configure", { target: laptop.hub.log.device }, shop);
  await l.settings("Đồng bộ");
  await work(l).click();
  await until(() => !laptop.hub.connector.describe(shop).allow, "the end of the permission");
  await laptop.hub.connector.pulse(true);
  const before = [laptop.did.length, pc.did.length];
  await until(async () => (await pc.act("state", {}, shop)).devices.every((d) => d.id !== laptop.hub.log.device || !d.projects.length), "the news of it");
  await say(t, "Còn chạy được không?");
  // The message stays, with a way to send it again.
  await t.text(/^Chưa gửi được\. Máy đó đang tắt hoặc chưa cho phép nhận việc/).waitFor({ timeout: 40000 });
  await t.text("Còn chạy được không?").waitFor();
  await t.button("Gửi lại").waitFor();
  await t.look("refused", [320, 390]);
  assert.deepEqual([laptop.did.length, pc.did.length], before);
  await places(t);
  await t.text("LAPTOP đang mở nhưng không nhận việc của dự án này. Hãy bật nhận việc trên máy đó, hoặc chọn nơi khác.").waitFor();
  await t.look("place-closed", [390]);
}

// ---- Tests and edits run code of a PC, so the person in front of it has to agree.
async function consent(tools) {
  const { pc, laptop, l } = await pair(tools, async (o, program) => (o.id === "test" ? program(o) : { text: "LAPTOP trả lời." })), { p, button, text } = l;
  await l.settings("Đồng bộ");
  await work(l).click();
  await until(() => laptop.hub.connector.describe(shop).allow, "the permission");
  await p.keyboard.press("Escape");
  await until(async () => (await pc.act("state", {}, shop)).devices.some((d) => d.id === laptop.hub.log.device && d.projects.length), "the laptop");
  await pc.act("configure", { target: laptop.hub.log.device }, shop);
  // The room sends only questions there. A program of an older version can still ask.
  const ask = (more = {}) => pc.hub.dispatch({ op: "run", project: shop, text: "Chạy kiểm thử", flow: ["test"], modes: ["do"], tagged: false, approved: true, base: 0, ...more });
  const ran = () => laptop.hub.log.all.filter((e) => e.type === "test" && e.device === laptop.hub.log.device);
  await assert.rejects(ask({ approved: false }), /Xác nhận|xác nhận/);
  const first = await ask();
  await text("Có việc từ máy khác cần duyệt · " + shop).waitFor();
  assert.equal(ran().length, 0, "it ran before anybody agreed");
  await l.look("asked", [320, 390]);
  await button("Xem").click();
  const card = p.getByRole("region", { name: "Cần bạn duyệt" });
  await card.getByText(/Hub chạy kiểm thử bằng mã của dự án\./).waitFor();
  await l.look("consent", [320, 390]);
  await button("Không làm", card).click();
  await card.waitFor({ state: "detached" });
  await until(() => !laptop.hub.runs.size, "the end");
  assert.equal(ran().length, 0, "it ran after a no");
  // The page of the PC that asked cannot agree for the other one.
  const second = await ask(), run = await until(() => laptop.hub.runs.get(second.task)?.approval && laptop.hub.runs.get(second.task), "the question");
  await assert.rejects(pc.hub.dispatch({ op: "grant", project: shop, task: second.task, id: run.approval.id, confirmed: true }));
  assert.equal(ran().length, 0);
  await button("Xem").click();
  await button("Duyệt và làm", card).click();
  await until(() => ran().length === 1, "the test");
  assert.match(ran()[0].text + (ran()[0].output || ""), /giá trên LAPTOP/);
  await until(() => pc.hub.log.all.some((e) => e.type === "test" && e.ok), "the result on the PC that asked");
  await until(() => !laptop.hub.runs.size, "the end of the second");
  // The code changed while the question waited: the yes was for other code.
  const third = await ask(), waiting = await until(() => laptop.hub.runs.get(third.task)?.approval && laptop.hub.runs.get(third.task), "the third question");
  put(laptop.hub.connector.binding(shop), { "gia.test.mjs": "process.exit(0);\n" });
  await laptop.hub.dispatch({ op: "grant", project: shop, task: third.task, id: waiting.approval.id, confirmed: true });
  await until(() => !laptop.hub.runs.size, "the end of the third");
  assert.equal(ran().length, 1, "changed code ran");
  // Taking the permission back ends what still waits.
  git(laptop.hub.connector.binding(shop));
  const fourth = await ask();
  await until(() => laptop.hub.runs.get(fourth.task)?.approval, "the fourth question");
  await l.settings("Đồng bộ");
  await work(l).click();
  await until(() => !laptop.hub.runs.size, "the end of the fourth");
  assert.equal(ran().length, 1);
  assert.equal(new Set([first, second, third, fourth].map((x) => x.task)).size, 4);
}

await parts("peers-ui", { work: questions, invite, guest, consent });
