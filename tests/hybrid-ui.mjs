// The VPS as a personal Hub shows it: the way in and back, the folder of a
// project and what of it is sent, the AI accounts, and where the AIs work.
// `node tests/hybrid-ui.mjs files` runs one part, also `pages`, `undo`, `accounts`, `work`.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { parts, put, until } from "./pc-fixture.mjs";
import { choose } from "./ui.mjs";

const shop = "Website bán hàng";
const open = (t, hash) => t.p.evaluate((h) => (location.hash = h), hash);
const section = (t, name) => t.p.locator('[aria-current="page"]').filter({ hasText: name }).waitFor();
const dialogs = (t) => t.p.getByRole("dialog");
const saved = (w) => w.engine.scope("owner").load("profiles", []);
const account = (name, agent = "codex", more = {}) => ({
  id: randomUUID(), name, agent, method: "device", state: "ready", created: 1, checked: Date.now(),
  limits: [{ name: "5 giờ", remaining: 72, reset: Date.now() + 9e6 }], ...more,
});

// Without an account a Hub asks the VPS whether there is one before it opens, so
// it cannot be opened again without a network. With one it can.
const signUp = (t) => t.p.evaluate(() => fetch("/hub/account", {
  method: "POST", headers: { "Content-Type": "application/json", "X-Hub-Session": localStorage.getItem("hub-session") },
  body: JSON.stringify({ op: "register", email: "chu@example.test", password: "mat-khau-chu-1" }),
}).then((r) => r.status)).then((status) => assert.equal(status, 200));

// ---- Nothing opens without the key of this PC. Old links still land somewhere.
async function pages({ world, visit }) {
  const w = await world(), pc = await w.main(), { hub } = pc;
  await pc.project("Kế toán");
  const guest = await visit(pc.origin + "/#hybrid");
  await guest.p.getByRole("heading", { level: 1 }).waitFor();
  assert.equal(await guest.p.getByRole("textbox", { name: "Tin nhắn" }).count(), 0, "the room opened without the key");
  assert.equal(await guest.p.getByRole("navigation", { name: "Các mục cài đặt" }).count(), 0);
  assert(!(await guest.p.content()).includes("Kế toán"), "a project was named without the key");
  await guest.look("locked", [320, 390]);
  // The door itself: no key, a wrong one, and a page of somebody else.
  const body = JSON.stringify({ op: "view", project: "Cá nhân" }), own = { "Content-Type": "application/json", Origin: pc.origin }, right = { ...own, "X-Hub-Session": hub.token };
  const knock = (headers) => fetch(pc.origin + "/hub/action", { method: "POST", headers, body }).then(async (r) => [r.status, (await r.text()).includes("Kế toán")]);
  assert.deepEqual(await knock(right), [200, true]);
  for (const headers of [own, { ...own, "X-Hub-Session": "0".repeat(64) }, { ...right, Origin: "https://example.test" }]) assert.deepEqual(await knock(headers), [403, false]);

  const t = await visit(pc.url), { p, button, label } = t, box = label("Tin nhắn");
  await box.fill("Bản nháp giữ nguyên");
  for (const [old, now, title] of [
    ["#hybrid/files", "#settings/sync", "Đồng bộ"], ["#hybrid/accounts", "#settings/accounts", "Tài khoản AI"],
    ["#server", "#settings/server", "Máy chủ"], ["#sources", "#settings/sources", "Hội thoại trên máy này"], ["#hybrid", "#settings", "Tài khoản AI"],
  ]) {
    await open(t, old);
    await section(t, title);
    assert.equal(await p.evaluate(() => location.hash), now);
    await p.keyboard.press("Escape");
    await dialogs(t).waitFor({ state: "detached" });
    assert.equal(await box.inputValue(), "Bản nháp giữ nguyên");
  }
  // Back closes the settings, forward opens them, on a wide and on a narrow window.
  for (const width of [1440, 360]) {
    await t.size(width, 800);
    await p.reload();
    await box.waitFor();
    await open(t, "#settings/sync");
    await label("Thư mục trên máy này").waitFor();
    await p.goBack();
    await dialogs(t).waitFor({ state: "detached" });
    await p.goForward();
    await label("Thư mục trên máy này").waitFor();
    await p.goBack();
    await dialogs(t).waitFor({ state: "detached" });
    assert.equal(await box.inputValue(), "Bản nháp giữ nguyên");
  }
  await t.size(1440, 900);
  const gear = p.getByRole("button", { name: /^Cài đặt/ }).first();
  await gear.press("Enter");
  await t.dialog().waitFor();
  await p.keyboard.press("Escape");
  await dialogs(t).waitFor({ state: "detached" });
  await until(() => gear.evaluate((b) => document.activeElement === b), "the focus back on the button");
  assert.equal(await p.evaluate(() => window.opened.length), 0);

  // A project is made here and only ever hidden.
  await t.settings("Dự án & tệp");
  await button("Dự án mới", t.dialog()).click();
  await button("Tạo dự án").click();
  await t.text("Nhập tên dự án.").waitFor();
  await label("Tên dự án").fill(shop);
  await button("Tạo dự án").click();
  await button("Tùy chọn cho " + shop).click();
  await p.getByRole("menuitem", { name: /^Ẩn dự án này/ }).click();
  await t.toast("Đã ẩn " + shop + ".");
  await button("Xem · Dự án đã ẩn · 1").click();
  await t.look("projects", [320, 390, 768]);
  await button("Hiện lại", t.line(shop)).click();
  await button("Xem · Dự án đã ẩn · 1").waitFor({ state: "detached" });
  await choose(t.dialog(), "Dự án đang mở", shop);
  await button("Tùy chọn cho " + shop).waitFor();
}

// ---- The message about a hidden project can be taken back at once, by mouse and keyboard.
async function undo({ world, visit }) {
  const w = await world(), pc = await w.main();
  await pc.project(shop);
  const t = await visit(pc.url), { p, button } = t, back = button("Hoàn tác");
  await choose(p, "Dự án", shop);
  await t.settings("Dự án & tệp");
  for (const press of [() => back.click({ timeout: 4000 }), async () => (await back.focus(), await back.press("Enter", { timeout: 4000 }))]) {
    await button("Tùy chọn cho " + shop).click();
    await p.getByRole("menuitem", { name: /^Ẩn dự án này/ }).click();
    await button("Xem · Dự án đã ẩn · 1").waitFor();
    await press();
    await button("Xem · Dự án đã ẩn · 1").waitFor({ state: "detached", timeout: 4000 });
  }
}

// ---- Only the files the owner chose leave the PC, and nothing is lost on the way.
async function files({ world, visit }) {
  const w = await world(), pc = await w.main(), { hub } = pc, folder = join(w.dir, "ma-nguon");
  const secret = "matkhau-" + "k9".repeat(9);
  put(folder, { "gia.mjs": "export const gia = 1;\n", "mau/phieu.txt": "Phiếu 1\n", ".env": "KEY=" + secret + "\n", "tra-tien.json": JSON.stringify({ api_key: secret }) });
  await pc.project(shop);
  const t = await visit(pc.url), { p, button, label, text } = t;
  const vps = async () => Object.fromEntries((await w.engine.handle("owner", { op: "download", project: shop })).files.map((f) => [f.path, f.text]));
  const round = () => hub.connector.mirror.tick(), work = p.getByRole("switch", { name: "Nhận việc từ các máy khác của bạn" });
  await choose(p, "Dự án", shop);
  await t.settings("Đồng bộ");
  await label("Thư mục trên máy này").fill(join(w.dir, "khong-co"));
  await button("Dùng thư mục này").click();
  await p.locator(".fieldError").first().waitFor();
  assert.equal(hub.connector.binding(shop), "");
  await label("Thư mục trên máy này").fill(folder);
  await button("Dùng thư mục này").click();
  await button("Chọn tệp để đồng bộ").waitFor();
  assert.equal(hub.connector.binding(shop), folder);
  // Linking a folder sends nothing and lets nobody in.
  assert.deepEqual(await vps(), {});
  assert.equal(await work.isChecked(), false);
  assert.equal(hub.connector.describe(shop).allow, false);
  await t.look("folder", [320, 390, 768]);

  // The permission of this PC, which can also be taken back without a network.
  await signUp(t);
  await work.click();
  await until(() => hub.connector.describe(shop).allow, "the permission");
  w.net.down = true;
  await p.reload();
  await text("Cần có mạng để so với VPS.").waitFor();
  assert.equal(await button("Chọn tệp để đồng bộ").isDisabled(), true);
  assert.equal(await work.isChecked(), true);
  await work.click();
  await until(() => !hub.connector.describe(shop).allow, "the end of the permission");
  await until(async () => !(await work.isChecked()), "the switch");
  await t.look("offline", [390]);
  w.net.down = false;
  await p.reload();

  // The list names what stays here, and why. Closing it sends nothing.
  await button("Chọn tệp để đồng bộ").click();
  const list = t.dialog("Chọn tệp để đồng bộ");
  await list.getByRole("button", { name: /không gửi được/ }).click();
  for (const name of [".env", "tra-tien.json"]) {
    assert.equal(await list.getByRole("checkbox", { name: new RegExp("^" + name.replace(".", "\\.")) }).count(), 0, name + " could be chosen");
    await list.getByText(name).first().waitFor();
  }
  await t.look("left-out", [320, 390]);
  await button("Đóng").last().click();
  await t.look("choose", [320, 390]);
  await button("Hủy", list).click();
  await round();
  assert.deepEqual(await vps(), {});
  // One of two, and new ones stay here until they are added.
  await button("Chọn tệp để đồng bộ").click();
  await list.getByRole("checkbox", { name: /^mau\/phieu\.txt/ }).click();
  await list.getByRole("switch", { name: "Gồm cả tệp mới tạo sau này" }).click();
  await button("Đồng bộ 1 tệp").click();
  await t.toast("Đang đồng bộ 1 tệp.");
  put(folder, { "moi.md": "Tệp mới\n" });
  await round();
  await text(/^Đã khớp 1 tệp/).waitFor();
  assert.deepEqual(await vps(), { "gia.mjs": "export const gia = 1;\n" });
  await button("Đổi danh sách tệp").click();
  await p.getByRole("switch", { name: "Gồm cả tệp mới tạo sau này" }).click();
  for (const name of [/^mau\/phieu\.txt/, /^moi\.md/]) await list.getByRole("checkbox", { name }).click();
  await button("Đồng bộ 3 tệp").click();
  await text("Tệp mới không tự đồng bộ").waitFor({ state: "detached" });
  // A file saved a moment ago is taken a moment later.
  await until(async () => (await round(), Object.keys(await vps()).length === 3), "three files");
  await text(/^Đã khớp 3 tệp/).waitFor();
  assert.deepEqual(Object.keys(await vps()).sort(), ["gia.mjs", "mau/phieu.txt", "moi.md"]);

  // Both sides changed: nothing is replaced until the owner has chosen.
  const change = async (files) => {
    const { revision } = await w.engine.handle("owner", { op: "info", project: shop });
    await w.engine.handle("owner", { op: "upload", project: shop, base: revision, confirm: true, files });
  };
  await change([{ path: "gia.mjs", text: "export const gia = 2;\n" }]);
  put(folder, { "gia.mjs": "export const gia = 3;\n" });
  await until(async () => (await round(), hub.connector.mirror.describe(shop).conflicts.length), "the question");
  await t.line("1 tệp khác nhau ở hai bên").waitFor();
  assert.equal((await vps())["gia.mjs"], "export const gia = 2;\n");
  assert.equal(readFileSync(join(folder, "gia.mjs"), "utf8"), "export const gia = 3;\n");
  await button("Xem và chọn").click();
  await t.look("conflict", [390]);
  await button("Dùng bản trên VPS").click();
  await round();
  await until(() => readFileSync(join(folder, "gia.mjs"), "utf8").includes("gia = 2"), "the chosen text");
  await t.dialog("Chọn bản cần giữ").waitFor({ state: "detached" });
  // What was replaced can be had back.
  await button("Tùy chọn đồng bộ").click();
  await p.getByRole("menuitem", { name: /^Bản đã lưu/ }).click();
  await p.getByRole("button", { name: /^Khôi phục gia\.mjs/ }).first().click();
  await button("Khôi phục", t.dialog()).last().click();
  await until(() => readFileSync(join(folder, "gia.mjs"), "utf8").includes("gia = 3"), "the text from before");
  await until(async () => (await round(), (await vps())["gia.mjs"].includes("gia = 3")), "the same text there");
  await p.keyboard.press("Escape");
  // A file that is deleted here stays there until the owner says so.
  unlinkSync(join(folder, "moi.md"));
  await until(async () => (await round(), hub.connector.mirror.describe(shop).conflicts.length), "the question about the deletion");
  assert("moi.md" in (await vps()));
  await button("Xem và chọn").click();
  await text("Tệp đã bị xóa trên máy này nhưng vẫn còn trên VPS.").waitFor();
  await button("Xóa cả bản trên VPS").click();
  await until(async () => (await round(), !("moi.md" in (await vps()))), "the deletion");
  await t.dialog("Chọn bản cần giữ").waitFor({ state: "detached" });
  assert.equal((await vps())["gia.mjs"], "export const gia = 3;\n");
  // Off means off, and every file stays where it is.
  await button("Tùy chọn đồng bộ").click();
  await p.getByRole("menuitem", { name: "Tắt đồng bộ dự án này" }).click();
  await t.toast("Đã tắt đồng bộ. Tệp ở mọi nơi giữ nguyên.");
  put(folder, { "gia.mjs": "export const gia = 4;\n" });
  await round();
  assert.equal((await vps())["gia.mjs"], "export const gia = 3;\n");
  assert(existsSync(join(folder, "mau/phieu.txt")));
  assert(!JSON.stringify(await vps()).includes(secret), "a secret was sent");
}

// ---- Accounts are kept on the VPS. The PC sees their names and never a secret.
async function accounts({ world, visit }) {
  const w = await world(), pc = await w.main(), { started } = w, t = await visit(pc.url), { p, button, label, text } = t;
  const replies = [], key = "sk-invented-" + "0".repeat(20), names = () => saved(w).map((x) => x.name);
  p.on("response", async (r) => r.url().includes("/hub/action") && replies.push(await r.text().catch(() => "")));
  const pick = (name) => t.dialog().getByRole("button", { name }).click();
  const card = (name) => p.getByRole("list", { name: "Tài khoản AI" }).getByRole("listitem").filter({ hasText: name });
  await t.settings("Tài khoản AI");
  await text(/Chưa có tài khoản nào/).waitFor();
  await t.look("accounts-none", [320, 390]);
  // A code for ChatGPT. Closed before it was used, nothing stays behind.
  await pick(/^Codex/);
  await text("KX4P-9TQZ1").waitFor();
  await p.keyboard.press("Escape");
  await until(() => !names().length && started[0].over, "the end of the unfinished sign-in");
  await pick(/^Codex/);
  await button("Sao chép mã và mở trang").click();
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), "KX4P-9TQZ2");
  assert.deepEqual(await p.evaluate(() => window.opened), ["https://auth.openai.com/codex/device"]);
  started[1].end(0);
  await text("Đã kết nối Codex").waitFor();
  await label("Tên gọi").fill("Nắng");
  await button("Xong").click();
  await card("Nắng").waitFor();
  // Google gives a code that is typed here. It goes to this sign-in alone.
  await button("Kết nối tài khoản").click();
  await pick(/^Antigravity/);
  await button("Mở trang Google").click();
  await label("Mã từ Google").fill("4/invented");
  await button("Hoàn tất đăng nhập").click();
  await until(() => started[2].read, "the code");
  assert.deepEqual(started.map((c) => c.read), ["", "", "4/invented\n"]);
  started[2].end(0);
  await text(/^Đã kết nối Antigravity/).waitFor();
  await label("Tên gọi").fill("Mây");
  await button("Xong").click();
  // A key goes to the VPS once and does not come back.
  await button("Kết nối tài khoản").click();
  await pick(/^Codex/);
  await pick(/^Khóa API/);
  assert.equal(await label("Khóa API").getAttribute("type"), "password");
  await label("Khóa API").fill(key);
  await button("Kết nối").click();
  // The program there reads the key as well, and nobody else gets it.
  await until(() => started[4]?.read, "the key");
  assert.equal(started[4].read.trim(), key);
  assert(!started.some((c) => c.params.join(" ").includes(key)), "the key stood in a command line");
  started[4].end(0);
  await text(/^Đã kết nối/).waitFor();
  await label("Tên gọi").fill("Quế");
  await button("Xong").click();
  await card("Quế").getByText(/tính phí theo lượt/).first().waitFor();
  assert.deepEqual(names(), ["Nắng", "Mây", "Quế"]);
  await p.reload();
  await card("Quế").waitFor();
  const seen = [...replies, await p.content(), await p.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))].join("\n");
  assert(!seen.includes(key), "the key came back");
  await t.look("accounts", [320, 390, 768, 1024]);

  // Name, who leads, who steps in, off in one project, and out.
  const menu = async (name, item) => {
    await button("Tùy chọn cho " + name).click();
    await p.getByRole("menuitem", { name: new RegExp("^" + item) }).click();
  };
  await menu("Mây", "Đổi tên");
  await label("Tên gọi").fill("Mây trắng");
  await button("Lưu tên").click();
  await card("Mây trắng").waitFor();
  await card("Nắng").getByText("Tài khoản chính").waitFor();
  await choose(t.dialog(), "Tài khoản dự phòng", "Quế");
  const [sun, cloud, spare] = saved(w), scope = w.engine.scope("owner"), routes = () => Object.values(scope.load("routes", {})).flatMap(Object.values);
  // A key of OpenAI cannot stand in for ChatGPT, so it stands behind the other one.
  await until(() => routes().some((r) => r.primary === cloud.id && r.backup === spare.id), "the spare account");
  await menu("Mây trắng", "Đặt làm tài khoản chính");
  await card("Mây trắng").getByText("Tài khoản chính").waitFor();
  assert(routes().some((r) => r.primary === cloud.id));
  await card("Nắng").getByRole("switch", { name: /^Dùng trong dự án này/ }).click();
  await until(() => JSON.stringify(scope.load("accountSettings", {})).includes(sun.id), "the switch");
  assert.equal(Object.values(scope.load("accountSettings", {}))[0][sun.id].enabled, false);
  await menu("Quế", "Gỡ khỏi VPS");
  await button("Hủy", t.dialog()).last().click();
  assert.equal(names().length, 3);
  await menu("Quế", "Gỡ khỏi VPS");
  await button("Gỡ tài khoản").click();
  await t.toast("Đã gỡ Quế.");
  assert.deepEqual(names(), ["Nắng", "Mây trắng"]);
  assert(!JSON.stringify(scope.load("routes", {})).includes(spare.id));
  // Without a network nothing is claimed about them.
  await signUp(t);
  w.net.down = true;
  await p.reload();
  await text(/^Chưa kết nối được VPS/).first().waitFor();
  assert.equal(await card("Nắng").count(), 0);
  await t.look("accounts-offline", [390]);
}

// ---- Where the AIs work: here with the programs of this PC, or on the VPS.
async function work({ world, visit }) {
  const w = await world({ answer: async (o) => ({ text: "VPS đọc: " + readFileSync(join(o.work, "src/gia.mjs"), "utf8").trim() }) });
  const pc = await w.main("PC-01", { programs: ["codex"], play: async () => ({ text: "Máy này trả lời." }) }), { hub } = pc;
  w.engine.scope("owner").save("profiles", [account("Nắng")]);
  await pc.project(shop);
  await w.engine.handle("owner", { op: "upload", project: shop, base: (await w.engine.handle("owner", { op: "info", project: shop })).revision, confirm: true,
    files: [{ path: "src/gia.mjs", text: "export const gia = 7;\n" }, { path: "README.md", text: "# Cửa hàng\n" }], withheld: [{ path: "anh/logo.png", why: "Không phải tệp mã hoặc văn bản" }] });
  const t = await visit(pc.url), { p, button, label, text } = t, box = label("Tin nhắn");
  const say = async (what) => {
    await box.fill(what);
    await box.press("Enter");
  };
  await choose(p, "Dự án", shop);
  await say("Giá hiện nay là bao nhiêu?");
  await text("Máy này trả lời.").first().waitFor();
  assert.deepEqual(pc.did, ["codex"]);
  // The files there are shown here, but only the folder of a PC changes them.
  await t.settings("Dự án & tệp");
  await p.getByRole("heading", { name: "Tệp trên VPS" }).waitFor();
  await text(/^2 tệp, /).waitFor();
  await text(/^AI không thấy 1 mục/).waitFor();
  for (const name of ["Tải lên", "Tải xuống tất cả"]) assert.equal(await button(name).count(), 0);
  await t.look("files", [320, 390, 768, 1024]);
  await choose(t.dialog(), "Nơi AI làm việc", "VPS");
  await until(() => hub.connector.target(shop) === "cloud", "the place");
  await p.keyboard.press("Escape");
  // Escape navigates back asynchronously. While the modal is open the editor
  // is inert, and even a successful fill() may send Enter to a settings button.
  await t.dialog().waitFor({ state: "detached" });
  const question = "Đọc tệp giá giúp mình.";
  await box.fill(question);
  assert.equal(await box.inputValue(), question);
  await box.press("Enter");
  try {
    await text(/^VPS đọc: /).first().waitFor({ timeout: 15000 });
  } catch (error) {
    // This fixture uses synthetic messages only. Distinguish a held draft,
    // a wrong destination and a reply that failed to appear on the page.
    console.error("work", {
      destination: hub.connector.target(shop), local: pc.did,
      draft: await box.inputValue(), events: hub.log.all.slice(-8).map(e=>[e.type,e.state,e.text?.slice(0,100)]),
      page: (await p.locator("body").innerText()).slice(-650),
    });
    throw error;
  }
  assert.equal(await text(/^VPS đọc: /).first().innerText(), "VPS đọc: export const gia = 7;");
  assert.deepEqual(pc.did, ["codex"], "the program of this PC was used as well");
  await t.look("answer", [390]);
  // Another project keeps its own place.
  assert.equal(hub.connector.target("Cá nhân"), "local");
  // Gone from the network: the message is not lost and no answer is invented.
  w.net.down = true;
  const before = hub.log.all.filter((e) => e.type === "ai").length;
  await say("Còn khi mất mạng thì sao?");
  await until(async () => (await box.inputValue()) === "Còn khi mất mạng thì sao?" || hub.log.all.some((e) => e.text === "Còn khi mất mạng thì sao?"), "the message, kept");
  await t.shot("work-offline");
  await t.settings("Dự án & tệp");
  await text(/^Chưa kết nối được VPS/).first().waitFor();
  assert.equal(await p.getByRole("heading", { name: "Tệp trên VPS" }).count(), 0);
  assert.equal(hub.log.all.filter((e) => e.type === "ai" && !e.error).length, before);
}

await parts("hybrid-ui", { pages, undo, files, accounts, work });
