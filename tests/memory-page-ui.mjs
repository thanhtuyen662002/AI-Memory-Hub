// The website where the VPS only keeps the memory, used by the owner and by a
// member, with a real Hub of an invented PC next to it. No AI is asked.
//   HUB_SHOTS=folder node tests/memory-page-ui.mjs      also takes pictures
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID as uuid } from "node:crypto";
import { Hub } from "../agent/hub.mjs";
import { createVault, derive } from "../enterprise/crypto.mjs";
import { digest } from "../enterprise/service.mjs";
import { pdf, wordFile } from "./document-fixture.mjs";
import { edge } from "./merge-fixture.mjs";
import { button, check as look, click, label, login, people, portal, secret, section } from "./portal-fixture.mjs";

const admin = "admin@example.test", member = "worker@example.test", pass = "test-only password", tea = "Quán trà";
const site = await portal({ memoryOnly: true }), { browser, end } = await edge();
const who = people(browser, site, [pass]), dir = mkdtempSync(join(tmpdir(), "hub-memory-page-")), hubs = [];
// QUICK=1 while something is being written: one width instead of both themes and four.
const check = (p, name) => look(p, name, !!process.env.QUICK);
let seen;
const main = (p) => p.getByRole("main"), dialog = (p, name) => p.getByRole("dialog", { name });
const toast = (p, text) => p.getByRole("status").getByText(text).first().waitFor();
const talk = (hub, project, title, text) => hub.log.add(uuid(), { project, type: "digest", chat: uuid(), through: Date.now(), machine: "PC ở nhà", source: "Hub", title, text });

async function account(email, ticket) {
  const post = async (data, cookie) => {
    const r = await fetch(site.url + "/v1", { method: "POST", headers: { "Content-Type": "application/json", "X-Finora": "1", Origin: site.url, ...cookie }, body: JSON.stringify(data) }), body = await r.json();
    assert.equal(r.status, 200, JSON.stringify(body));
    return { body, cookie: r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") };
  };
  const { salt } = (await post({ op: "invitation", ticket })).body, { proof, wrap } = await derive(pass, salt, email);
  const { body, cookie } = await post({ op: "activate", ticket, email, proof, ...(await createVault(wrap, email)) });
  return async (op, more) => (await post({ op, ...more }, { Cookie: cookie, "X-Tab": body.sid })).body;
}
async function machine(act, name) {
  const verifier = secret(), { code } = await act("hub", { data: { op: "pairWindows", challenge: digest(verifier) } });
  const s = await (await site.device({ op: "enroll", code, verifier, keep: true, name })).json();
  mkdirSync(join(dir, name), { recursive: true });
  const hub = new Hub(join(dir, name), (path, body) => site.device({ op: path.slice(5), data: JSON.parse(body) }, s.access, s.sid), Buffer.from(s.vault, "hex"), true, true);
  hub.connector.share.home = hub.inbox.home = join(dir, "home");
  hub.member = s.id;
  hub.connector.cfg.name = name;
  hubs.push(hub);
  // As agent/finora.mjs does while it is open.
  await hub.connector.pulse(true);
  hub.beat = setInterval(() => hub.connector.pulse(true).catch(() => {}), 3000);
  return hub;
}
async function owner(act) {
  const p = (seen = await who.open());
  if (process.env.QUICK) p.setDefaultTimeout(6000);
  await p.getByRole("checkbox", { name: /^Ghi nhớ đăng nhập trên máy này/ }).click();
  await login(p, pass, admin);
  await main(p).getByRole("heading", { name: "Cài Hub Windows để trò chuyện với AI" }).waitFor();
  await main(p).getByText("Chưa có bản tóm tắt").waitFor();
  assert.equal(await label(p, "Tin nhắn").count(), 0, "nobody writes to an AI here");
  await check(p, "empty");
  await click(p, "Thêm ghi nhớ");
  await label(p, "Nội dung cần nhớ").fill("Giao hàng miễn phí từ 500 nghìn");
  await click(p, "Lưu");
  await main(p).getByText("Giao hàng miễn phí từ 500 nghìn").waitFor();
  console.log("PASS · the page without a machine, and a note written on it");

  const pc = await machine(act, "PC ở nhà");
  talk(pc, "Cá nhân", "Sửa giá trên thực đơn", "Đã đổi giá trà sữa thành **35.000**. Còn dở: ảnh của món mới.");
  talk(pc, "Cá nhân", "Màu của nút", "Đã đổi nút sang xanh lá.");
  for (let i = 1; i < 34; i++) talk(pc, "Cá nhân", "Việc cũ số " + i, "Đã xong phần " + i + ".");
  pc.log.add(uuid(), { project: tea, type: "project" });
  talk(pc, tea, "Thực đơn mùa hè", "Đã thêm ba món.");
  for (let i = 0; i < 10 && !JSON.stringify(pc.log.all).includes("500 nghìn"); i++) await pc.sync();
  assert(JSON.stringify(pc.log.all).includes("500 nghìn"), "the note of the website reaches the PC: " + pc.error + " " + pc.log.pending);
  const done = p.getByRole("region", { name: "Việc đã làm" }), rows = done.getByRole("listitem");
  await done.getByRole("heading", { name: "Việc cũ số 33" }).waitFor({ timeout: 25000 });
  await p.getByRole("button", { name: "PC ở nhà đang mở" }).waitFor();
  assert.equal(await main(p).getByText("Cài Hub Windows để trò chuyện với AI").count(), 0);
  assert.equal(await rows.count(), 30);
  await done.getByRole("button", { name: /^Xem thêm/ }).click();
  assert.equal(await rows.count(), 35);
  await label(p, "Tìm việc đã làm").fill("tra sua");
  await p.waitForFunction(() => document.querySelectorAll(".digest").length === 1);
  await done.getByRole("heading", { name: "Sửa giá trên thực đơn" }).waitFor();
  await done.getByRole("button", { name: "Tùy chọn · Sửa giá trên thực đơn" }).click();
  await p.getByRole("menuitem", { name: "Xóa bản tóm tắt" }).click();
  await dialog(p, "Xóa bản tóm tắt này?").getByRole("button", { name: "Xóa", exact: true }).click();
  await toast(p, "Đã xóa bản tóm tắt.");
  await done.getByText("Không có bản tóm tắt phù hợp.").waitFor();
  await label(p, "Tìm việc đã làm").fill("");
  await check(p, "memory");
  await p.setViewportSize({ width: 390, height: 844 });
  assert.equal(await done.isVisible(), false);
  await p.getByRole("radio", { name: "Việc đã làm" }).click();
  await done.waitFor();
  await check(p, "memory-done");
  await p.getByRole("radio", { name: "Ghi nhớ" }).click();
  await p.setViewportSize({ width: 1440, height: 900 });
  console.log("PASS · digests: read, more, search, removed, on a phone");

  // Documents: put in on the website, read by the PC, looked up, replaced, deleted.
  const docs = p.getByRole("region", { name: "Tài liệu của dự án" }), papers = docs.getByRole("list", { name: "Tài liệu" }).getByRole("listitem");
  await docs.getByText("Chưa có tài liệu").waitFor();
  assert.equal(await docs.getByRole("switch").count(), 0, "a website is no machine");
  const book = pdf(["Sổ tay kho\nThủ kho ký phiếu nhập trong vòng 24 giờ.", "Kiểm kê\nMỗi quý kiểm kê toàn bộ kệ hàng một lần.", ""], "/Info << /X (" + "x".repeat(1200000) + ") >> ");
  const put = (...files) => docs.locator('input[type="file"]').setInputFiles(files);
  await put({ name: "Sổ tay kho.pdf", mimeType: "application/pdf", buffer: book }, { name: "Quy trình bán hàng.docx", mimeType: "", buffer: await wordFile() }, { name: "cũ.doc", mimeType: "", buffer: Buffer.from("x") });
  await toast(p, "Đã thêm 2 tài liệu.");
  await docs.getByText("1 trang chỉ có ảnh nên AI không đọc được").waitFor();
  await docs.getByText(/lưu thành \.docx/).waitFor();
  await papers.nth(1).waitFor();
  assert.equal(await papers.count(), 2);
  await papers.filter({ hasText: "Sổ tay kho.pdf" }).getByText(/3 trang · .*Trang web/).waitFor();
  await check(p, "memory-docs-wide");
  await pc.sync();
  assert.match((await pc.dispatch({ op: "context", project: "Cá nhân", text: "Bao lâu kiểm kê kệ hàng một lần?" })).map((x) => x.source + x.text).join("\n"), /Sổ tay kho\.pdf”, trang 2[^]*Mỗi quý/);
  await label(docs, "Tìm trong tài liệu").fill("ke hang");
  const spots = docs.getByRole("list", { name: "Chỗ tìm thấy" });
  await spots.getByText("trang 2", { exact: true }).first().waitFor();
  await spots.getByRole("button").first().click();
  await dialog(p, "Sổ tay kho.pdf").getByText(/Mỗi quý kiểm kê/).waitFor();
  await check(p, "memory-doc-text");
  await dialog(p, "Sổ tay kho.pdf").getByRole("button", { name: "Đóng" }).click();
  await label(docs, "Tìm trong tài liệu").fill("không hề có");
  await docs.getByText("Không có chỗ nào phù hợp trong tài liệu.").waitFor();
  await label(docs, "Tìm trong tài liệu").fill("");
  await put({ name: "Sổ tay kho.pdf", mimeType: "", buffer: pdf(["Bản mới của sổ tay"]) });
  await dialog(p, "Thay tài liệu cũ?").getByRole("button", { name: "Thay bản cũ" }).click();
  await toast(p, "Đã thêm tài liệu.");
  await papers.filter({ hasText: "Sổ tay kho.pdf" }).getByText(/^1 trang/).waitFor();
  assert.equal(await papers.count(), 2);
  await docs.getByRole("button", { name: "Tùy chọn · Sổ tay kho.pdf" }).click();
  await p.getByRole("menuitem", { name: "Xóa tài liệu" }).click();
  await dialog(p, "Xóa tài liệu này?").getByText(/Tệp gốc bạn đang giữ không bị xóa/).waitFor();
  await dialog(p, "Xóa tài liệu này?").getByRole("button", { name: "Xóa", exact: true }).click();
  await toast(p, "Đã xóa tài liệu.");
  await p.waitForFunction(() => document.querySelectorAll(".doc").length === 1);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.getByRole("radio", { name: "Tài liệu" }).click();
  await papers.first().waitFor();
  await check(p, "memory-docs");
  await p.getByRole("radio", { name: "Ghi nhớ" }).click();
  await p.setViewportSize({ width: 1440, height: 900 });
  console.log("PASS · documents: added, read by a PC, looked up, replaced, deleted, on a phone");

  // Two that say the same, and two that contradict each other.
  const jot = (text, more) => pc.dispatch({ op: "note", project: "Cá nhân", text, ...more });
  await jot("Luôn trả lời bằng tiếng Việt, ngắn gọn.", { always: true });
  await jot("Trả lời bằng tiếng Việt thật ngắn gọn");
  await jot("Không dùng màu đỏ cho nút bấm chính");
  await jot("Dùng màu đỏ cho nút bấm chính");
  await pc.sync();
  const twins = main(p).getByRole("button", { name: /^Có thể trùng hoặc trái nhau/ }), pairs = main(p).getByRole("list", { name: "Có thể trùng hoặc trái nhau" });
  await twins.filter({ hasText: "2" }).waitFor({ timeout: 25000 });
  await twins.click();
  await check(p, "memory-alike");
  await pairs.getByRole("button", { name: "Giữ cả hai, đây là hai điều khác nhau" }).first().click();
  await twins.filter({ hasText: "1" }).waitFor();
  await pairs.getByRole("button", { name: "Chỉ giữ điều này" }).first().click();
  await toast(p, "Đã giữ một điều. Điều còn lại nằm trong phần Đã bỏ.");
  await twins.waitFor({ state: "detached" });
  await main(p).getByRole("button", { name: /^Đã bỏ/ }).waitFor();
  await pc.sync();
  const told = (await pc.dispatch({ op: "view", project: "Cá nhân" })).notes.filter((n) => n.status === "accepted" && /tiếng Việt|màu đỏ/.test(n.text));
  assert.deepEqual([told.length, told.filter((n) => n.tag === "Quy tắc").map((n) => n.text)], [3, ["Trả lời bằng tiếng Việt thật ngắn gọn"]], "one of the two stays, still for every message");
  console.log("PASS · notes that say the same: kept apart, and one kept");

  await p.locator(".projectPick").first().click();
  await p.getByRole("option", { name: new RegExp(tea) }).or(p.getByRole("menuitemradio", { name: new RegExp(tea) })).or(p.getByRole("dialog").getByRole("button", { name: new RegExp(tea) })).first().click();
  await done.getByRole("heading", { name: "Thực đơn mùa hè" }).waitFor();
  assert.equal(await rows.count(), 1);
  console.log("PASS · another project");

  // Conversations and files from before.
  const room = site.room(admin).hub, chat = uuid(), actor = pc.member;
  room.log.goes = undefined;
  room.log.add(chat, { project: tea, type: "user", text: "Chuyện trước đây", title: "Chuyện trước đây" });
  await room.sync();
  await click(p, "Cài đặt");
  const names = await p.getByRole("navigation", { name: "Các mục cài đặt" }).getByRole("button").allTextContents();
  assert.deepEqual(names.filter((n) => /Tài khoản AI|Nhập hội thoại|tệp|Đồng bộ/.test(n)), []);
  for (const [name, shot] of [["Máy của bạn", "s-machines"], ["Dự án", "s-projects"], ["Dung lượng", "s-storage"], ["Bảo mật", "s-security"], ["Máy chủ", "s-server"], ["Hướng dẫn", "s-guide"]]) {
    await section(p, name);
    await p.locator(".settings .waiting").waitFor({ state: "detached" }).catch(() => {});
    if (name === "Dung lượng") await p.getByText("Tài khoản của bạn không giới hạn dung lượng").waitFor();
    if (name === "Máy của bạn") await p.getByText("Đang mở, nhận bộ nhớ chung").waitFor();
    if (name === "Dự án") {
      await button(p, "Dự án mới").waitFor();
      assert.equal(await p.getByText(/Tệp cũ của/).count(), 0);
    }
    await check(p, shot);
  }
  await section(p, "Dung lượng");
  const old = p.getByRole("listitem").filter({ hasText: "1 cuộc trò chuyện cũ còn trên VPS" }), drop = old.getByRole("button", { name: "Xóa khỏi VPS" });
  await old.waitFor();
  await pc.sync();
  await p.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent === "Xóa khỏi VPS" && !b.disabled), null, { timeout: 60000 });
  await drop.click();
  await dialog(p, "Xóa 1 cuộc trò chuyện cũ khỏi VPS?").getByText(/PC ở nhà đang giữ đủ/).waitFor();
  await dialog(p, "Xóa 1 cuộc trò chuyện cũ khỏi VPS?").getByRole("button", { name: "Xóa khỏi VPS" }).click();
  await toast(p, "Đã xóa 1 cuộc trò chuyện khỏi VPS.");
  await old.waitFor({ state: "detached" });
  assert.equal(room.log.rows(chat).length, 0);
  assert.equal(pc.log.rows(chat).length, 1, "the PC keeps it");
  console.log("PASS · settings, and old conversations cleared once a PC has them");

  const direct = (op, more) => site.engine.handle(actor, { op, project: tea, ...more });
  await direct("upload", { confirm: true, base: (await direct("download")).revision, files: [{ path: "cu.md", text: "cũ" }], remove: [] });
  await p.reload();
  await section(p, "Dự án");
  await p.getByText("Tệp cũ của " + tea + " trên VPS").waitFor();
  assert.equal(await p.getByRole("button", { name: /^Thêm tệp/ }).count(), 0);
  await check(p, "s-old-files");
  await p.getByRole("checkbox", { name: /cu\.md/ }).click();
  await p.getByRole("button", { name: /^Xóa/ }).first().click();
  await dialog(p, "Xóa 1 tệp trên VPS?").getByRole("button", { name: "Xóa 1 tệp" }).click();
  await p.getByText("Tệp cũ của " + tea + " trên VPS").waitFor({ state: "detached" });
  console.log("PASS · old files fetched or deleted, nothing new comes in");

  // An address of the time before leads somewhere.
  for (const at of ["#settings/accounts", "#hybrid/files", "#work/" + uuid(), "#settings/import"]) {
    await p.goto("about:blank");
    await p.goto(site.url + "/" + at);
    await p.getByRole("heading").first().waitFor();
    assert.equal(await label(p, "Tin nhắn").count(), 0, at);
  }

  // Starting anew: the first answer is no, then everything goes, also on the PC.
  const left = (hub) => hub.log.all.filter((e) => e.type !== "project" && e.kind !== "delete").length, ends = dialog(p, "Xóa sạch và dùng lại từ đầu?");
  assert(left(room) > 0 && left(pc) > 0);
  await p.goto(site.url + "/#settings/storage");
  await p.reload();
  await button(p, "Xóa sạch").click();
  await ends.getByText(/Dự án, thư mục, mã nguồn và tài khoản AI/).waitFor();
  await check(p, "s-anew");
  await p.keyboard.press("Escape");
  await ends.waitFor({ state: "detached" });
  assert(left(room) > 0);
  await p.getByRole("switch", { name: "Xóa cả các dự án" }).click();
  await button(p, "Xóa sạch").click();
  await ends.getByText(/Mọi dự án cũng mất khỏi danh sách/).waitFor();
  await ends.getByRole("button", { name: "Xóa sạch" }).click();
  await toast(p, "Đã xóa sạch trên VPS. Các máy đang mở sẽ xóa trong ít phút.");
  assert.equal(left(room), 0);
  for (let i = 0; i < 3; i++) await pc.sync();
  assert.equal(left(pc), 0);
  assert.deepEqual([room.projects(), pc.projects()], [["Cá nhân"], ["Cá nhân"]]);
  await p.goto(site.url + "/");
  await p.reload();
  await p.getByText("Chưa có ghi nhớ").waitFor();
  await check(p, "empty-again");
  console.log("PASS · starting anew empties the VPS and the PC");
  return p;
}
async function others(act, p) {
  const ticket = secret();
  // An invitation needs the second step of the owner. That way has tests of its own.
  site.sql("INSERT INTO users(email,role,team,ticket,expiry,salt) SELECT ?,'member',team,?,?,? FROM users LIMIT 1", member, digest(ticket), Date.now() + 3600000, secret());
  const theirs = await account(member, ticket), here = await machine(theirs, "Máy của thành viên");
  await theirs("hub", { data: { op: "project", project: "Việc riêng" } });
  await theirs("hub", { data: { op: "note", project: "Việc riêng", text: "Ghi nhớ của thành viên" } });
  await theirs("hub", { data: { op: "sync" } });
  await here.sync();
  assert(here.projects().includes("Việc riêng"));
  const m = (seen = await who.open());
  await login(m, pass, member);
  await click(m, "Cài đặt");
  await section(m, "Dung lượng");
  await m.getByRole("progressbar", { name: "Đã dùng" }).waitFor();
  await m.getByText(/ trên 2 GB/).waitFor();
  assert.equal(await m.getByRole("navigation", { name: "Các mục cài đặt" }).getByRole("button", { name: "Thành viên" }).count(), 0);
  await check(m, "member-storage");
  seen = p;
  site.sql("UPDATE users SET otp=? WHERE email=?", "invented", admin);
  await p.goto(site.url + "/#settings/members");
  await p.reload();
  await p.getByText(/đang dùng .* trên 2 GB/).waitFor();
  await check(p, "members");
  // All a member has goes on one yes of the owner. The account stays.
  const menu = p.getByRole("button", { name: "Tùy chọn · " + member }), sure = dialog(p, "Xóa hết dữ liệu của " + member + "?");
  await menu.click();
  await p.getByRole("menuitem", { name: "Xóa dữ liệu" }).click();
  await sure.getByText(/Tài khoản, mã nguồn và đăng nhập AI vẫn giữ nguyên/).waitFor();
  await check(p, "members-empty");
  await p.keyboard.press("Escape");
  await sure.waitFor({ state: "detached" });
  assert((await theirs("hub", { data: { op: "view", project: "Việc riêng" } })).projects.includes("Việc riêng"));
  await menu.click();
  await p.getByRole("menuitem", { name: "Xóa dữ liệu" }).click();
  await sure.getByRole("button", { name: "Xóa dữ liệu" }).click();
  await toast(p, "Đã xóa dữ liệu.");
  const v = await theirs("hub", { data: { op: "view", project: "Việc riêng" } });
  assert.deepEqual([v.projects, v.notes], [["Cá nhân"], []]);
  for (let i = 0; i < 3; i++) await here.sync();
  assert.deepEqual([here.projects(), here.log.all.filter((e) => e.type !== "project" && e.kind !== "delete")], [["Cá nhân"], []]);
  // The member is still signed in and goes on.
  await theirs("hub", { data: { op: "note", project: "Cá nhân", text: "Bắt đầu lại" } });
  console.log("PASS · a member has 2 GB, the owner sees how much is used and can empty it");
}
try {
  const act = await account(admin, site.invitation.split("=")[1]), p = await owner(act);
  await others(act, p);
  who.clean();
} catch (e) {
  // What stood there when it went wrong.
  if (process.env.HUB_FAIL) await seen?.screenshot({ path: process.env.HUB_FAIL });
  throw e;
} finally {
  for (const h of hubs) {
    clearInterval(h.beat);
    clearInterval(h.poll); clearInterval(h.heartbeat); clearTimeout(h.timer); clearTimeout(h.debounce);
    h.connector.desk.close();
    await h.log.syncing;
    h.log.db.close();
  }
  await end();
  await site.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 14 });
}
