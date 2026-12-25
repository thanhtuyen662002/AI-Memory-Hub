// The Windows program used as the website: sign in an AI on this PC, talk with
// it, let it change a file, take that back, and find it all on the laptop. Then
// the switch for AI programs that are opened directly. Two real Hubs, played AIs.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createWebServer } from "../agent/web.mjs";
import { deskBox } from "../agent/desk-box.mjs";
import { execute, testArgs, testReport } from "../server/sandbox.mjs";
import { edge, tidy } from "./merge-fixture.mjs";
import { start, world } from "./pair-world.mjs";
import { dearer, edits, files, person, until } from "./run-world.mjs";
import { choose, settledColors } from "./ui.mjs";

const { browser, end } = await edge();
const last = [], servers = [], issues = [], pages = {};
const w = await world({ after: (f) => last.push(f) });
const project = "Quán Mây", menu = project + "/menu.mjs";

async function open(name) {
  const m = w.machine(name), { hub } = m, { desk } = hub.connector;
  hub.token = randomBytes(32).toString("hex");
  hub.connector.cfg.name = name === "pc" ? "MÁY-BÀN" : "LAPTOP";
  const gate = {
    checked: true, email: "chu@example.test", valid: () => true,
    api: (_, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ member: true, email: gate.email, locked: false, companion: true }));
    },
  };
  // No AI program starts. A sign-in shows an address and a code, as Codex does.
  desk.live = false;
  desk.launch = ({ params, work, home }) => params[0] === "app-server" && pages[name]?.signing ? deskBox({ id: "codex", home, work, params: [join(import.meta.dirname, "codex-login.mjs"), "4000"] }, spawn, () => process.execPath) : spawn(process.execPath, ["-e", params[0] === "login"
    ? 'console.log("Open https://auth.openai.com/codex/device and enter ABCD-12345"); setTimeout(() => process.exit(0), 2500)' : "process.exit(1)"], { cwd: work, windowsHide: true });
  desk.perform = async (opts, seat, prompt) => {
    if (opts.id !== "test") return { text: edits(prompt) };
    const { code, out } = await execute(deskBox({ ...opts, params: testArgs }));
    return testReport(out, code);
  };
  const server = createWebServer(hub, gate, hub.call, async () => ({ at: Date.now(), sources: {} }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  servers.push(server);
  hub.origin = "http://127.0.0.1:" + server.address().port;
  const p = (pages[name] = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" })).newPage());
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => issues.push(e.message));
  const button = (name, where = p) => where.getByRole("button", { name, exact: typeof name === "string" }).first();
  return Object.assign(m, { p, button, visit: () => p.goto(hub.origin + "/#unlock/" + hub.token), say: async (text) => {
    await p.getByRole("textbox", { name: "Tin nhắn" }).fill(text);
    await p.keyboard.press("Enter");
  } });
}
try {
  const pc = await open("pc"), laptop = await open("laptop");
  await pc.hub.dispatch({ op: "project", project });
  await start(pc);
  await start(laptop);
  for (const f of files) pc.put(project + "/" + f.path, f.text);
  await pc.go(2);
  await laptop.go(2);
  await pc.visit();
  const { p, button } = pc;
  // The way in is the main button of the first page.
  await button("Trò chuyện với AI trên máy này").click();
  await choose(p, "Dự án", project);
  await p.evaluate(() => (location.hash = "#settings/accounts"));
  const settings = p.getByRole("dialog").first();
  await settings.getByRole("heading", { name: "Tài khoản AI trên máy này" }).waitFor();
  await settings.getByText("AI chạy ngay trên máy").waitFor();
  await tidy(p, "desk-accounts-empty");
  await p.evaluate(() => { window.opened = []; window.open = (url) => window.opened.push(url); });
  p.signing = true;
  await button(/^Codex/, settings).click();
  await button("Mở trang ChatGPT").click();
  await p.getByText("Cửa sổ này tự hoàn tất").waitFor();
  assert.deepEqual((await p.evaluate(() => window.opened)).map((u) => new URL(u).host), ["auth.openai.com"]);
  await tidy(p, "desk-browser");
  await p.getByRole("textbox", { name: "Tên gọi" }).fill("Mây");
  await button("Xong").click();
  p.signing = false;
  // A second account of the same AI, with the code instead.
  await button("Kết nối tài khoản", settings).click();
  await p.getByRole("dialog").last().getByRole("button", { name: /^Codex/ }).click();
  await button("Cách khác").click();
  await p.getByText("Cho ChatGPT Business").waitFor();
  await tidy(p, "desk-ways");
  await button(/^Mã đăng nhập/).click();
  await p.getByText("ABCD-12345").waitFor();
  await tidy(p, "desk-sign-in");
  await p.getByRole("textbox", { name: "Tên gọi" }).fill("Nắng");
  await button("Xong").click();
  await settings.getByText("Đăng nhập chỉ nằm ở máy này.").waitFor();
  assert.equal((await laptop.act("state", {}, project)).profiles.length, 0, "a sign-in left the PC");
  // The laptop knows their names, and one press signs in there.
  await pc.hub.connector.roster();
  const l = laptop.p;
  await laptop.visit();
  await laptop.button("Trò chuyện với AI trên máy này").click();
  await choose(l, "Dự án", project);
  await l.evaluate(() => { window.open = () => {}; location.hash = "#settings/accounts"; });
  const missing = l.getByRole("list", { name: "Tài khoản chưa đăng nhập trên máy này" });
  await missing.getByText("Codex · Có trên MÁY-BÀN").first().waitFor();
  await tidy(l, "desk-accounts-elsewhere");
  l.signing = true;
  await laptop.button("Đăng nhập Mây").click();
  await l.getByText("Đăng nhập đúng tài khoản ChatGPT").waitFor();
  await tidy(l, "desk-sign-in-elsewhere");
  await l.getByText("Đã đăng nhập Mây.").waitFor();
  await missing.getByText("Mây").waitFor({ state: "detached" });
  l.signing = false;
  assert.deepEqual((await laptop.act("state", {}, project)).profiles.map((p) => [p.name, p.state]), [["Mây", "ready"]]);
  await button("Tùy chọn cho Mây").click();
  await p.getByRole("menuitem", { name: "Gỡ khỏi máy này" }).waitFor();
  await p.keyboard.press("Escape");
  await p.getByRole("menuitem").first().waitFor({ state: "detached" });
  // It says who is signed in, on this PC alone.
  const { root } = pc.hub.connector.desk.scope(pc.hub.member), [first] = pc.hub.connector.desk.scope(pc.hub.member).load("profiles", []);
  await settings.getByText("Chưa biết email, AI này chưa ghi lại").first().waitFor();
  mkdirSync(join(root, first.id, ".codex"), { recursive: true });
  writeFileSync(join(root, first.id, ".codex/auth.json"), JSON.stringify({ tokens: { id_token: "e30." + Buffer.from(JSON.stringify({ email: "nguoi.dung.co.ten.rat.dai.de.thu@congty-vi-du.example" })).toString("base64url") + ".x" } }));
  pc.hub.connector.desk.signedAs.clear();
  await settings.getByText("nguoi.dung.co.ten.rat.dai.de.thu@congty-vi-du.example").waitFor({ timeout: 30000 });
  assert(!JSON.stringify(await laptop.act("state", {}, project)).includes("congty-vi-du"));
  await tidy(p, "desk-accounts");
  // Another AI looks at what the first one wrote.
  const s = pc.hub.connector.desk.scope(pc.hub.member);
  s.save("profiles", [...s.load("profiles", []), person("Bơ", "antigravity")]);
  await p.evaluate(() => (location.hash = "#settings/files"));
  await settings.getByRole("heading", { name: "Tệp của dự án" }).waitFor();
  assert.equal(await settings.getByText(/Quyền AI trên máy này|Bật chạy lệnh an toàn/).count(), 0);
  await tidy(p, "desk-files");
  await p.keyboard.press("Escape");
  await settings.waitFor({ state: "detached" });
  console.log("PASS · the main button leads to the room, an AI is signed in on this PC only");

  assert.equal(await p.getByText("Chỉ đọc và đề xuất", { exact:true }).count(), 0);
  const note = "Giá mới 30 nghìn";
  await p.locator('.composer input[type="file"]').setInputFiles({name:"ghi chú.txt", mimeType:"text/plain", buffer:Buffer.from(note)});
  await p.locator(".composer .chip").getByText("ghi chú.txt").waitFor();
  await pc.say("Tăng giá cà phê lên 30 nghìn");
  await button(/^Duyệt/).waitFor();
  assert.equal(pc.get(menu), files[0].text);
  await button("ghi chú.txt").click();
  const viewer = p.getByRole("dialog").last();
  assert.equal(await viewer.locator("pre").textContent(), note);
  const [download] = await Promise.all([p.waitForEvent("download"), button("Tải xuống", viewer).click()]);
  assert.equal(readFileSync(await download.path(), "utf8"), note);
  await p.keyboard.press("Escape");
  await viewer.waitFor({state:"detached"});
  await tidy(p, "desk-plan");
  await button(/^Duyệt/).click();
  await p.getByText(/Đã lưu 1 tệp/).first().waitFor();
  assert.equal(pc.get(menu), dearer);
  assert.equal(await p.getByText("VPS").count(), 0, "a page about this PC speaks of the VPS");
  await tidy(p, "desk-done");
  await until(async () => (await w.cloud("menu.mjs", project)) === dearer, "the new file on the VPS");
  await laptop.go(2);
  assert.equal(laptop.get(menu), dearer);
  console.log("PASS · a plan approved on the PC changes the folder there and on the laptop");

  // The laptop shows the same conversation. What the PC did is undone on the PC.
  await laptop.p.keyboard.press("Escape");
  await laptop.p.getByRole("dialog").first().waitFor({ state: "detached" });
  await laptop.p.getByRole("navigation", { name: "Các cuộc trò chuyện" }).getByRole("button", { name: /Tăng giá cà phê/ }).first().click();
  await laptop.p.getByText(/Đã lưu 1 tệp/).first().waitFor();
  await laptop.button(/^Hoàn tác/).click();
  await laptop.button("Hoàn tác", laptop.p.getByRole("dialog")).click();
  await laptop.p.getByText(/Lượt này chạy trên MÁY-BÀN/).first().waitFor();
  assert.equal(laptop.get(menu), dearer);
  await button(/^Hoàn tác/).click();
  await button("Hoàn tác", p.getByRole("dialog")).click();
  await until(() => pc.get(menu) === files[0].text, "the old file");
  console.log("PASS · the laptop has the conversation, and names the PC that can undo it");

  // The AI programs that are opened directly.
  mkdirSync(join(laptop.home, ".codex"));
  mkdirSync(join(laptop.home, ".claude"));
  writeFileSync(join(laptop.home, ".claude", "CLAUDE.md"), "Của tôi\n");
  await laptop.p.evaluate(() => (location.hash = "#home"));
  const share = laptop.p.getByRole("switch", { name: "Cho AI mở trực tiếp đọc bộ nhớ chung" });
  await share.waitFor();
  assert.equal(await share.isChecked(), false);
  await tidy(laptop.p, "desk-home");
  await share.click();
  await laptop.p.getByText(/^Mở Codex và Claude Code trong thư mục dự án nào/).waitFor();
  assert.match(laptop.get(project + "/.hub/MEMORY.md"), /Tăng giá cà phê/);
  assert.match(readFileSync(join(laptop.home, ".claude", "CLAUDE.md"), "utf8"), /^Của tôi\n\n<!-- AI Memory Hub/);
  await tidy(laptop.p, "desk-home-on");
  await share.click();
  await laptop.p.getByText(/^Khi bạn mở Codex và Claude Code trong thư mục dự án/).waitFor();
  assert.ok(!existsSync(laptop.file(project + "/.hub")));
  assert.equal(readFileSync(join(laptop.home, ".claude", "CLAUDE.md"), "utf8"), "Của tôi\n");
  console.log("PASS · one switch gives the shared memory to the AI programs, and takes it away again");

  // A second Google account beside the first one. Windows itself keeps only one.
  const local = process.env.LOCALAPPDATA, bin = join(pc.home, "local", "agy", "bin"), { desk } = pc.hub.connector, { launch } = desk, played = [];
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, "agy.exe"), "");
  process.env.LOCALAPPDATA = join(pc.home, "local");
  desk.launch = (opts) => {
    if (opts.id !== "antigravity") return launch(opts);
    played.push([opts.params[0], !!opts.apart]);
    return spawn(process.execPath, ["-e", opts.params[0] === "login"
      ? 'console.log("https://accounts.google.com/o/oauth2/auth?x=1"); process.stdin.once("data", () => process.exit(0))' : "process.exit(1)"], { cwd: opts.work, windowsHide: true });
  };
  await p.evaluate(() => (location.hash = "#settings/accounts"));
  await button("Kết nối tài khoản", settings).click();
  await p.getByRole("dialog").last().getByRole("button", { name: /^Antigravity/ }).click();
  await button("Mở trang Google").click();
  await tidy(p, "desk-google");
  await p.getByLabel("Mã từ Google").fill("4/invented");
  await button("Hoàn tất đăng nhập").click();
  await p.getByRole("textbox", { name: "Tên gọi" }).fill("Mochi");
  await button("Xong").click();
  await settings.getByText("Mochi").first().waitFor();
  assert.deepEqual((await pc.act("state", {}, project)).profiles.filter((x) => x.agent === "antigravity").map((x) => [x.name, x.state, !!x.apart]), [["Bơ", "ready", false], ["Mochi", "ready", true]]);
  assert.ok(played.some(([what]) => what === "login") && played.every(([what, apart]) => what === "usage" || apart), "a sign-in would replace the one of Windows");
  await tidy(p, "desk-two-google");
  // What goes away is said for each of them.
  for (const [name, says] of [["Mochi", /Phiên đăng nhập trên máy này bị xóa/], ["Bơ", /Antigravity trên máy vẫn đăng nhập/]]) {
    await button("Tùy chọn cho " + name).click();
    await p.getByRole("menuitem", { name: "Gỡ khỏi máy này" }).click();
    await p.getByText(says).waitFor();
    await button("Hủy", p.getByRole("dialog").last()).click();
    await p.getByText(says).waitFor({ state: "detached" });
  }
  process.env.LOCALAPPDATA = local;
  console.log("PASS · a second Antigravity signs in beside the one Windows keeps");
  pc.put(project+"/.gitignore","tmp");
  await p.evaluate(()=>location.hash="#settings/sync");
  await button("Xem tệp trên máy").click();
  await p.getByText(/\.gitignore · Chỉ có trên máy này/).first().waitFor();
  await tidy(p,"catalog");
  console.log("PASS · local inventory, both themes and widths");
  await p.keyboard.press("Escape");
  await settings.waitFor({state:"detached"});
  // The dot of the connection sends out a ring, again and again, and none without motion.
  const wave=()=>p.locator(".dot").first().evaluate(e=>{e.className="dot warn";const s=getComputedStyle(e,"::after");return [s.animationName,s.animationIterationCount,s.opacity];});
  await p.emulateMedia({reducedMotion:"no-preference"});
  assert.deepEqual((await wave()).slice(0,2),["ripple","infinite"]);
  if(process.env.HUB_SHOTS)for(const n of [1,2,3]){await p.waitForTimeout(250);const b=await p.locator(".dot").first().boundingBox();await p.screenshot({path:join(process.env.HUB_SHOTS,"dot-"+n+".png"),clip:{x:b.x-40,y:b.y-16,width:64,height:40}});}
  await p.emulateMedia({reducedMotion:"reduce"});
  await p.waitForTimeout(100);
  assert.deepEqual((await wave()).slice(1),["1","0"]);
  // One ring around the message box, none around the text in it.
  const ring=()=>p.locator(".composer").evaluate(e=>{const c=getComputedStyle(e),t=getComputedStyle(e.querySelector("textarea"));return [c.borderColor,c.boxShadow!=="none",t.outlineStyle,t.boxShadow];});
  await p.getByRole("textbox",{name:"Tin nhắn"}).evaluate(e=>e.blur());
  await settledColors(p);
  const calm=await ring();
  await p.getByRole("textbox",{name:"Tin nhắn"}).focus();
  await p.waitForFunction(()=>document.activeElement?.matches(".composer textarea"));
  await settledColors(p);
  const lit=await ring();
  assert.notEqual(lit[0],calm[0]);
  assert.deepEqual([calm[1],...lit.slice(1)],[false,true,"none","none"]);
  if(process.env.HUB_SHOTS)await p.locator(".composer").screenshot({path:join(process.env.HUB_SHOTS,"composer.png")});
  const attach=p.locator('.composer input[type="file"]');
  await attach.setInputFiles(["giá.csv","menu.txt",...Array.from({length:8},(_,i)=>"thêm-"+i+".txt")].map(name=>({name,mimeType:"text/plain",buffer:Buffer.from("giá,bánh")})));
  await button("Bỏ giá.csv").waitFor();
  await tidy(p,"uploads");
  await button("Bỏ giá.csv").press("Enter");
  await button("Bỏ menu.txt").press("Enter");
  for(let i=0;i<8;i++)await button("Bỏ thêm-"+i+".txt").press("Enter");
  console.log("PASS · multi-file picker and removal by keyboard");
  await p.getByRole("textbox",{name:"Tin nhắn"}).evaluate(async box=>{
    const canvas=document.createElement("canvas"),clip=new DataTransfer();
    canvas.width=20;canvas.height=10;
    const b=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
    clip.items.add(new File([b],"mẫu.png",{type:"image/png"}));
    box.dispatchEvent(new ClipboardEvent("paste",{bubbles:true,cancelable:true,clipboardData:clip}));
  });
  await p.waitForFunction(()=>document.querySelector('.chip img')?.naturalWidth>0,undefined,{timeout:4000});
  await button("Bỏ mẫu.png").press("Enter");
  assert.deepEqual(issues, []);
  // What takes room on this PC, and what of it can go.
  const { storage, dir: ai } = pc.hub.connector.desk;
  pc.hub.inbox.home = join(w.dir, "home-of-windows");
  const put = (path, size) => (mkdirSync(join(path, ".."), { recursive: true }), writeFileSync(path, "x".repeat(size)));
  const [seat] = pc.hub.connector.desk.scope(pc.hub.member).load("profiles", []), talk = join(ai, seat.id, ".codex/sessions/2026/12/25/a.jsonl");
  put(talk, 3000000);
  put(join(ai, "copy-" + storage.projects().find((x) => x.name === project).id, "big.txt"), 5000000);
  put(join(pc.hub.inbox.home, ".claude/projects/a.jsonl"), 9000000);
  storage.data = null;
  await p.evaluate(() => (location.hash = "#settings/disk"));
  await settings.getByRole("heading", { name: /^Hub đang dùng/ }).waitFor();
  await settings.getByText(project + " 4,8 MB").waitFor();
  await settings.getByRole("list", { name: "AI cài riêng trên Windows" }).getByText("8,6 MB").waitFor();
  await tidy(p, "desk-storage");
  await button("Dọn phiên cũ của AI", settings).click();
  await p.getByRole("dialog", { name: "Xóa phiên cũ của các AI trong Hub?" }).waitFor();
  await tidy(p, "desk-storage-ask");
  await p.keyboard.press("Escape");
  assert(existsSync(talk), "nothing goes without a yes");
  await button("Dọn phiên cũ của AI", settings).click();
  await p.getByRole("dialog", { name: "Xóa phiên cũ của các AI trong Hub?" }).getByRole("button", { name: "Xóa" }).click();
  await p.getByText("Đã xóa phiên cũ.").waitFor();
  await button("Dọn phiên cũ của AI", settings).waitFor({ state: "detached" });
  assert(!existsSync(talk));
  // Programs that ask an AI by themselves are not recorded, unless the owner wants it.
  await p.evaluate(() => (location.hash = "#settings/sources"));
  const wide = settings.getByRole("switch", { name: "Lưu cả phiên tự động và phiên ngoài dự án" });
  await wide.waitFor();
  assert.equal(await wide.isChecked(), false);
  await tidy(p, "desk-sources");
  await wide.click();
  await settings.getByText(/làm bộ nhớ đầy nhanh/).waitFor();
  assert.equal(pc.hub.inbox.settings.codex.wide, true);
  await wide.click();
  await settings.getByText(/Đang bỏ qua phiên do chương trình khác/).waitFor();
  console.log("PASS · the owner sees what takes room on the PC and tidies it, and chooses what is recorded");

  // The task card of a long piece of work, and the way on from another machine.
  const { hub } = pc, long = crypto.randomUUID(), ask = crypto.randomUUID(), run = ask;
  const card = { goal: "Làm trang đặt món cho quán", decided: ["Giá tính theo nghìn đồng"], done: ["Vẽ khung trang", "Thêm bảng giá"], left: ["Nút đặt món", "Trang cảm ơn"], files: ["menu.mjs"], check: "Chạy node --test", checked: "2 bài đạt" };
  hub.log.addAll([
    [long, { project, type: "user", source: "Bạn", alias: "Bạn", text: "Làm trang đặt món", title: "Trang đặt món" }, { id: ask }],
    [long, { project, run, type: "answer", source: "codex", alias: "Mây", reported: "gpt-6", text: "Đã thêm bảng giá.", conclusion: true, card }],
    [long, { project, run, type: "test", source: "test", alias: "Kiểm thử", ok: true, text: "2 bài đạt" }],
    [long, { project, run, type: "finish", state: "done", pc: "MÁY-BÀN", saved: ["menu.mjs", "trang/đặt-món.html"], text: "Đã lưu 2 tệp, kiểm thử đạt.", trace: { folder: "D:\\Quán Mây", commit: "4f2a".repeat(10), sessions: [{ agent: "codex", id: crypto.randomUUID() }] } }],
    [crypto.randomUUID(), { project, type: "digest", chat: crypto.randomUUID(), through: 1, machine: "LAPTOP", source: "Hub", title: "Sổ khách quen", text: "Còn lại: nhập số điện thoại.", card: { goal: "Sổ khách quen", done: ["Tạo bảng"], left: ["Nhập số điện thoại"] } }],
  ]);
  await p.evaluate((id) => (location.hash = "#work/" + id), long);
  await settings.waitFor({ state: "detached" });
  await p.getByText("Đã lưu 2 tệp", { exact: true }).waitFor();
  await p.getByRole("button", { name: "Xem lịch sử của trang/đặt-món.html" }).click();
  const origin = p.getByRole("dialog", { name: "Lịch sử của tệp" });
  await origin.getByText("Kiểm thử đạt").waitFor();
  await origin.getByText("Chi tiết của lượt").click();
  await origin.getByText("D:\\Quán Mây").waitFor();
  await origin.getByText(/Mây \(gpt-6\)/).waitFor();
  await tidy(p, "desk-origin");
  await p.keyboard.press("Escape");
  await origin.waitFor({ state: "detached" });
  const shelf = p.getByRole("complementary").last();
  if (!(await p.getByText(/^Thẻ việc · xong 2, còn 2/).first().isVisible().catch(() => false))) await p.getByRole("button", { name: /^(?:Mở )?[Gg]hi nhớ/ }).first().click();
  await p.getByText(/^Thẻ việc · xong 2, còn 2/).first().click();
  await p.getByText("Nút đặt món").waitFor();
  await tidy(p, "desk-card");
  // As on the real website, which only keeps the memory.
  hub.memoryOnly = true;
  hub.ping();
  await p.getByText(/^Việc đã làm trên máy khác/).click();
  await button("Tùy chọn · Sổ khách quen").click();
  await p.getByRole("menuitem", { name: "Làm tiếp ở máy này" }).click();
  await p.waitForFunction((id) => location.hash.startsWith("#work/") && !location.hash.includes(id), long);
  await p.getByText(/^Thẻ việc · xong 1, còn 1/).first().waitFor();
  await p.getByText(/^Việc này làm tiếp từ LAPTOP/).waitFor();
  assert.equal(await p.getByText("Cách làm", { exact: true }).count(), 0);
  await tidy(p, "desk-carried");
  // All files AIs changed, from the settings back to the conversation.
  await p.evaluate(() => (location.hash = "#settings/files"));
  await settings.getByRole("list", { name: "Tệp AI đã sửa" }).getByRole("button", { name: /trang\/đặt-món\.html/ }).click();
  await tidy(p, "desk-edited");
  await p.getByRole("dialog", { name: "Lịch sử của tệp" }).getByRole("button", { name: "Mở cuộc trò chuyện" }).click();
  await p.waitForFunction((id) => location.hash === "#work/" + id, long);
  await p.getByText("Đã thêm bảng giá.").first().waitFor();
  assert.deepEqual(issues, []);
  console.log("PASS · the task card, going on with work of another machine, and where a file came from");
} catch (e) {
  console.log(e.stack, issues);
  for (const [name, p] of Object.entries(pages)) {
    console.log("--- " + name + "\n" + (await p.evaluate(() => location.hash + "\n" + document.body.innerText).catch(() => "")).slice(0, 1800));
    if (process.env.HUB_SHOTS) await p.screenshot({ path: join(process.env.HUB_SHOTS, "failed-" + name + ".png") }).catch(() => {});
  }
  throw e;
} finally {
  await end();
  for (const s of servers) (s.closeAllConnections(), s.close());
  for (const f of last) await f();
}
process.exit();
