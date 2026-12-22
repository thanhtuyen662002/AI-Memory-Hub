// Who may open the personal Hub on this PC: the key in the link, the account, the
// people and machines beside it, the copies of its data, and what strangers get.
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { request } from "node:http";
import { join } from "node:path";
import { parts } from "./pc-fixture.mjs";

const nav = (t) => t.p.getByRole("navigation", { name: "Các mục cài đặt" });
const box = (t) => t.label("Tin nhắn");

const email = "chu@example.test", password = "Mau-chinh-2026", other = "Khoi-phuc-2026";

// The page opens with the key of this Hub only, and old links still lead somewhere.
async function door({ world, visit }) {
  const w = await world();
  // The makers of the programs are not asked for their newest version.
  const versions = () => ((w.engine.latest = { codex: "0.99.1" }), pc.act("status"));
  const pc = await w.main("PC-01", { given: { "hybrid/versions": versions } }), strange = await visit(pc.origin + "/");
  await strange.p.getByRole("heading", { name: "Mở Hub từ máy này" }).waitFor();
  assert.equal(await strange.p.locator(".room").count(), 0);
  await strange.look("door", [390, 320]);
  // The key of a Hub that was reset.
  await strange.p.goto("about:blank");
  await strange.p.goto(pc.origin + "/#unlock/" + "a".repeat(64));
  // To ask again would never help, so the page says where the Hub is opened.
  await strange.p.getByRole("heading", { name: "Mở Hub từ máy này" }).waitFor();
  assert.equal(await strange.button("Thử lại").count(), 0);
  assert.equal(await strange.p.locator(".room").count(), 0);

  const t = await visit(pc.url), { p } = t;
  await box(t).waitFor();
  assert(!p.url().includes(pc.hub.token), "the key does not stay in the address");
  await p.reload();
  await box(t).waitFor();
  assert.equal(await t.button("Đăng xuất").count(), 0, "nothing to leave without an account");

  for (const [old, now, on] of [
    ["server", "settings/server", "Máy chủ"],
    ["hybrid/infra", "settings/server", "Máy chủ"],
    ["hybrid/files", "settings/sync", "Đồng bộ"],
    ["hybrid/accounts/new", "settings/accounts", "Tài khoản AI"],
    ["hybrid", "settings", "Tài khoản AI"],
    ["sources", "settings/sources", "Hội thoại trên máy này"],
    ["overview", "work"],
    ["simulate/codex", "work"],
    ["tree", "work"],
  ]) {
    await p.evaluate((h) => (location.hash = h), old);
    await p.waitForFunction((h) => location.hash.startsWith("#" + h), now);
    if (on) await nav(t).locator("[aria-current]", { hasText: on }).waitFor();
    else await nav(t).waitFor({ state: "detached" });
  }

  // How the VPS is doing. A failure says so, and hides nothing that was known.
  await p.route("**/api/status", (r) => r.fulfill({ status: 503 }));
  await p.evaluate(() => (location.hash = "settings/server"));
  await p.getByText("Máy chủ chưa trả lời.").waitFor();
  assert.equal(await p.getByRole("meter").or(p.getByRole("progressbar")).count(), 0);
  await p.unroute("**/api/status");
  const again = () => p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await again();
  await p.getByText("Đang chạy bình thường").waitFor();
  await p.getByText("Chạy liên tục 20 ngày").waitFor();
  await p.getByText(/^còn .+ trên .+/).first().waitFor();
  await p.route("**/api/status", (r) => r.fulfill({ status: 503 }));
  const lost = p.waitForResponse("**/api/status");
  await again();
  await lost;
  await p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await p.getByText("Đang chạy bình thường").waitFor();
  await p.unroute("**/api/status");
  await p.route("**/api/status", async (r) => {
    const v = await (await r.fetch()).json();
    await r.fulfill({ json: { ...v, server: { ...v.server, free: 1e9 } } });
  });
  await again();
  await p.getByText("Sắp hết chỗ trên ổ đĩa").waitFor();
  await t.shot("server-full");
  await p.unroute("**/api/status");
  await p.getByText("Chưa cài, có bản mới 0.99.1").waitFor();
  await p.keyboard.press("Escape");
  await nav(t).waitFor({ state: "detached" });

  // Strangers: another website, another name for this machine, no key, other files.
  const ask = async (path, { method = "GET", body, ...headers } = {}) =>
    new Promise((done, fail) => {
      const r = request(pc.origin + path, { method, headers }, async (res) => {
        let text = "";
        for await (const b of res) text += b;
        done({ status: res.statusCode, text, headers: res.headers });
      });
      r.on("error", fail);
      r.end(body);
    });
  const key = { "X-Hub-Session": pc.hub.token, Origin: pc.origin }, view = { method: "POST", body: '{"op":"view"}' };
  for (const [path, options, want] of [
    ["/hub/action", { ...view, ...key }, 200],
    ["/hub/action", view, 403],
    ["/hub/action", { ...view, Origin: pc.origin }, 403],
    ["/hub/action", { ...view, ...key, Origin: "https://example.org" }, 403],
    ["/hub/action", { ...view, ...key, Host: "example.org" }, 403],
    ["/hub/action", { ...view, ...key, "Sec-Fetch-Site": "cross-site" }, 403],
    // The key of the other programs opens only what they need.
    ["/hub/action", { ...view, Authorization: "Bearer " + pc.hub.clientToken }, 400],
    ["/hub/stream", {}, 403],
    ["/hub/account", { method: "POST", body: '{"op":"state"}', Origin: pc.origin }, 403],
    ["/api/status", { method: "POST", Origin: "https://example.org" }, 403],
    ["/api/status", { method: "POST", Origin: pc.origin }, 403],
    ["/profile.json", {}, 404],
    ["/assets/../../package.json", {}, 404],
    ["/", { method: "POST" }, 405],
  ])
    assert.equal((await ask(path, options)).status, want, path + " " + JSON.stringify(options));
  // A page may show how the VPS is doing. It may not tell who lives here.
  const scan = await ask("/api/status", { method: "POST", Origin: pc.origin, "X-Hub-Scan": "1" });
  assert.equal(scan.status, 200);
  assert.deepEqual(Object.keys(JSON.parse(scan.text)), ["server", "snapshot"]);
  assert(!/token|password|private key|Users\\/i.test(scan.text) && !scan.text.includes(pc.hub.token));
  const rules = (await ask("/")).headers["content-security-policy"];
  assert.match(rules, /default-src 'self'/);
  assert(!/script-src|unsafe-eval/.test(rules), "only scripts of the Hub itself run");
}

async function owner({ world, visit }) {
  const w = await world(), sent = [], { admin } = w;
  w.admin = (path, body) => (body && sent.push(body), admin(path, body));
  const pc = await w.main(), t = await visit(pc.url), { p, button, label: field } = t, list = nav(t);
  const row = (title) => p.locator("li").filter({ has: p.getByText(title, { exact: true }) });
  const fill = async (values) => {
    for (const [label, value] of Object.entries(values)) await field(label).fill(value);
  };
  await box(t).fill("Nội dung đang viết dở");
  await t.settings("Sao lưu và khởi động");
  // Without an account there is nothing that could protect the key on the VPS.
  await row("Khôi phục qua VPS").getByRole("button", { name: "Tạo tài khoản" }).click();
  await p.waitForFunction(() => location.hash === "#settings/people");
  const make = button("Tạo tài khoản");
  await make.waitFor();
  assert(await make.isDisabled());
  await fill({ Email: email, "Mật khẩu": "ngan", "Nhập lại mật khẩu": "ngan" });
  await make.click();
  await p.getByText("Mật khẩu cần từ 10 ký tự.").waitFor();
  await fill({ "Mật khẩu": password });
  await make.click();
  await p.getByText("Hai mật khẩu chưa khớp.").waitFor();
  await t.look("register");
  await fill({ "Nhập lại mật khẩu": password });
  await make.click();
  await t.toast("Đã tạo tài khoản quản trị.");
  await p.getByText("Chưa mời ai").waitFor();
  assert(JSON.parse(readFileSync(join(pc.folder, "owner.json"), "utf8")).email === email);
  // Somebody else at this PC, with the same link, has to sign in now.
  const guest = await visit(pc.url);
  await guest.p.getByRole("heading", { name: "Đăng nhập" }).waitFor();
  assert.equal(await guest.p.locator(".room").count(), 0);
  const inside = (where) =>
    where.p.evaluate((token) => fetch("/hub/action", { method: "POST", headers: { "X-Hub-Session": token }, body: '{"op":"view"}' }).then((r) => r.status), pc.hub.token);
  assert.deepEqual([await inside(guest), await inside(t)], [403, 200]);

  // People and machines of others.
  const token = randomBytes(32).toString("hex"), away = randomUUID(), late = randomUUID();
  const { db } = w.accounts, add = db.prepare("INSERT INTO people(id,email,ticket,expires,proof) VALUES(?,?,?,?,?)");
  add.run(away, "may-0123456789ab@device.local", null, null, "x");
  add.run(late, "nam@example.test", "x", 5, null);
  db.prepare("INSERT INTO devices VALUES(?,?,?)").run(createHash("sha256").update(token).digest("hex"), away, Date.now() + 1e7);
  assert.equal(w.accounts.device(token), away);
  await list.getByRole("button", { name: "Giao diện" }).click();
  await list.getByRole("button", { name: "Tài khoản và thành viên" }).click();
  await row("nam@example.test").getByText("Lời mời đã hết hạn").waitFor();
  const machine = row("Máy 0123456789ab");
  await machine.getByRole("button", { name: "Khóa" }).click();
  await t.dialog().getByText("Máy đó bị đăng xuất và ngừng đồng bộ.").waitFor();
  await p.keyboard.press("Escape");
  await machine.getByText("Đang dùng").waitFor();
  assert.equal(w.accounts.device(token), away, "nothing happens without a yes");
  await machine.getByRole("button", { name: "Khóa" }).click();
  await t.dialog().getByRole("button", { name: "Khóa" }).click();
  await machine.getByText("Đã khóa").waitFor();
  assert.equal(w.accounts.device(token), undefined, "a locked machine is signed out");
  await t.look("people");
  await machine.getByRole("button", { name: "Mở khóa" }).click();
  await machine.getByText("Đang dùng").waitFor();
  assert.equal(w.accounts.device(token), undefined, "and has to sign in again afterwards");

  // The key of the data on the VPS, sealed with a password of its own.
  await list.getByRole("button", { name: "Sao lưu và khởi động" }).click();
  const recovery = row("Khôi phục qua VPS");
  await recovery.getByText("Chưa bật").waitFor();
  await recovery.getByRole("button", { name: "Thiết lập" }).click();
  const card = t.dialog("Khôi phục qua VPS"), last = (name) => button(name, card);
  const recover = (admin, next, repeat = next) =>
    fill({ "Mật khẩu quản trị": admin, "Mật khẩu khôi phục mới": next, "Nhập lại mật khẩu khôi phục": repeat });
  for (const [values, says] of [
    [[password, "ngan"], "Mật khẩu khôi phục cần từ 10 ký tự."],
    [[password, password], "Mật khẩu khôi phục phải khác mật khẩu quản trị."],
    [[password, other, other + "x"], "Hai mật khẩu khôi phục chưa khớp."],
    [["Sai-mat-khau", other], "Email hoặc mật khẩu chưa đúng."],
  ]) {
    await recover(...values);
    await last("Bật khôi phục").click();
    await card.getByText(says).waitFor();
    assert.equal(w.sealed, null, says);
  }
  // The VPS needs something to compare the key with.
  pc.hub.log.add(randomUUID(), { project: "Cá nhân", type: "user", source: "Bạn", text: "Mẫu" });
  await pc.hub.sync();
  await recover(password, other);
  await last("Bật khôi phục").click();
  await t.toast("Đã bật khôi phục qua VPS.");
  const secrets = [password, other, pc.hub.log.key.toString("hex")], first = w.sealed;
  assert(first && !secrets.some((s) => first.includes(s)), "only a sealed key leaves this PC");
  await last("Đổi mật khẩu khôi phục").click();
  await recover(password, other + "-moi");
  await last("Đổi mật khẩu").click();
  await t.toast("Đã đổi mật khẩu khôi phục.");
  assert.notEqual(w.sealed, first);
  await last("Tắt khôi phục").click();
  await card.getByText("Bản khóa trên VPS bị xóa").waitFor();
  await fill({ "Mật khẩu quản trị": password });
  await last("Tắt khôi phục").click();
  await t.toast("Đã tắt khôi phục qua VPS.");
  assert.equal(w.sealed, null);
  await t.look("recovery");
  await p.keyboard.press("Escape");
  await recovery.getByText("Chưa bật").waitFor();

  // A copy on this PC, and the start with Windows.
  const copies = () => (existsSync(join(pc.folder, "backups")) ? readdirSync(join(pc.folder, "backups")).length : 0);
  await button("Sao lưu ngay").click();
  await t.toast("Đã sao lưu trên máy này.");
  assert.equal(copies() > 0, true);
  await row("Bản sao trên máy này").getByText(/lần gần nhất/).waitFor();
  const start = p.getByRole("switch", { name: /Tự mở Hub khi đăng nhập Windows/ });
  const script = join(process.env.APPDATA, "Microsoft/Windows/Start Menu/Programs/Startup/AI Memory Hub.vbs");
  assert.deepEqual([await start.isChecked(), existsSync(script)], [false, false]);
  for (const on of [true, false]) {
    await start.click();
    await p.waitForFunction((on) => document.querySelector('.settings [role="switch"]').getAttribute("aria-checked") === String(on), on);
    assert.equal(existsSync(script), on);
  }

  // Out, and in again. What was half written does not wait for the next person.
  await p.keyboard.press("Escape");
  assert.equal(await box(t).inputValue(), "Nội dung đang viết dở");
  await button("Đăng xuất").click();
  await t.dialog().getByText("Mọi thứ đã lưu vẫn còn.").waitFor();
  await t.shot("sign-out");
  await t.dialog().getByRole("button", { name: "Hủy" }).click();
  await box(t).waitFor();
  await button("Đăng xuất").click();
  await t.dialog().getByRole("button", { name: "Đăng xuất" }).click();
  await p.getByRole("heading", { name: "Đăng nhập" }).waitFor();
  assert(!(await p.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))).includes("dở"));
  assert.equal(await inside(t), 403);
  await p.reload();
  await p.getByRole("heading", { name: "Đăng nhập" }).waitFor();
  await t.look("sign-in", [768, 390, 320]);
  assert.equal(await field("Email").inputValue(), email);
  await fill({ "Mật khẩu": "Sai-mat-khau" });
  await button("Đăng nhập").click();
  await p.getByText("Email hoặc mật khẩu chưa đúng.").waitFor();
  assert.equal(await field("Mật khẩu").inputValue(), "Sai-mat-khau", "a wrong password can be corrected");
  await fill({ "Mật khẩu": password });
  await p.keyboard.press("Enter");
  await box(t).waitFor();
  assert.equal(await box(t).inputValue(), "");
  assert.equal(await inside(t), 200);
  const said = sent.join("\n");
  assert(sent.length > 5 && !secrets.some((s) => said.includes(s)), "no password and no key left this PC");
}

await parts("browser", { door, owner });
