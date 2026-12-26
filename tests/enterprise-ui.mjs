// The way into the Hub, through the screen: first activation, invitations,
// signing in with and without a second step, recovery, sessions on other
// devices, letting a PC in, and what an administrator can do with members.
// The parts run at the same time, each with its own website.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { TOTP } from "otpauth";
import { chromium } from "playwright-core";
import { digest } from "../enterprise/service.mjs";
import { mockLogin } from "./browser-fixture.mjs";
import { built, button, check, click, ended, label, login, people, portal, ready, secret, section, settings, talk, wrong } from "./portal-fixture.mjs";
import { fits } from "./ui.mjs";

const pass = "Mật-khẩu-mẫu 2026!",
  next = "Mật-khẩu-mới 2027!",
  admin = "admin@example.test",
  member = "member@example.test";
const phone = {
  viewport: { width: 390, height: 844 }, colorScheme: "dark", hasTouch: true,
  userAgent: "Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36 EdgA/143.0",
};
const stored = (p) => p.evaluate(() => localStorage.length + sessionStorage.length);
const dialog = (p, name) => p.getByRole("dialog", { name });
const line = (p, text) => p.getByRole("listitem").filter({ hasText: text });
async function activate(p, email) {
  await p.getByText(email, { exact: true }).waitFor();
  await label(p, "Mật khẩu").fill(pass);
  await label(p, "Nhập lại mật khẩu").fill(pass);
  await click(p, "Kích hoạt tài khoản");
  await ready(p);
}

/* The administrator: first activation, second step, recovery */

async function owner(browser) {
  const site = await portal(),
    who = people(browser, site, [pass]);
  // Codes come one after the other every 30 seconds. A test cannot wait for that.
  const newCode = () => site.sql("UPDATE users SET counter=-1");
  try {
    const a = await who.open({}, site.invitation.slice(site.url.length + 1));
    await a.getByRole("heading", { name: "Kích hoạt tài khoản" }).waitFor();
    // The link works for whoever has it, so it does not stay in the address.
    assert.equal(new URL(a.url()).hash, "");
    await check(a, "activation", true);
    await label(a, "Mật khẩu").fill("ngắn");
    await click(a, "Kích hoạt tài khoản");
    await wrong(a, "Mật khẩu", /cần từ 10 ký tự/);
    await label(a, "Mật khẩu").fill(pass);
    await label(a, "Nhập lại mật khẩu").fill(pass + "?");
    await click(a, "Kích hoạt tài khoản");
    await wrong(a, "Nhập lại mật khẩu", /chưa khớp/);
    assert.equal(await label(a, "Mật khẩu").getAttribute("type"), "password");
    await button(a, "Hiện mật khẩu").first().click();
    assert.equal(await label(a, "Mật khẩu").getAttribute("type"), "text");
    await button(a, "Ẩn mật khẩu").click();
    await activate(a, admin);
    assert.equal(await stored(a), 0);

    // The link works once.
    const old = await who.open({}, site.invitation.slice(site.url.length + 1));
    await old.getByText(/Liên kết đã hết hạn, đã dùng hoặc bị hủy/).waitFor();
    await click(old, "Về trang đăng nhập");
    await label(old, "Email").waitFor();

    // Nobody is invited before the second step is on. One button turns it on.
    await settings(a, "Thành viên");
    await a.getByText("Chưa mời được người khác").waitFor();
    assert.equal(await label(a, "Email").count(), 0);
    await click(a, "Bật xác minh hai bước");
    const setup = dialog(a, "Bật xác minh hai bước");
    await setup.getByRole("img", { name: /Mã QR/ }).waitFor();
    await check(a, "second-step", true);
    await click(a, "Không quét được?");
    const totp = new TOTP({ secret: await label(a, "Nhập khóa này vào ứng dụng").inputValue() }),
      code = totp.generate(),
      digits = label(a, "Mã 6 chữ số ứng dụng đang hiện");
    await digits.fill("12 3");
    assert.equal(await digits.inputValue(), "123");
    await click(a, "Bật xác minh");
    await wrong(a, "Mã 6 chữ số ứng dụng đang hiện", /đủ 6 chữ số/);
    await digits.fill(String((Number(code) + 500000) % 1000000).padStart(6, "0"));
    await click(a, "Bật xác minh");
    await wrong(a, "Mã 6 chữ số ứng dụng đang hiện", /Mã chưa đúng/);
    await digits.fill(code);
    await click(a, "Bật xác minh");
    // The recovery code is shown once, so nothing closes it by accident.
    const rescue = dialog(a, "Lưu mã khôi phục"),
      written = async () => (await rescue.locator("pre").innerText()).replace(/\s/g, "");
    await rescue.waitFor();
    const lost = await written();
    assert.match(lost, /^[a-f0-9]{32}$/);
    await check(a, "recovery-code", true);
    for (let i = 0; i < 3; i++) await a.keyboard.press("Escape");
    await rescue.getByRole("button", { name: "Đóng", exact: true }).click();
    await dialog(a, "Đóng khi chưa lưu mã?").getByRole("button", { name: "Hủy" }).click();
    await click(a, "Tôi đã lưu mã");
    await rescue.waitFor({ state: "detached" });

    // The second step: a used code, a wrong one, the right one.
    const d = await who.open({ colorScheme: "dark" });
    await login(d, pass, admin);
    const box = label(d, "Mã 6 chữ số");
    await box.waitFor();
    await check(d, "code", true);
    await box.fill(code);
    await wrong(d, "Mã 6 chữ số", /Mã xác minh chưa đúng hoặc đã sử dụng/);
    assert.equal(await box.inputValue(), "");
    await click(d, "Quay lại");
    assert.equal(await label(d, "Email").inputValue(), admin);
    await click(d, "Đăng nhập");
    newCode();
    // The last digit is enough.
    await box.fill(totp.generate());
    await ready(d);

    // After a while a sensitive step asks for the password again, right there.
    const [{ id }] = site.sql("SELECT id FROM sessions WHERE email=? ORDER BY created LIMIT 1", admin);
    site.sql("UPDATE sessions SET created=created-1000000 WHERE id=?", id);
    await section(a, "Bảo mật");
    await click(a, "Tạo mã mới");
    await dialog(a, "Tạo mã khôi phục mới?").getByRole("button", { name: "Tạo mã mới" }).click();
    const again = dialog(a, "Xác nhận mật khẩu");
    await again.waitFor();
    await check(a, "password-again", true);
    newCode();
    await label(a, "Mật khẩu").fill("Sai-mật-khẩu 1");
    await label(a, "Mã 6 chữ số").fill(totp.generate());
    await wrong(a, "Mật khẩu", /Mật khẩu chưa đúng/);
    await label(a, "Mật khẩu").fill(pass);
    await label(a, "Mã 6 chữ số").fill(code === "000000" ? "111111" : "000000");
    await wrong(a, "Mã 6 chữ số", /chưa đúng/);
    newCode();
    await label(a, "Mã 6 chữ số").fill(totp.generate());
    await rescue.waitFor();
    const fresh = await written();
    assert.notEqual(fresh, lost);
    await click(a, "Tôi đã lưu mã");
    await check(a, "security", true);

    // The phone is lost: the old recovery code is dead, the new one works once.
    const e = await who.open();
    await login(e, pass, admin);
    await click(e, "Mất điện thoại?");
    const words = label(e, "Mã khôi phục");
    await check(e, "recovery");
    await words.fill("abc");
    await click(e, "Dùng mã và đăng nhập");
    await wrong(e, "Mã khôi phục", /có 32 ký tự/);
    await words.fill(lost);
    await click(e, "Dùng mã và đăng nhập");
    await wrong(e, "Mã khôi phục", /Mã khôi phục chưa đúng hoặc đã sử dụng/);
    await words.fill(fresh.toUpperCase().match(/.{4}/g).join(" "));
    await words.press("Enter");
    await e.getByText(/Bạn vừa dùng mã khôi phục nên xác minh hai bước đã tắt/).waitFor();
    await line(e, "Xác minh hai bước").getByText("Đang tắt").waitFor();
    assert.equal(new URL(e.url()).hash, "#settings/security");
    await Promise.all([a, d].map((x) => ended(x)));
    assert.equal(site.sql("SELECT COUNT(*) n FROM sessions WHERE email=?", admin)[0].n, 1);

    assert.equal(await stored(e), 0);
    who.clean();
    console.log("PASS activation, second step, password asked again, recovery");
  } catch (e) {
    await tell(e, browser, who);
    throw e;
  } finally {
    await site.close();
  }
}

/* Members: invitations, sessions on two devices, a new password, closed access */

async function members(browser) {
  const long = "Đã nhận.\n\nhttps://example.test/" + "du-an/".repeat(45) + "\n\n~~~js\nconst x = '" + "ab".repeat(200) + "';\n~~~",
    site = await portal({ reply: async () => ({ text: long }) }),
    who = people(browser, site, [pass, next]);
  try {
    const a = await who.open({}, site.invitation.slice(site.url.length + 1));
    await activate(a, admin);
    await settings(a, "Thành viên");
    await click(a, "Bật xác minh hai bước");
    await click(a, "Không quét được?");
    const totp = new TOTP({ secret: await label(a, "Nhập khóa này vào ứng dụng").inputValue() });
    await label(a, "Mã 6 chữ số ứng dụng đang hiện").fill(totp.generate());
    await click(a, "Bật xác minh");
    await click(a, "Tôi đã lưu mã");

    // Invitations: what is refused, one more time, and taken back.
    const invite = async (email) => {
      await label(a, "Email").fill(email);
      await click(a, "Tạo liên kết mời");
    };
    await invite(admin);
    await wrong(a, "Email", /Đây là email của bạn/);
    await invite("khong-phai-email");
    await wrong(a, "Email", /Kiểm tra lại địa chỉ email/);
    await invite(member);
    const link = label(a, "Liên kết mời");
    await link.waitFor();
    const first = await link.inputValue();
    assert.match(first, /\/#invite=[a-f0-9]{64}$/);
    assert.equal(await a.evaluate(() => navigator.clipboard.readText()), first);
    await line(a, member).getByText("Chờ kích hoạt").waitFor();
    await check(a, "members", true);
    await line(a, member).getByRole("button", { name: "Mời lại" }).click();
    await a.waitForFunction((old) => ![...document.querySelectorAll("input")].some((x) => x.value === old), first);
    const second = await link.inputValue();
    assert.notEqual(second, first);
    const gone = async (url) => {
      const p = await who.open({}, url);
      await p.getByText(/Liên kết đã hết hạn, đã dùng hoặc bị hủy/).waitFor();
      await p.context().close();
    };
    await gone(first);
    await invite("nham@example.test");
    await line(a, "nham@example.test").waitFor();
    const third = await link.inputValue();
    const cancel = line(a, "nham@example.test").getByRole("button", { name: "Hủy lời mời" });
    await cancel.click();
    await dialog(a, "Hủy lời mời cho nham@example.test?").getByRole("button", { name: "Giữ lại" }).click();
    await line(a, "nham@example.test").waitFor();
    await cancel.click();
    await dialog(a, /^Hủy lời mời cho/).getByRole("button", { name: "Hủy lời mời" }).click();
    await line(a, "nham@example.test").waitFor({ state: "detached" });
    assert.equal(await link.count(), 0);
    await gone(third);

    // The member, first on a phone, then on a second device.
    const b = await who.open(phone, second);
    await activate(b, member);
    const place = await talk(b, "Việc của thành viên");
    // A long address wraps, and long code moves inside its own box, also by keyboard.
    await fits(b, "long answer");
    await b.getByRole("main").locator("pre").focus();
    await b.keyboard.press("ArrowRight");
    await b.waitForFunction(() => document.querySelector("main pre").scrollLeft > 0);
    const c = await who.open();
    await label(c, "Email").fill(member);
    await login(c, "Sai-mật-khẩu 1");
    await wrong(c, "Mật khẩu", /Email hoặc mật khẩu chưa đúng/);
    assert.equal(await label(c, "Email").inputValue(), member);
    await check(c, "wrong-password", true);
    await click(c, "Không đăng nhập được?");
    await c.getByText(/Quên mật khẩu:.*Hãy liên hệ người quản trị Hub/).waitFor();
    await login(c, pass);
    await ready(c);
    await c.getByRole("navigation", { name: "Các cuộc trò chuyện" }).getByText("Việc của thành viên").click();
    await c.getByRole("main").getByText("Đã nhận.").waitFor();
    assert.equal(new URL(c.url()).hash, place);
    // Managing people and the server is not offered to a member.
    await settings(c, "Bảo mật");
    const list = c.getByRole("navigation", { name: "Các mục cài đặt" });
    for (const name of ["Thành viên", "Máy chủ"]) assert.equal(await list.getByRole("button", { name, exact: true }).count(), 0);
    // The guide leaves out what this person cannot do, and leads to the rest.
    await list.getByRole("button", { name: "Hướng dẫn", exact: true }).click();
    await c.getByRole("button", { name: "Bắt đầu trong 5 bước", expanded: true }).waitFor();
    assert.equal(await c.getByRole("button", { name: "Mời và quản lý thành viên" }).count(), 0);
    await label(c, "Tìm trong hướng dẫn").fill("mat may tinh");
    await click(c, "Mở Bảo mật");
    await list.locator("[aria-current=page]", { hasText: "Bảo mật" }).waitFor();

    // One device ends the session of another.
    await line(c, "Trình duyệt này").waitFor();
    await line(c, "Edge trên Android").getByRole("button", { name: "Đăng xuất" }).click();
    await dialog(c, "Đăng xuất Edge trên Android?").getByRole("button", { name: "Đăng xuất" }).click();
    await c.getByText("Đã đăng xuất Edge trên Android.").waitFor();
    await ended(b);
    assert.equal(await label(b, "Email").inputValue(), member);
    assert.equal(await b.getByText("Việc của thành viên").count(), 0);
    await login(b, pass);
    await ready(b);
    assert.equal(new URL(b.url()).hash, place);

    // A new password ends every session, this one too, and loses nothing.
    await click(c, "Đổi mật khẩu");
    const change = dialog(c, "Đổi mật khẩu"),
      fill = async (old, one, two = one) => {
        await label(c, "Mật khẩu hiện tại").fill(old);
        await label(c, "Mật khẩu mới").fill(one);
        await label(c, "Nhập lại mật khẩu mới").fill(two);
        await change.getByRole("button", { name: "Đổi mật khẩu" }).click();
      };
    await fill(pass, "ngắn");
    await wrong(c, "Mật khẩu mới", /từ 10 ký tự/);
    await fill(pass, pass);
    await wrong(c, "Mật khẩu mới", /phải khác/);
    await fill(pass, next, next + "?");
    await wrong(c, "Nhập lại mật khẩu mới", /chưa khớp/);
    await fill("Sai-mật-khẩu 1", next);
    await wrong(c, "Mật khẩu hiện tại", /chưa đúng/);
    await check(c, "new-password");
    await fill(pass, next);
    await c.getByText("Đã đổi mật khẩu. Đăng nhập bằng mật khẩu mới.").waitFor();
    await ended(b);
    await login(c, pass);
    await wrong(c, "Mật khẩu", /Email hoặc mật khẩu chưa đúng/);
    await login(c, next);
    await ready(c);

    // The list of the administrator is older than the account. Nothing of it can be invited away.
    await line(a, member).getByRole("button", { name: "Mời lại" }).click();
    await a.getByText("Tài khoản đã kích hoạt.").waitFor();
    // Access is closed at once, everywhere, and comes back without a question.
    await line(a, member).getByRole("button", { name: "Khóa", exact: true }).click();
    await dialog(a, "Khóa " + member + "?").getByRole("button", { name: "Khóa", exact: true }).click();
    await line(a, member).getByText("Đã khóa").waitFor();
    await ended(c, false);
    await login(c, next);
    await c.getByRole("alert").filter({ hasText: "Tài khoản này đang bị khóa" }).waitFor();
    assert.equal(await c.locator("[aria-invalid=true]").count(), 0);
    // Only who knows the password hears that.
    await login(c, "Sai-mật-khẩu 1");
    await wrong(c, "Mật khẩu", /Email hoặc mật khẩu chưa đúng/);
    await line(a, member).getByRole("button", { name: "Mở khóa" }).click();
    await a.getByText("Đã mở khóa. Người này đăng nhập lại được bằng mật khẩu cũ.").waitFor();
    assert.equal(await a.getByRole("dialog").count(), 1);
    await login(c, next);
    await ready(c);
    await c.getByRole("navigation", { name: "Các cuộc trò chuyện" }).getByText("Việc của thành viên").waitFor();
    await click(a, "Hoạt động gần đây");
    await a.getByText("Mở khóa · " + member).waitFor();

    who.clean();
    console.log("PASS invitations, sessions on two devices, a new password, closed and opened access");
  } catch (e) {
    await tell(e, browser, who);
    throw e;
  } finally {
    await site.close();
  }
}

/* Places: the theme, a PC that asks to be let in, tokens and files */

async function places(browser) {
  const site = await portal(),
    who = people(browser, site, [pass]);
  // The page that a Hub on this PC serves. Its own test has the real one.
  const asked = [],
    pc = createServer((req, res) => (asked.push(req.url), res.end("<title>Hub</title>")));
  pc.listen(0, "127.0.0.1");
  await once(pc, "listening");
  try {
    // A dark device is dark before the program of the page is there, and stays so.
    const p = await who.open({ colorScheme: "dark" });
    await p.addInitScript(() => {
      window.themes = [];
      new MutationObserver(() => {
        const now = document.documentElement?.dataset.theme;
        if (now && window.themes.at(-1) !== now) window.themes.push(now);
      }).observe(document, { attributes: true, subtree: true, attributeFilter: ["data-theme"] });
    });
    const empty = async () => {
      // Without the program only the background is there.
      await p.route(/\/app\.js/, (r) => r.abort());
      await p.reload();
      const colour = await p.evaluate(() => getComputedStyle(document.getElementById("wait")).backgroundColor);
      await p.unroute(/\/app\.js/);
      return colour.match(/\d+/g).slice(0, 3).reduce((n, x) => n + Number(x), 0) / 3;
    };
    assert.ok((await empty()) < 60);
    await p.goto("about:blank");
    await p.goto(site.invitation);
    await activate(p, admin);
    assert.deepEqual(await p.evaluate(() => window.themes), ["dark"]);
    await click(p, "Chuyển sang giao diện sáng");
    await p.waitForFunction(() => document.documentElement.dataset.theme === "light");
    await click(p, "Đăng xuất");
    await label(p, "Email").waitFor();
    assert.ok((await empty()) > 200);
    await p.reload();
    await label(p, "Email").waitFor();
    assert.deepEqual(await p.evaluate(() => window.themes), ["light"]);
    await login(p, pass, admin);
    await ready(p);
    await settings(p, "Giao diện");
    await p.getByRole("radio", { name: /^Theo máy/ }).click();
    await p.waitForFunction(() => document.documentElement.dataset.theme === "dark");
    assert.deepEqual((await p.context().cookies()).filter((c) => c.name === "hub-theme"), []);
    console.log("PASS theme before the first paint, after signing out and by the device");

    // A PC asks to be let in. It hears nothing before the person agreed.
    const back = secret(),
      verifier = secret(),
      name = "Máy mẫu",
      connect = (port = pc.address().port) =>
        "#connect=" + port + "." + back + "." + digest(verifier) + "." + encodeURIComponent(name + " <b>");
    const w = await who.open({}, connect());
    await w.getByText(/Máy mẫu b đang chờ kết nối\. Đăng nhập để cho phép\./).waitFor();
    assert.equal(new URL(w.url()).hash, "");
    await login(w, pass, admin);
    await w.getByRole("heading", { name: "Cho phép máy này kết nối?" }).waitFor();
    await w.getByText(admin, { exact: true }).waitFor();
    await check(w, "connect", true);
    await click(w, "Không cho phép");
    await ready(w);
    // A port of the system itself is no Hub.
    await w.goto("about:blank");
    await w.goto(site.url + "/" + connect(80));
    await login(w, pass, admin);
    await ready(w);
    assert.deepEqual(asked, []);
    await w.goto("about:blank");
    await w.goto(site.url + "/" + connect());
    await login(w, pass, admin);
    await click(w, "Cho phép");
    await w.waitForURL(/#connected=/);
    const answer = new URL(w.url());
    assert.equal(answer.port, String(pc.address().port));
    const [, code, to] = answer.hash.match(/^#connected=([a-f0-9]{24})\.([a-f0-9]{64})$/);
    assert.equal(to, back);
    // Only the Hub that asked can use the answer, and only once.
    const enroll = (proof) => site.device({ op: "enroll", code, verifier: proof, keep: true, name });
    assert.equal((await enroll(secret())).status, 403);
    const joined = await (await enroll(verifier)).json();
    assert.equal(joined.email, admin);
    assert.equal((await enroll(verifier)).status, 403);
    const beat = () => site.device({ op: "status" }, joined.access, joined.sid);
    assert.equal((await beat()).status, 200);
    // It stands among the places that are signed in, and goes from there.
    await section(p, "Bảo mật");
    await line(p, name).getByText(/^Hub Windows · Đang kết nối/).waitFor();
    await line(p, name).getByRole("button", { name: "Đăng xuất" }).click();
    await dialog(p, "Đăng xuất " + name + "?").getByText(/không nhận bộ nhớ chung nữa\. Tệp và cuộc trò chuyện trên máy vẫn còn/).waitFor();
    await dialog(p, "Đăng xuất " + name + "?").getByRole("button", { name: "Đăng xuất" }).click();
    await line(p, name).waitFor({ state: "detached" });
    assert.equal((await beat()).status, 401);
    console.log("PASS a PC is let in once, by the person, and signed out again");

    // A token is checked first, never shown again, and replaced without a trace.
    const token = () => "at-" + randomBytes(30).toString("hex"),
      good = [token(), token()];
    site.engine.tokenLogin.verify = async (_bin, t) => good.includes(t);
    const accounts = p.getByRole("list", { name: "Tài khoản AI" }).getByRole("listitem"),
      agree = p.getByRole("checkbox", { name: /^Tôi được phép/ });
    await section(p, "Tài khoản AI");
    const connectCodex = async (way) => {
      await click(p, "Kết nối tài khoản");
      await p.getByRole("button", { name: /^Codex/ }).click();
      await click(p, "Cách khác");
      await p.getByRole("button", { name: way }).click();
    };
    await connectCodex(/^Access Token/);
    const field = label(p, "Access Token");
    assert.equal(await field.getAttribute("type"), "password");
    await field.fill(token());
    await click(p, "Kết nối");
    await p.getByText("Đánh dấu ô đồng ý để tiếp tục.").waitFor();
    await agree.click();
    await click(p, "Kết nối");
    await p.getByText(/OpenAI chưa xác nhận token/).waitFor();
    await field.fill(good[0]);
    await click(p, "Kết nối");
    await dialog(p, "Đã kết nối Codex").waitFor();
    await label(p, "Tên gọi").fill("Token mẫu");
    await click(p, "Xong");
    await accounts.filter({ hasText: "Token mẫu" }).waitFor();
    await click(p, "Tùy chọn cho Token mẫu");
    await p.getByRole("menuitem", { name: "Thay token" }).click();
    assert.equal(await label(p, "Token mới").inputValue(), "");
    await label(p, "Token mới").fill(good[1]);
    await agree.click();
    await click(p, "Thay token");
    await p.getByText(/Đã thay token/).waitFor();
    const html = await p.content();
    assert.ok(!good.some((t) => html.includes(t)));
    await click(p, "Tùy chọn cho Token mẫu");
    await p.getByRole("menuitem", { name: "Gỡ khỏi VPS" }).click();
    await dialog(p, "Gỡ Token mẫu khỏi VPS?").getByRole("button", { name: "Gỡ tài khoản" }).click();
    await accounts.filter({ hasText: "Token mẫu" }).waitFor({ state: "detached" });

    // The small Windows program is only part of a release that was built with it.
    if (existsSync(built + "/Finora-Codex.exe")) {
      const mock = mockLogin(site.engine);
      let channel, taken = true;
      await p.evaluate(() => (window.open = (url) => ((window.opened = url), null)));
      await p.route("http://127.0.0.1:1455/**", async (route) => {
        const path = new URL(route.request().url()).pathname,
          body = route.request().method() === "POST" ? route.request().postDataJSON() : {};
        if (path === "/bind") {
          channel = body.channel;
          assert.match(channel, /^[0-9a-f]{64}$/);
          // It only learns a hash of what it has to wait for.
          assert.equal(body.expected, createHash("sha256").update(mock.state).digest("hex"));
        }
        if (path === "/read") assert.equal(body.channel, channel);
        await route.fulfill({
          headers: { "Access-Control-Allow-Origin": site.url, "Access-Control-Allow-Headers": "content-type,x-finora", "Access-Control-Allow-Private-Network": "true" },
          json: path === "/check" ? { finora: taken ? 0 : 1, version: 2 }
            : path === "/read" ? (await p.evaluate(() => window.opened) ? { code: mock.code, state: mock.state } : { pending: true })
              : { ok: true },
        });
      });
      await connectCodex(/máy Windows này/);
      await agree.click();
      await click(p, "Bắt đầu");
      await p.getByText(/Một chương trình khác đang chiếm chỗ/).waitFor();
      assert.equal(site.engine.browser.current, undefined);
      taken = false;
      await click(p, "Bắt đầu");
      await p.getByText("Chỉ tiếp tục khi tiện ích hiện đúng mã này.").waitFor();
      assert.equal(await label(p, "Mã đối chiếu").innerText(), channel.slice(0, 6).toUpperCase());
      await click(p, "Đăng nhập trên trang OpenAI");
      await dialog(p, "Đã kết nối Codex").waitFor();
      assert.equal(await p.evaluate(() => window.opened), mock.url);
      await click(p, "Xong");
    } else console.log("SKIPPED signing in through the Windows program: this build has none");

    // A file goes up by hand and the VPS has it.
    await section(p, "Dự án & tệp");
    const pick = p.waitForEvent("filechooser");
    await button(p, "Tải lên").click();
    await p.getByRole("menuitem", { name: "Chọn tệp" }).click();
    await (await pick).setFiles({ name: "sample.test.mjs", mimeType: "text/javascript", buffer: Buffer.from("export const demo = 1") });
    await click(p, "Tải lên 1 tệp");
    await p.getByText("Đã tải lên 1 tệp.").waitFor();
    await click(p, "sample.test.mjs");
    await dialog(p, "sample.test.mjs").getByText("export const demo = 1").waitFor();
    assert.equal(await stored(p), 0);
    who.clean();
    console.log("PASS tokens, the Windows program and one uploaded file");
  } catch (e) {
    await tell(e, browser, who);
    throw e;
  } finally {
    pc.closeAllConnections();
    pc.close();
    await site.close();
  }
}

/* A line that loses much: something to see at once, and the page comes anyway */

async function weak(browser) {
  const site = await portal(), who = people(browser, site, [pass]);
  try {
    // Watching requests would turn the store of the browser off, so nothing does here.
    const context = await browser.newContext({ viewport: { width: 390, height: 800 }, colorScheme: "dark" }),
      p = await context.newPage(), problems = [], times = {};
    p.on("pageerror", (e) => problems.push(e.message));
    const count = (name) => site.files.filter((f) => f.startsWith("/" + name + "?v=")).length;
    // The first try of each hangs, one in the middle and one before it begins.
    site.stall = (url) => (count("app.js") === 1 && /^\/app\.js/.test(url) ? "half" : count("app.css") === 1 && /^\/app\.css/.test(url) ? "silent" : "");
    const began = Date.now(), seen = (what) => (times[what] = Date.now() - began);
    await p.goto(site.url, { waitUntil: "commit" });
    const text = p.getByRole("status");
    await text.getByText("Đang tải Memory Hub…").waitFor();
    seen("told");
    assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById("wait")).backgroundColor), "rgb(16, 16, 20)");
    assert.equal(await button(p, "Tải lại trang").count(), 0, "no button before it takes long");
    await text.getByText(/^Mạng đang yếu nên trang chưa tải xong/).waitFor();
    await button(p, "Tải lại trang").waitFor();
    seen("slow");
    if (process.env.HUB_SHOTS) await p.screenshot({ path: process.env.HUB_SHOTS + "/weak-dark.png" });
    await label(p, "Email").waitFor();
    seen("there");
    assert.equal(await p.locator("#wait").count(), 0);
    assert.ok(times.told < 3000 && times.slow < 10000 && times.there < 16000, JSON.stringify(times));
    assert.deepEqual([count("app.js"), count("app.css")], [2, 2], "each is asked for twice, and then used from the store");
    // From now on only the page itself is asked for. A line that is dead for the files does not matter.
    site.stall = (url) => (url.startsWith("/app") ? "silent" : "");
    site.files.length = 0;
    for (const again of [() => p.reload(), () => p.goto("about:blank").then(() => p.goto(site.url))]) {
      await again();
      await label(p, "Email").waitFor({ timeout: 4000 });
    }
    assert.deepEqual(site.files, ["/", "/"]);
    // The button really loads again, and a chosen theme counts from the first moment.
    await context.clearCookies();
    await context.addCookies([{ name: "hub-theme", value: "light", url: site.url }]);
    const cdp = await context.newCDPSession(p);
    await cdp.send("Network.clearBrowserCache");
    await p.goto(site.url, { waitUntil: "commit" });
    await button(p, "Tải lại trang").waitFor();
    assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById("wait")).backgroundColor), "rgb(245, 245, 248)");
    if (process.env.HUB_SHOTS) await p.screenshot({ path: process.env.HUB_SHOTS + "/weak-light.png" });
    site.stall = () => "";
    await click(p, "Tải lại trang");
    await label(p, "Email").waitFor();
    assert.deepEqual(problems, []);
    console.log("PASS a weak line: told at once, tried again, kept in the browser · " + JSON.stringify(times));
  } catch (e) {
    await tell(e, browser, who);
    throw e;
  } finally {
    await site.close();
  }
}

async function tell(e, browser, who) {
  console.log(e, who.problems);
  for (const p of browser.contexts().flatMap((x) => x.pages()))
    console.log(p.url().replace(/=.*/, "=…"), "|", (await p.locator("dialog[open], body").last().innerText().catch(() => "")).slice(0, 400));
}
assert.ok(readFileSync(built + "/index.html", "utf8").includes('name="build"'), "Build the website first");
const browser = await chromium.launch({ channel: "msedge" });
try {
  const parts = { owner, members, places, weak };
  const ends = await Promise.allSettled((process.argv[2] ? [parts[process.argv[2]]] : Object.values(parts)).map((part) => part(browser)));
  if (ends.some((x) => x.reason)) process.exitCode = 1;
} finally {
  await browser.close();
}
