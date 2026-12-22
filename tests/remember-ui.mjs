// "Ghi nhớ đăng nhập trên máy này": a browser that is remembered stays signed in
// across reloads, new tabs and a new release. One that is not forgets everything
// and locks when nobody uses it. The two parts run at the same time.
import assert from "node:assert/strict";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { digest } from "../enterprise/service.mjs";
import { built, button, check, click, ended, label, login, people, portal, ready, secret, settings, talk } from "./portal-fixture.mjs";

const pass = "Mật-khẩu-mẫu 2026!",
  admin = "admin@example.test",
  member = "member@example.test";
const tick = (p) => p.getByRole("checkbox", { name: "Ghi nhớ đăng nhập trên máy này" });
const kept = (p) => p.evaluate(() => localStorage.getItem("finora-device"));
const said = (p, text) => p.getByRole("main").getByText(text, { exact: true }).first();
const project = (p, name) => button(p, "Dự án: " + name);
async function activate(p) {
  await label(p, "Mật khẩu").fill(pass);
  await label(p, "Nhập lại mật khẩu").fill(pass);
  await click(p, "Kích hoạt tài khoản");
  await ready(p);
}
// The sign-in page, which nobody is remembered on.
async function away(p) {
  await p.getByRole("heading", { name: "Đăng nhập", exact: true }).waitFor();
  assert.equal(await kept(p), null);
}
const hidden = async (p, ...texts) => {
  const html = await p.content();
  for (const text of texts) assert.ok(!html.includes(text), "still on the page: " + text);
};

/* Remembered */

async function remembered(browser) {
  const site = await portal(),
    who = people(browser, site, [pass]);
  try {
    // Without the tick, a reload asks for the password.
    const a = await who.open({}, site.invitation.slice(site.url.length + 1));
    await activate(a);
    assert.equal(await kept(a), null);
    await a.reload();
    await away(a);
    // The Hub draws the tick itself. It works by keyboard and says what it means.
    const box = tick(a);
    assert.equal(await a.locator("input[type=checkbox]").count(), 0);
    assert.equal(await box.getAttribute("aria-checked"), "false");
    assert.match(await box.evaluate((e) => document.getElementById(e.getAttribute("aria-describedby")).textContent), /30 ngày không dùng\. Không chọn trên máy dùng chung/);
    const look = () => box.locator("i").evaluate((e) => [e.offsetWidth >= 16, getComputedStyle(e).backgroundColor, e.childElementCount]);
    const [wide, empty] = await look();
    assert.ok(wide);
    await box.focus();
    await a.keyboard.press("Space");
    assert.equal(await box.getAttribute("aria-checked"), "true");
    await until(async () => {
      const [, colour, marks] = await look();
      return colour !== empty && marks === 1;
    });
    await check(a, "remember-on");
    await login(a, pass, admin);
    await ready(a);

    // The same project, the same conversation and the words not sent yet.
    await project(a, "Cá nhân").click();
    await click(a, "Dự án mới");
    await label(a, "Tên dự án mới").fill("Dự án nhớ");
    await click(a, "Tạo");
    await project(a, "Dự án nhớ").waitFor();
    const place = await talk(a, "Việc cần nhớ");
    await label(a, "Tin nhắn").fill("Đang gõ dở");
    const same = async (p) => {
      await ready(p);
      await project(p, "Dự án nhớ").waitFor();
      await said(p, "Đã nhận.").waitFor();
      assert.equal(new URL(p.url()).hash, place);
    };
    for (let i = 0; i < 2; i++) {
      await a.reload();
      await same(a);
      assert.equal(await label(a, "Tin nhắn").inputValue(), "Đang gõ dở");
    }
    const b = await who.page(a.context());
    await ready(b);
    await project(b, "Dự án nhớ").waitFor();
    // What stays on the device is sealed. The key to it is on the server.
    const text = await kept(a);
    assert.ok(!text.includes(pass) && !/"key"|privateKey|"device"/.test(text));
    assert.deepEqual(Object.keys(JSON.parse(text)), ["sid", "email", "body"]);
    const [cookie] = (await a.context().cookies()).filter((c) => c.name === "__Host-finora");
    assert.deepEqual([cookie.httpOnly, cookie.secure, cookie.sameSite], [true, true, "Strict"]);
    assert.ok(!text.includes(cookie.value) && cookie.expires > Date.now() / 1000 + 29 * 86400);
    console.log("PASS reload, new tab, same place, words kept, only a sealed copy on the device");

    // A deployment: the server goes away, then another release answers.
    const root = join(site.dir, "public"),
      page = readFileSync(join(built, "index.html"), "utf8");
    cpSync(built, root, { recursive: true, filter: (f) => !f.endsWith(".exe") && !f.endsWith(".zip") });
    writeFileSync(join(root, "index.html"), page.replace(/name="build" content="\w+"/, 'name="build" content="abcdef012345"'));
    await site.down();
    await a.getByText(/Mất kết nối|Đang nối lại/).first().waitFor({ timeout: 25000 });
    assert.equal(await label(a, "Tin nhắn").inputValue(), "Đang gõ dở");
    await site.up(root);
    await a.getByText("Có bản mới").waitFor({ timeout: 25000 });
    await click(a, "Tải lại");
    // Nothing is lost by it here, so nothing is asked.
    await a.waitForFunction(() => document.querySelector("meta[name=build]").content === "abcdef012345");
    await same(a);
    assert.equal(await label(a, "Tin nhắn").inputValue(), "Đang gõ dở");
    assert.equal(await a.getByText("Có bản mới").count(), 0);
    // Opened in the middle of a restart, the page waits and keeps the session.
    await a.goto("about:blank");
    await a.route("**/v1", (r) => r.fulfill({ status: 502, body: "" }));
    await a.goto(site.url);
    await a.getByText("Chưa kết nối được máy chủ. Trang này tự thử lại.").waitFor();
    await button(a, "Đăng nhập bằng mật khẩu").waitFor();
    assert.ok(await kept(a));
    await check(a, "waiting", true);
    await a.unroute("**/v1");
    await ready(a);
    console.log("PASS a new release is offered and taken without signing in, a restart is waited for");

    // Another device takes the memory of this one away.
    const c = await who.open({ viewport: { width: 390, height: 800 } });
    await tick(c).click();
    await login(c, pass, admin);
    await ready(c);
    await settings(a, "Bảo mật");
    const rows = a.getByRole("listitem").filter({ hasText: "Edge trên Windows" });
    await rows.nth(1).waitFor();
    await a.getByText("Tự đăng xuất sau 30 ngày không dùng").waitFor();
    await rows.getByRole("button", { name: "Đăng xuất" }).click();
    await a.getByRole("dialog", { name: /^Đăng xuất Edge/ }).getByRole("button", { name: "Đăng xuất" }).click();
    await rows.nth(1).waitFor({ state: "detached" });
    await ended(c);
    await away(c);
    assert.equal(await tick(c).getAttribute("aria-checked"), "true");
    await c.reload();
    await away(c);

    // Signing out goes for every tab of this browser and leaves nothing behind.
    await a.keyboard.press("Escape");
    await click(a, "Đăng xuất");
    await away(a);
    await hidden(a, "Việc cần nhớ", "Dự án nhớ", "Đang gõ dở");
    await ended(b);
    for (const p of [a, b]) {
      await away(p);
      assert.equal(await p.evaluate(() => localStorage.length + sessionStorage.length), 0);
    }
    await a.reload();
    await away(a);
    who.clean();
    console.log("PASS ended from another device, signing out leaves nothing behind");
  } catch (e) {
    await tell(e, browser, who);
    throw e;
  } finally {
    await site.close();
  }
}

/* Not remembered */

async function forgotten(browser) {
  let finish;
  const site = await portal({
      reply: async (prompt) => {
        if (prompt.includes("Việc rất lâu")) await new Promise((done) => (finish = done));
        return { text: "Đã nhận." };
      },
    }),
    who = people(browser, site, [pass]);
  const minutes = (p, n) => p.clock.fastForward(n * 60000);
  try {
    const p = await who.open();
    await p.clock.install();
    // A link pasted into an open tab loads the page again by itself.
    await p.goto(site.invitation);
    await activate(p);
    const place = await talk(p, "Việc riêng của tôi");
    await label(p, "Tin nhắn").fill("Câu đang gõ");
    // Every touch starts the half hour again.
    await minutes(p, 29);
    await label(p, "Tin nhắn").press("End");
    await minutes(p, 29);
    await said(p, "Đã nhận.").waitFor();
    const sid = site.sql("SELECT id FROM sessions WHERE email=?", admin).map((s) => s.id);
    assert.equal(sid.length, 1);
    await minutes(p, 2);
    await p.getByText("Đã khóa sau 30 phút không dùng. Đăng nhập để tiếp tục. Tin nhắn đang gõ vẫn còn.").waitFor();
    // Locked means gone: from the page, from its address and on the server.
    await hidden(p, "Việc riêng của tôi", "Câu đang gõ", "Đã nhận.");
    assert.equal(new URL(p.url()).hash, "");
    await until(() => !site.sql("SELECT id FROM sessions WHERE email=?", admin).length);
    await check(p, "locked");
    assert.equal(await label(p, "Email").inputValue(), admin);
    await login(p, pass);
    await ready(p);
    await said(p, "Đã nhận.").waitFor();
    assert.equal(new URL(p.url()).hash, place);
    assert.equal(await label(p, "Tin nhắn").inputValue(), "Câu đang gõ");
    // Somebody else at this computer gets nothing of it.
    const ticket = secret();
    site.sql("INSERT INTO users(email,role,team,ticket,expiry,salt) VALUES(?,'member','Finora',?,?,?)", member, digest(ticket), Date.now() + 3600000, secret());
    const other = await who.open({}, "#invite=" + ticket);
    await activate(other);
    await other.context().close();
    await minutes(p, 31);
    await p.getByText(/^Đã khóa sau 30 phút/).waitFor();
    await login(p, pass, member);
    await ready(p);
    await hidden(p, "Việc riêng của tôi", "Câu đang gõ");
    assert.equal(await label(p, "Tin nhắn").inputValue(), "");
    await click(p, "Đăng xuất");
    await away(p);
    console.log("PASS locked after half an hour, back in the same place, nothing for the next person");

    // AIs at work are somebody waiting for them.
    await login(p, pass, admin);
    await ready(p);
    await click(p, "Cuộc trò chuyện mới");
    await label(p, "Tin nhắn").fill("Việc rất lâu");
    await click(p, "Gửi");
    await until(() => finish);
    await p.getByRole("button", { name: /^Dừng/ }).first().waitFor();
    for (let i = 0; i < 4; i++) {
      const news = p.waitForResponse((r) => r.request().postData()?.includes('"op":"view"') && r.ok());
      await minutes(p, 10);
      await news;
    }
    assert.ok(await label(p, "Tin nhắn").isVisible());
    finish();
    await said(p, "Đã nhận.").waitFor();

    // Words that are not sent are lost by signing out, so the Hub asks once.
    await label(p, "Tin nhắn").fill("Chưa gửi");
    await click(p, "Đăng xuất");
    const ask = p.getByRole("dialog", { name: "Đăng xuất?" });
    await ask.getByRole("button", { name: "Hủy" }).click();
    assert.equal(await label(p, "Tin nhắn").inputValue(), "Chưa gửi");
    // The same for a new release, which means signing in again here.
    await p.route("**/v1", async (route) => {
      const r = await route.fetch().catch(() => null);
      if (r) await route.fulfill({ response: r, headers: { ...r.headers(), "x-build": "abcdef012345" } });
    });
    await settings(p, "Bảo mật");
    await p.keyboard.press("Escape");
    await click(p, "Tải lại");
    await p.getByRole("dialog", { name: "Tải lại trang?" }).getByText("Bạn sẽ phải đăng nhập lại. Nội dung đang gõ sẽ mất.").waitFor();
    await click(p, "Hủy");
    await p.unrouteAll({ behavior: "ignoreErrors" });
    await p.reload();
    await away(p);
    assert.equal(await p.evaluate(() => localStorage.length + sessionStorage.length), 0);
    who.clean();
    console.log("PASS no lock while AIs work, a question before unsent words are lost, a reload forgets");
  } catch (e) {
    await tell(e, browser, who);
    throw e;
  } finally {
    await site.close();
  }
}

async function until(test) {
  for (const end = Date.now() + 12000; !(await test()); ) {
    assert.ok(Date.now() < end, "waited too long");
    await new Promise((done) => setTimeout(done, 50));
  }
}
async function tell(e, browser, who) {
  console.log(e, who.problems);
  for (const p of browser.contexts().flatMap((x) => x.pages()))
    console.log(p.url().replace(/=.*/, "=…"), "|", (await p.locator("dialog[open], body").last().innerText().catch(() => "")).slice(0, 400));
}
const browser = await chromium.launch({ channel: "msedge" });
try {
  const ends = await Promise.allSettled([remembered(browser), forgotten(browser)]);
  if (ends.some((x) => x.reason)) process.exitCode = 1;
} finally {
  await browser.close();
}
