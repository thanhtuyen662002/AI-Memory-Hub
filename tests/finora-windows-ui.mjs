// The packed Windows program from its first page to the end of its connection,
// against the real website on this machine. The fixture replaces the way out,
// the browser and other programs, so no AI starts and nothing is reached.
// Windows packages: node tests/finora-windows-ui.mjs connect | stay | update | move | names | upgrade [releases] [stay | update | names] | package
// Start it from PowerShell: the tar of Git Bash knows no ZIP files.
import { pdf } from "./document-fixture.mjs";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { once } from "node:events";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { createVault, derive } from "../enterprise/crypto.mjs";
import { web } from "../enterprise/http.mjs";
import { rooms } from "../enterprise/rooms.mjs";
import { createPortal, digest } from "../enterprise/service.mjs";
import { Engine } from "../server/engine.mjs";
import { saveSession } from "../agent/keep.mjs";
import { seal, sha } from "../agent/update.mjs";
import { edge, tidy } from "./merge-fixture.mjs";
import { fits } from "./ui.mjs";
import { windows } from "./windows-fixture.mjs";

const dir = mkdtempSync(join(tmpdir(), "finora-ui-")),
  origin = "http://127.0.0.1",
  email = "worker@example.test",
  password = "test-only password",
  run = promisify(execFile),
  zip = join(dir, "Hub.zip");
const until = async (what, found, attempts = 150) => {
  for (let i = 0; !(await found()); i++) {
    assert.ok(i < attempts, "never: " + what);
    await delay(200);
  }
};
// Packed as for a release, but not over the package that lies in .local.
const packed = run("pwsh.exe", ["-NoProfile", "-File", join("ops", "Package-Windows.ps1"), "-Out", zip], { windowsHide: true });
packed.catch(() => {});
const { browser, end } = process.argv[2] === "package" ? { end: async () => {} } : await edge(),
  open = [];

// A website of its own with one signed-in account, and a PC with the package.
async function pc(name, initial = zip) {
  const base = join(dir, name + "-" + open.length);
  mkdirSync(base);
  const engine = new Engine(base, randomBytes(32).toString("hex"), async () => {
    throw Error("No AI in this test.");
  });
  const portal = createPortal(base, randomBytes(32), (d, k, db) =>
    rooms(d, k, db, async (actor, a) => {
      try {
        return Response.json(await engine.handle(actor, a));
      } catch (e) {
        return Response.json({ error: e.message }, { status: 400 });
      }
    }, undefined, undefined, undefined, { memoryOnly: true }),
  );
  // A folder of its own, so that a part can publish a package there.
  const site = join(base, "site");
  cpSync((process.env.HUB_OUT || ".local/enterprise") + "/public", site, { recursive: true });
  // Without it the search by meaning would go on to fetch its model from the real source.
  rmSync(join(site, "Hub-Tim-Y.zip"), { force: true });
  const server = web(portal, site, origin);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const w = await windows(),
    errors = [];
  const t = { name, w, errors, site };
  open.push(t);
  t.close = async () => {
    await w.end();
    server.closeAllConnections();
    server.close();
    portal.close();
  };
  // Hands a request on to that website, which only knows its own address. A page
  // has an origin, a program has none.
  async function pass(path, method, headers, body) {
    const kept = Object.entries(headers).filter(([k]) => !/^:|^(?:host|origin|content-length|accept-encoding|connection|transfer-encoding)$/.test(k));
    const call = request({ host: "127.0.0.1", port: server.address().port, path, method, headers: { ...Object.fromEntries(kept), host: "127.0.0.1", ...(headers.origin && { origin }) } });
    call.end(body);
    const [res] = await once(call, "response"),
      parts = [];
    for await (const b of res) parts.push(b);
    return { status: res.statusCode, headers: { ...res.headers }, body: Buffer.concat(parts) };
  }
  w.site.answer = async (a, headers) => {
    const r = await pass("/device", "POST", headers, JSON.stringify(a));
    return [r.status, r.headers["content-type"].includes("json") ? JSON.parse(r.body) : r.body];
  };
  const ctx = { ip: "127.0.0.1", setCookie(value) { this.cookie = value; } };
  t.device = (a) => portal.device(a, { ip: "127.0.0.1", setCookie() {} });
  t.act = (op, args) => portal.act({ op, ...args }, ctx);
  t.hub = (data) => t.act("hub", { data });
  // The website has the projects and the machines. It has no file.
  t.projects = async () => (await t.hub({ op: "view", project: "Cá nhân" })).projects;
  t.live = async () => !!(await t.hub({ op: "hybrid", action: "state", project: "Cá nhân" })).devices?.some((d) => Date.now() - d.at < 15000);
  t.files = async () => (await t.hub({ op: "hybrid", action: "download", project: "Dự án mới" })).files;
  const ticket = randomBytes(32).toString("hex");
  portal.bootstrap(email, digest(ticket));
  const { salt } = await t.act("invitation", { ticket }),
    { proof, wrap } = await derive(password, salt, email);
  ctx.sid = (await t.act("activate", { ticket, email, proof, ...(await createVault(wrap, email)) })).sid;
  await t.hub({ op: "sync" });

  t.unpack = async (to, archive = zip) => {
    await packed;
    mkdirSync(join(w.dir, to));
    await run(join(process.env.SystemRoot, "System32", "tar.exe"), ["-xf", archive], { cwd: join(w.dir, to), windowsHide: true });
    return join(w.dir, to);
  };
  t.pack = await t.unpack("Hub của tôi", initial);
  w.root = pathToFileURL(t.pack + "/");

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const p = (t.p = await context.newPage());
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => errors.push(e.message));
  await context.route("https://memory.finora.io.vn/**", async (r) => {
    const q = r.request(),
      { status, headers, body } = await pass(new URL(q.url()).pathname, q.method(), await q.allHeaders(), q.postData() || undefined);
    // The cookie arrives as a list, and the transfer is already complete.
    if (headers["set-cookie"]) headers["set-cookie"] = headers["set-cookie"].join("\n");
    delete headers["transfer-encoding"];
    await r.fulfill({ status, headers, body });
  });
  t.button = (name, where = p) => where.getByRole("button", { name, exact: true }).last();
  t.click = (name, where) => t.button(name, where).click();
  t.box = p.getByLabel("Thư mục dự án", { exact: true });
  // A release from before had other words for the same folder.
  t.pick = async (folder) => {
    await p.getByLabel(/^Thư mục (?:dự án|đồng bộ)$/).fill(folder);
    await p.getByRole("button", { name: /^(?:Dùng thư mục này|Đồng bộ)$/ }).click();
  };
  t.settled = (folder) => p.getByText(folder, { exact: true }).first().waitFor({ timeout: 30000 });
  // Saved a while ago. A file from this very moment waits two seconds.
  t.write = (file, text) => {
    writeFileSync(file, text);
    const before = new Date(Date.now() - 60000);
    utimesSync(file, before, before);
  };
  return t;
}

// The first connection, one folder, and what can go wrong on this PC.
async function connect() {
  const { w, p, pack, box, button, click, settled, write, projects, files, errors, hub } = await pc("connect");
  const program = w.boot();
  await p.goto(await program.next());
  // A folder with files in it goes nowhere.
  assert.equal(await box.inputValue(), join(w.dir, "Finora"));
  await box.fill(join(pack, "agent"));
  await click("Kết nối máy này");
  await p.getByText(/Thư mục này đã có tệp/).waitFor();
  assert.equal(w.seen.length, 0);

  // A path as Windows copies it, one sign-in and one yes on the website.
  const folder = join(w.dir, "Đồng bộ của tôi");
  await box.fill('"' + folder + '"');
  await click("Kết nối máy này");
  await p.getByLabel("Email").fill(email);
  await p.getByLabel("Mật khẩu", { exact: true }).fill(password);
  await click("Đăng nhập");
  await p.getByRole("heading", { name: "Cho phép máy này kết nối?" }).waitFor();
  await p.getByText(email).waitFor();
  assert.ok(!existsSync(w.session));
  await fits(p, "the question on the website");
  await click("Cho phép");
  await settled(folder);
  assert.equal(new URL(p.url()).hash, "#home");
  await tidy(p, "windows-start");
  assert.ok(existsSync(join(folder, "Cá nhân")) && existsSync(w.session) && existsSync(w.atSignIn));
  assert.ok(!w.seen.some((a) => JSON.stringify(a).includes(password)), "the password reached the program");

  // R213 · The packaged companion has its own gate. Use that HTTP route
  // and the actual paired device server, never the personal Hub test gate.
  const access = args => p.evaluate(async input=>{
    const response=await fetch("/hub/account",{method:"POST",headers:{"Content-Type":"application/json","X-Hub-Session":localStorage.getItem("hub-session")},body:JSON.stringify(input)});
    return {status:response.status,data:await response.json()};
  },args);
  const challenge=await access({op:"projectChallenge"});
  assert.equal(challenge.status,200);
  const {proof}=await derive(password,challenge.data.salt,email);
  const base={op:"projectAccess",project:"Cá nhân",folder:join(folder,"Cá nhân"),device:challenge.data.device};
  for(const level of ["read","draft"])assert.equal((await access({...base,level})).data.level,level);
  const direct={...base,level:"full",warning:true,profile:"missing"};
  assert.match((await access({...direct,proof:"0".repeat(64)})).data.error,/Mật khẩu/);
  assert.match((await access({...direct,proof})).data.error,/tài khoản đăng nhập/);
  assert.match((await access({...base,op:"undoDirect",confirmed:true})).data.error,/Không có mốc/);
  assert.ok(!w.seen.some(a=>JSON.stringify(a).includes(password)));
  const ext={...base,op:"extensions",action:"web",on:true};
  assert.equal((await access({...ext,proof:"0".repeat(64)})).status,400);
  assert.equal((await access({...ext,proof})).data.web,true);
  assert.equal((await access({...ext,on:false})).data.web,false);
  write(join(base.folder,"SKILL.md"),"Trial skill");
  const card=(await access({...ext,action:"inspect",path:"SKILL.md"})).data;
  assert.equal(card.text,"Trial skill");
  assert.equal((await access({...ext,action:"enable",card,proof})).data.items[0].valid,true);
  assert.equal((await access({...ext,action:"disable",path:"SKILL.md"})).data.items.length,0);
  console.log("PASS · K7 actual local gate, wrong proof, approve and disable");
  const database={...base,op:"database",action:"save",confirmed:true,
    connection:{server:"(localdb)\\HubFake",database:"tempdb",auth:"sql",user:"person",password:"fake-test-value",label:"Thử",mask:"Phone"}};
  assert.equal((await access({...database,device:"other"})).status,400);
  const stored=await access(database);
  assert.equal(stored.data.database,"tempdb");
  assert.ok(!JSON.stringify(stored).includes("fake-test-value"));
  assert.equal((await access({...database,action:"remove"})).data.database,undefined);
  console.log("PASS · K5 authenticated local settings, dummy SQL credential never returned, removed with no SQL connection");
  console.log("PASS · K4 real Windows gate, device authentication, wrong proof refused, no CLI launched");

  // A document for this machine alone, read by the packaged program.
  await p.goto(new URL("/#work", p.url()).href);
  await click("Mở Ghi nhớ");
  const shelf = p.getByRole("complementary", { name: "Ghi nhớ" });
  await shelf.getByRole("radio", { name: "Tài liệu" }).click();
  await shelf.getByRole("switch", { name: /^Chỉ giữ trên máy này/ }).click();
  await shelf.locator('input[type="file"]').setInputFiles([{ name: "Lương nội bộ.pdf", mimeType: "", buffer: pdf(["Bảng lương\nBậc một nhận mười triệu.", "Phụ cấp\nĂn trưa ba mươi nghìn."]) }]);
  await shelf.getByText("Chỉ máy này", { exact: true }).waitFor();
  await shelf.getByText(/^2 trang/).waitFor();
  await tidy(p, "windows-documents");
  await shelf.getByLabel("Tìm trong tài liệu").fill("an trua");
  await shelf.getByRole("list", { name: "Chỗ tìm thấy" }).getByRole("button").first().click();
  await p.getByRole("dialog", { name: "Lương nội bộ.pdf" }).getByText(/Ăn trưa ba mươi nghìn/).waitFor();
  await p.keyboard.press("Escape");
  await shelf.getByLabel("Tìm trong tài liệu").fill("");
  assert.ok(!w.seen.some((a) => JSON.stringify(a).includes("Lương nội bộ")), "nothing of it goes to the web");
  // The next one follows the switch of the last.
  assert.equal(await shelf.getByRole("switch", { name: /^Chỉ giữ trên máy này/ }).isChecked(), true);
  await shelf.getByRole("switch", { name: /^Chỉ giữ trên máy này/ }).click();
  await shelf.locator('input[type="file"]').setInputFiles([{ name: "Nội quy.txt", mimeType: "", buffer: Buffer.from("Đi làm đúng giờ") }]);
  await shelf.getByRole("list", { name: "Tài liệu" }).getByText("Nội quy.txt").waitFor();
  await until("the shared one on the website", async () => (await hub({ op: "view", project: "Cá nhân" })).documents.map((d) => d.name).join() === "Nội quy.txt");
  console.log("PASS · documents: one stays on this machine, one goes to the website");

  // A new folder on this PC is a project of the account. Its files stay here.
  mkdirSync(join(folder, "Dự án mới"));
  write(join(folder, "Dự án mới", "a.md"), "từ máy này\n");
  await until("the project on the website", async () => (await projects()).includes("Dự án mới"));
  assert.deepEqual(await files(), []);
  await p.goto(new URL("/#settings/sync", p.url()).href);
  const list = p.getByRole("list", { name: "Dự án trên máy này" });
  await list.getByText("Dự án mới", { exact: true }).waitFor();
  await tidy(p, "windows-folders");
  // One that has its code somewhere else is used where it is, with everything in it.
  const elsewhere = join(w.dir, "Mã nguồn có sẵn");
  mkdirSync(elsewhere);
  write(join(elsewhere, "game.cs"), "class Game {}\n");
  await click("Tùy chọn · Dự án mới");
  await p.getByRole("menuitem", { name: "Chọn thư mục khác" }).click();
  const other = p.getByRole("dialog", { name: "Thư mục của Dự án mới" });
  await other.getByRole("textbox").fill(elsewhere);
  await click("Dùng thư mục này", other);
  await list.getByText(elsewhere, { exact: true }).waitFor();
  assert.equal(readFileSync(join(elsewhere, "game.cs"), "utf8"), "class Game {}\n");
  assert.equal(readFileSync(join(folder, "Dự án mới", "a.md"), "utf8"), "từ máy này\n");
  assert.deepEqual(await files(), []);
  for (const name of ["Đồng bộ ngay", "Tự nhận việc"]) assert.equal(await button(name).count(), 0, name);

  // Typing wins over a box of Windows that is still open behind the page.
  let answer;
  const late = new Promise((ok) => (answer = ok));
  await p.route("**/hub/action", async (r) => {
    if (r.request().postDataJSON()?.action !== "chooseFolder") return r.continue();
    await late;
    await r.fulfill({ json: { folder: "C:\\late" } });
  });
  await click("Tùy chọn của thư mục dự án");
  await p.getByRole("menuitem", { name: "Đổi thư mục" }).click();
  const change = p.getByRole("dialog", { name: "Đổi thư mục dự án" }),
    path = change.getByRole("textbox", { name: "Thư mục dự án" });
  await path.fill(join(w.dir, "missing", "deeper"));
  await click("Dùng thư mục này", change);
  await change.getByText(/Thư mục cha chưa có trên máy/).waitFor();
  await click("Chọn thư mục", change);
  await button("Mở lại hộp chọn", change).waitFor();
  await path.fill("D:\\typed");
  const came = p.waitForResponse((r) => r.request().postData()?.includes("chooseFolder"));
  answer();
  await (await came).finished();
  await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  assert.equal(await path.inputValue(), "D:\\typed");
  await click("Hủy", change);
  await change.waitFor({ state: "detached" });
  await p.unroute("**/hub/action");

  // Opened once more, the same program shows its page. A damaged one says so.
  const again = program.next();
  assert.equal((await w.open()).code, 0);
  assert.equal(new URL(await again).origin, new URL(p.url()).origin);
  assert.equal(program.child.exitCode, null);
  const part = join(pack, "agent", "semantic.mjs");
  renameSync(part, part + ".off");
  const broken = await w.open();
  assert.equal(broken.code, 1);
  assert.match(broken.said, /Chưa mở được Hub Windows/);
  renameSync(part + ".off", part);
  assert.deepEqual(errors, []);
  console.log("PASS · connect: a full folder refused, one yes on the web, one folder, a new project, typing wins, a damaged package named");
}

// A PC that is connected already, until the website ends its connection.
async function stay(initial) {
  const { name, w, p, act, hub, device, unpack, box, pick, settled, write, projects, live, errors } = await pc("stay", initial);
  const home = join(w.dir, "AI-Memory-Hub", "finora"),
    verifier = randomBytes(32).toString("hex"),
    { code } = await hub({ op: "pairWindows", challenge: digest(verifier) });
  mkdirSync(home, { recursive: true });
  saveSession(home, await device({ op: "enroll", code, verifier, name, keep: true }));
  const newer = unpack("newer");
  newer.catch(() => {});
  let program = w.boot();
  await p.goto(await program.next());
  const folder = join(w.dir, "Đồng bộ"),
    note = join(folder, "Dự án mới", "a.md");
  await pick(folder);
  await settled(folder);

  // After a power cut it works again without a page and without a question.
  program.child.kill();
  await program.gone;
  mkdirSync(join(folder, "Dự án mới"), { recursive: true });
  write(note, "khi máy tắt\n");
  program = w.boot("--background");
  let pages = 0;
  program.child.on("message", () => pages++);
  await until("the machine is on again", live);
  if (!initial) await until("the project made while it was off", async () => (await projects()).includes("Dự án mới"));
  assert.equal(pages, 0);

  // A newer package elsewhere takes over, still as the same machine.
  const older = program;
  w.root = pathToFileURL((await newer) + "/");
  program = w.boot();
  await p.goto(await program.next());
  await until("old Hub exits on manual takeover", () => older.child.exitCode !== null);
  assert.equal((await older.gone)[0], 0);
  assert.equal(program.child.exitCode, null);
  await settled(folder);
  await p.getByRole("heading", { name: "Trò chuyện với AI trên máy này" }).waitFor();
  await until("the project made while it was off", async () => (await projects()).includes("Dự án mới"));
  assert.ok(readFileSync(w.atSignIn, "utf16le").includes(await newer));
  const devices = (await act("sessions")).items.filter((x) => x.device === "Finora Windows");
  assert.equal(devices.length, 1);
  assert.ok(devices[0].until > Date.now());
  assert.ok(!existsSync(join(w.dir, "AI-Memory-Hub", "vault.key")));
  await p.getByText(/^AI tìm được điều đã ghi.*145 MB|^Chưa tải được/).waitFor();
  await tidy(p, "windows-home");
  // Off and on again. What the owner chose is still so after a start.
  const meaning = p.getByRole("switch", { name: "Tìm bộ nhớ theo ý nghĩa" }).or(p.getByRole("checkbox", { name: "Tìm bộ nhớ theo ý nghĩa" }));
  await meaning.click();
  await p.getByRole("status").getByText(/^Đã tắt và xóa bộ tìm kiếm/).first().waitFor();
  await p.getByText("Cần tải khoảng 145 MB, một lần cho máy này.").waitFor();
  await meaning.click();
  await p.getByRole("status").getByText("Hub đang chuẩn bị bộ tìm kiếm.").first().waitFor();

  // Ended from the website: closed here, no session left, and the owner is told.
  // It still starts with Windows, to say it again to somebody who was away.
  const ended = program.next();
  await act("revoke", { id: devices[0].id });
  await p.getByRole("heading", { name: "Hub Windows đã đóng" }).waitFor({ timeout: 25000 });
  assert.equal(await ended, "ended");
  await program.gone;
  assert.deepEqual([existsSync(w.session), existsSync(w.atSignIn)], [false, true]);
  assert.equal(readFileSync(note, "utf8"), "khi máy tắt\n");
  await tidy(p, "windows-closed");
  program = w.boot("--ended");
  await p.goto(await program.next());
  await p.getByText(/Kết nối của máy này đã hết hạn hoặc bị thu hồi/).waitFor();
  assert.equal(await box.inputValue(), folder);
  assert.deepEqual(errors, []);
  console.log("PASS · stay: back after a power cut without a page, taken over by a newer package, ended from the web, asked again");
}

// The website has a newer package. The Hub takes it by itself, and the page that
// is open goes on where it was.
async function update(initial) {
  const { name, w, p, pack, hub, device, unpack, pick, settled, site, act, errors } = await pc("update", initial);
  // Now also in a place whose name has letters that the tar of Windows does not know.
  const base = join(w.dir, "AI-Memory-Hub", "finora"), home = initial ? base : join(w.dir, "Ổ khác", "Hub Windows", "Data"), session = join(home, "session.dpapi");
  const verifier = randomBytes(32).toString("hex"),
    { code } = await hub({ op: "pairWindows", challenge: digest(verifier) }), { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const card = (at) => JSON.stringify({ at, key: publicKey.export({ type: "spki", format: "pem" }) }), now = Date.now();
  for (const x of [base, home]) mkdirSync(x, { recursive: true });
  if (!initial) {
    writeFileSync(join(home, ".hub-place"), JSON.stringify({ id: "1", done: true }));
    writeFileSync(join(base, "place.json"), JSON.stringify({ home }));
  }
  saveSession(home, await device({ op: "enroll", code, verifier, name, keep: true }));
  writeFileSync(join(pack, "agent", "release.json"), card(now - 9e7));
  const program = w.boot();
  await p.goto(await program.next());
  const folder = join(w.dir, "Đồng bộ");
  await pick(folder);
  await settled(folder);
  await p.getByText(/Hub tự cập nhật/).waitFor();
  const text = await p.getByText(/Hub tự cập nhật/).innerText();
  if(!initial){
    const respond=w.site.answer;
    let checks=0;
    w.site.answer=async(a,h)=>a.op==="windowsRelease"?(checks++,[200,{at:now-9e7}]):respond(a,h);
    await p.evaluate(()=>location.hash="#settings/update");
    await p.getByText(/Đang dùng \d+\.\d+\.\d+/).first().waitFor();
    const check=p.getByRole("button",{name:"Kiểm tra cập nhật ngay"});
    await check.click();
    await p.getByText("Bạn đang dùng bản mới nhất.").waitFor();
    const first=checks;
    await check.click();
    await until("manual check bypasses cooldown",()=>checks>first);
    w.site.answer=respond;
    await p.evaluate(()=>history.back());
    await p.getByText(/Hub tự cập nhật/).waitFor();
  }
  await p.evaluate(() => (window.before = true));
  await tidy(p, "windows-update");
  const next = await unpack("next");
  writeFileSync(join(next, "agent", "release.json"), card(now));
  // Only a page differs, as after most releases.
  writeFileSync(join(next, "dist", "theme.js"), readFileSync(join(next, "dist", "theme.js"), "utf8") + "\n// newer\n");
  const file = join(w.dir, "next.zip");
  await run(join(process.env.SystemRoot, "System32", "tar.exe"), ["-a", "-cf", file, "*"], { cwd: next, windowsHide: true });
  const data = readFileSync(file), r = { at: now, size: data.length, hash: sha(data) };
  writeFileSync(join(site, "Finora-Windows.zip"), data);
  writeFileSync(join(site, "Finora-Windows.json"), JSON.stringify({ ...r, sign: sign("sha512", seal(r), privateKey).toString("base64") }));
  program.child.kill();
  await program.gone;
  const again = w.boot();
  await p.goto(await again.next());
  await settled(folder);
  const mark = p.url().split("#")[0];
  await p.evaluate(() => (window.before = true));
  await until("old Hub exits after automatic update", () => {
    assert.ok(!existsSync(join(home, "update", "failed.json")), "old Hub rolled back the signed update");
    return again.child.exitCode !== null;
  }, 500);
  assert.equal((await again.gone)[0], 0);
  // The page reloads itself at the same address, and is still signed in.
  await until("the page of the new Hub", () => p.evaluate(() => !window.before).catch(() => false));
  await settled(folder);
  assert.equal(p.url().split("#")[0], mark);
  assert.notEqual(await p.getByText(/Hub tự cập nhật/).innerText(), text);
  assert.match(readFileSync(join(pack, "dist", "theme.js"), "utf8"), /newer/);
  // Nobody has to look after it any more.
  await until("the word that it works", () => existsSync(join(home, "update", "up")));
  const devices = (await act("sessions")).items.filter((x) => x.device === "Finora Windows");
  assert.equal(devices.length, 1);
  // Ends the new one, which nobody here holds.
  await act("revoke", { id: devices[0].id });
  await until("the end", async () => !existsSync(session));
  await delay(1500);
  assert.deepEqual(errors, []);
  console.log("PASS · update: a signed package from the website takes over by itself, the open page goes on");
}

// The owner gives the Hub another folder. It moves by itself, with the page open.
async function move() {
  const { name, w, p, pack, hub, device, pick, settled, act, button, errors } = await pc("move");
  const base = join(w.dir, "AI-Memory-Hub", "finora"), verifier = randomBytes(32).toString("hex"),
    { code } = await hub({ op: "pairWindows", challenge: digest(verifier) }), { publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  mkdirSync(base, { recursive: true });
  const s = await device({ op: "enroll", code, verifier, name, keep: true });
  saveSession(base, s);
  writeFileSync(join(pack, "agent", "release.json"), JSON.stringify({ at: Date.now(), key: publicKey.export({ type: "spki", format: "pem" }) }));
  const program = w.boot();
  await p.goto(await program.next());
  const folder = join(w.dir, "Đồng bộ"), drive = join(w.dir, "Ổ khác"), to = join(drive, "Hub Windows");
  mkdirSync(drive);
  await pick(folder);
  await settled(folder);
  await p.route("**/hub/action", (r) => (r.request().postDataJSON()?.action === "chooseFolder" ? r.fulfill({ json: { folder: drive } }) : r.continue()));
  const address = p.url().split("#")[0];
  await p.evaluate(() => (location.hash = "#settings/disk"));
  await p.getByText("Chỗ mặc định trên ổ C").waitFor();
  await tidy(p, "windows-place");
  await button("Đổi chỗ").click();
  const box = p.getByRole("dialog", { name: "Chuyển Hub sang " + drive + "?" });
  await box.waitFor();
  await tidy(p, "windows-place-ask");
  assert.ok(!existsSync(to));
  const began = Date.now();
  await button("Chuyển", box).click();
  await until("the old Hub ends", () => program.child.exitCode !== null, 100);
  await p.getByText("Chỗ bạn đã chọn").waitFor({ timeout: 100000 });
  console.log("moved in", ((Date.now() - began) / 1000).toFixed(1), "s");
  await delay(500);
  assert.equal(p.url().split("#")[0], address);
  const own = join(to, "Data", s.email);
  for (const x of [join(own, "Memory", "work.db"), join(own, "Memory", "connector.json"), join(own, "Accounts"), join(own, "Work"), join(own, "Temp"), join(to, "Data", "session.dpapi"), join(to, "App", "agent", "finora.mjs")]) assert.ok(existsSync(x), x);
  const { stdout } = await run(join(process.env.SystemRoot, "System32", "icacls.exe"), [join(to, "Data", "session.dpapi")], { windowsHide: true });
  assert.equal(stdout.split("\n").filter((x) => /:\(/.test(x)).length, 1, "only the owner reads it");
  assert.ok(readFileSync(w.atSignIn, "utf16le").includes(join(to, "App")));
  assert.ok(existsSync(join(base, s.id, "work.db")) && !existsSync(join(base, "session.dpapi")));
  await tidy(p, "windows-place-old");
  await button("Xóa bản cũ").click();
  await button("Xóa bản cũ", p.getByRole("dialog")).click();
  await p.getByText("Đã xóa bản cũ.").waitFor({ timeout: 30000 });
  assert.deepEqual([readdirSync(base), existsSync(pack)], [["place.json"], false]);
  // The projects come to the rest, with all their files.
  const beside = join(to, "Projects");
  writeFileSync(join(folder, "Cá nhân", "main.cs"), "class A {}\n");
  await tidy(p, "windows-place-projects");
  await button("Gộp vào Hub").click();
  await button("Gộp", p.getByRole("dialog", { name: "Gộp thư mục dự án vào Hub Windows?" })).click();
  await p.getByText("Đã gộp thư mục dự án.").waitFor({ timeout: 30000 });
  assert.deepEqual([existsSync(folder), readFileSync(join(beside, "Ca nhan", "main.cs"), "utf8")], [false, "class A {}\n"]);
  await p.getByText("Mã nguồn dự án của bạn. Hub không tự dọn thư mục này").waitFor();
  await tidy(p, "windows-place-gathered");
  // Still the same machine.
  await p.evaluate(() => (location.hash = "#home"));
  await settled(beside);
  const devices = (await act("sessions")).items.filter((x) => x.device === "Finora Windows");
  assert.equal(devices.length, 1);
  await act("revoke", { id: devices[0].id });
  await until("the end", async () => !existsSync(join(to, "Dữ liệu", "session.dpapi")));
  await delay(1500);
  assert.deepEqual(errors, []);
  console.log("PASS · move: another folder, the open page goes on, the old copy goes after a yes");
}

// A Hub that was moved on the day when its folders had Vietnamese names. It takes
// the plain ones by itself once nobody needs it, and the open page goes on.
// `initial`: the release that gave them. It cannot unpack an update in "Dữ liệu"
// and says so. The installer puts the new files over it, as here.
async function names(initial) {
  const { name, w, p, pack, hub, device, unpack, pick, settled, site, act, errors } = await pc("names", initial);
  const base = join(w.dir, "AI-Memory-Hub", "finora"), to = join(w.dir, "Ổ khác", "Hub Windows"), home = join(to, "Dữ liệu"), app = join(to, "Chương trình");
  const verifier = randomBytes(32).toString("hex"), { code } = await hub({ op: "pairWindows", challenge: digest(verifier) }), { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const s = await device({ op: "enroll", code, verifier, name, keep: true }), at = Date.now();
  const card = (at) => JSON.stringify({ at, key: publicKey.export({ type: "spki", format: "pem" }) });
  if (initial) {
    const next = await unpack("next"), file = join(w.dir, "next.zip");
    writeFileSync(join(next, "agent", "release.json"), card(at));
    await run(join(process.env.SystemRoot, "System32", "tar.exe"), ["-a", "-cf", file, "*"], { cwd: next, windowsHide: true });
    const data = readFileSync(file), r = { at, size: data.length, hash: sha(data) };
    writeFileSync(join(site, "Finora-Windows.zip"), data);
    writeFileSync(join(site, "Finora-Windows.json"), JSON.stringify({ ...r, sign: sign("sha512", seal(r), privateKey).toString("base64") }));
  }
  for (const x of ["Bộ nhớ", "Tài khoản AI", "Dự án", "Tạm"]) mkdirSync(join(home, s.email, x), { recursive: true });
  mkdirSync(base, { recursive: true });
  renameSync(pack, app);
  for (const x of [home, app]) writeFileSync(join(x, ".hub-place"), JSON.stringify({ id: "1", done: true }));
  writeFileSync(join(base, "place.json"), JSON.stringify({ home, program: app }));
  writeFileSync(join(app, "agent", "release.json"), card(initial ? at - 9e7 : at));
  saveSession(home, s);
  w.root = pathToFileURL(app + "/");
  let program = w.boot();
  await p.goto(await program.next());
  const folder = join(w.dir, "Memory");
  await pick(folder);
  await settled(folder);
  assert.ok(existsSync(join(home, s.email, "Bộ nhớ", "work.db")) && !existsSync(join(home, s.email, "Memory")), "it works under the old names first");
  if (initial) {
    await p.getByText(/Chưa tự cập nhật được/).waitFor({ timeout: 60000 });
    program.child.kill();
    await program.gone;
    await delay(1000);
    cpSync(join(w.dir, "next"), app, { recursive: true });
    program = w.boot();
    await p.goto(await program.next());
    await settled(folder);
  }
  const address = p.url().split("#")[0];
  await until("the old Hub ends", () => program.child.exitCode !== null, 400);
  const began = Date.now(), fresh = join(to, "Data"), own = join(fresh, s.email);
  // The empty folder of the projects came along.
  await p.getByText(join(to, "Projects")).first().waitFor({ timeout: 100000 });
  console.log("away for", ((Date.now() - began) / 1000).toFixed(1), "s");
  await settled(join(to, "Projects"));
  assert.equal(p.url().split("#")[0], address);
  if (initial) assert.equal(JSON.parse(readFileSync(join(to, "App", "agent", "release.json"), "utf8")).at, at);
  assert.deepEqual([readdirSync(own).sort(), existsSync(home), existsSync(folder), existsSync(join(to, "Projects", "Ca nhan"))], [["Accounts", "Memory", "Temp", "Work"], false, false, true]);
  assert.ok(readFileSync(w.atSignIn, "utf16le").includes(join(to, "App")));
  await until("the old program goes", () => !existsSync(app), 300);
  assert.deepEqual(readdirSync(to).sort(), ["App", "Data", "Projects"]);
  const devices = (await act("sessions")).items.filter((x) => x.device === "Finora Windows");
  assert.equal(devices.length, 1);
  await act("revoke", { id: devices[0].id });
  await until("the end", async () => !existsSync(join(fresh, "session.dpapi")));
  await delay(1500);
  assert.deepEqual(errors, []);
  console.log("PASS · names: the folders get plain names by themselves, the open page goes on, nothing is left behind");
}

// Build the published source, including its own packager, without installing
// anything. Both paths must cross versions, even if the first one fails.
async function upgrade() {
  const errors=[];
  for (const revision of (process.argv[3]||"5f450c8,2f42c62,c9f2323,86147ca,bfd1e1d").split(",")) {
    try { await upgradeFrom(revision); }
    catch(e) { errors.push(e); }
  }
  if(errors.length) throw new AggregateError(errors,"Windows upgrade");
}

async function upgradeFrom(revision) {
  const src = join(dir, revision), archive = src+".tar", previous = src+".zip";
  mkdirSync(src);
  await run("git", ["archive", "--format=tar", "-o", archive, revision], { cwd: process.env.HUB_TEST_REPO || process.cwd(), windowsHide: true });
  const opts = { cwd: src, windowsHide: true };
  await run(join(process.env.SystemRoot, "System32/tar.exe"), ["-xf", archive], opts);
  const deps = join(src, "node_modules");
  symlinkSync(resolve("node_modules"), deps, "junction");
  try {
    await run(process.execPath, [join(deps, "vite/bin/vite.js"), "build"], opts);
    await run("pwsh.exe", ["-NoProfile", "-File", "ops/Package-Windows.ps1", "-Out", previous], opts);
  } finally {
    unlinkSync(deps);
  }
  const errors = [];
  // Only one release gave folders these names.
  for (const scenario of [stay, update, ...(readFileSync(join(src, "tests", "place.test.mjs"), { encoding: "utf8", flag: "a+" }).includes('"Chương trình"') ? [names] : [])].filter((x) => !process.argv[4] || process.argv[4] === x.name)) {
    try {
      await scenario(previous);
      console.log("PASS · " + revision + " → current · " + scenario.name);
    } catch (error) {
      console.error("FAIL · " + revision + " → current · " + scenario.name, error);
      errors.push(error);
    }
  }
  if (errors.length) throw new AggregateError(errors, "Windows upgrade");
}

async function contents() {
  await packed;
  const { stdout } = await run(join(process.env.SystemRoot, "System32/tar.exe"), ["-tf", zip], { windowsHide: true });
  const paths = stdout.trim().split(/\r?\n/);
  assert.ok(paths.includes("agent/finora.mjs") && paths.includes("agent/team-work.mjs"));
  assert.deepEqual(paths.filter(p => /^agent\/(workbench|history|decision|rehearsal|work-team|project-checks)\.mjs$/.test(p)), []);
  console.log("PASS · Windows ZIP excludes the six disconnected modules");
  for(const file of ["agent/draft-tools.mjs","agent/disk-project.mjs","agent/disk-job.mjs","agent/disk-changes.mjs","agent/disk-ops.mjs","agent/place.mjs","agent/card.mjs","agent/reader-tools.mjs","server/talks.mjs","agent/test-offline.mjs","server/team-build.mjs"]) assert.ok(paths.includes(file),file);
  const unpacked=join(dir,"unpacked");
  mkdirSync(unpacked);
  await run(join(process.env.SystemRoot,"System32/tar.exe"),["-xf",zip],{cwd:unpacked,windowsHide:true});
  const samples = await run(process.execPath,["--test","tests/project-roundtrip.test.mjs"],{
    env:{...process.env,HUB_DRAFT_PACKAGE:unpacked},windowsHide:true,
  });
  assert.match(samples.stdout,/pass 7\b/);
  assert.match(samples.stdout,/skipped 0\b/);
  console.log("PASS · ZIP Windows Godot, ERP and Vite round trips");
  const claude = await run(process.execPath,["--test","tests/claude-local.test.mjs"],{
    env:{...process.env,HUB_DRAFT_PACKAGE:unpacked},windowsHide:true,
  });
  assert.match(claude.stdout,/two local Claude sign-ins/);
  assert.match(claude.stdout,/skipped 0\b/);
  console.log("PASS · ZIP launches two independent fake Claude accounts");
  const check = await run(process.execPath,["--test","tests/draft-launch.test.mjs"],{
    env:{...process.env,HUB_DRAFT_PACKAGE:unpacked},windowsHide:true,
  });
  assert.match(check.stdout,/Desk\.launch, scoped writer/);
  assert.match(check.stdout,/closing the Hub during the first write/);
  assert.match(check.stdout,/pass 2\b/);
  assert.match(check.stdout,/skipped 0\b/);
  console.log("PASS · ZIP launches the Hub, writes and tests sixty files with a fake Codex, saves and undoes");
}

const parts = { connect, stay, update, move, names, upgrade, package: contents };
try {
  await Promise.all(Object.keys(parts).filter((k) => !process.argv[2] || process.argv[2] === k).map((k) => parts[k]()));
} catch (e) {
  for (const { name, p } of open) {
    if (!p) continue;
    console.log("--- " + name + "\n" + (await p.evaluate(() => location.href.split("#")[0] + "\n" + document.body.innerText).catch(() => "")).slice(0, 1500));
    if (process.env.HUB_SHOTS) await p.screenshot({ path: join(process.env.HUB_SHOTS, "failed-windows-" + name + ".png") }).catch(() => {});
  }
  throw e;
} finally {
  await end();
  for (const t of open) await t.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 6 });
}
process.exit();
