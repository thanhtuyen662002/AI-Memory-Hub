// Files between two machines and one VPS copy, through the screen. First the
// Windows program with its one folder, then the older personal Hub, where every
// project has a folder of its own. Both run at the same time, apart from each other.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";
import { Hub } from "../agent/hub.mjs";
import { Gate } from "../agent/gate.mjs";
import { createWebServer } from "../agent/web.mjs";
import { Ledger } from "../server/ledger.mjs";
import { Bridge } from "../server/bridge.mjs";
import { Engine } from "../server/engine.mjs";
import { edge, tidy } from "./merge-fixture.mjs";

assert.equal(process.env.HUB_LOCAL_TEST, "1");
const { browser, end } = await edge();
// The program looks for a free folder in the home of the user, so it gets an invented one.
const home = (process.env.USERPROFILE = mkdtempSync(join(tmpdir(), "hub-home-")));
const worlds = [];

function world(companion) {
  const dir = mkdtempSync(join(tmpdir(), "hub-mirror-ui-")),
    key = randomBytes(32),
    actor = randomUUID(),
    engine = new Engine(dir, key.toString("hex")),
    ledger = new Ledger(dir),
    db = new DatabaseSync(":memory:"),
    bridge = new Bridge({ db }, "k");
  const w = { dir, machines: [], issues: [] };
  worlds.push(w);
  w.cloud = async (project = "Cá nhân") =>
    Object.fromEntries((await engine.handle(actor, { op: "download", project })).files.map((f) => [f.path, f.text]));
  w.machine = async (name) => {
    const profile = join(dir, "profile-" + name),
      root = join(dir, name),
      net = { down: false, wait: null, go() {}, sent: 0 };
    mkdirSync(profile);
    if (!companion) mkdirSync(root);
    const call = async (path, raw) => {
      if (net.down) throw new TypeError("fetch failed");
      const a = JSON.parse(raw || "{}");
      if (path === "/api/account") return Response.json({ email: "" });
      if (path === "/api/sync") return Response.json(ledger.sync(a));
      assert.equal(path, "/api/hybrid");
      if (["pulse", "devices", "forget"].includes(a.op)) return Response.json(bridge.peers(actor, a));
      if (a.op === "upload") net.sent++;
      // The page itself asks for "info" and must stay usable.
      if (a.op !== "info") await net.wait;
      try {
        return Response.json(await engine.handle(actor, a));
      } catch (e) {
        return Response.json({ error: e.message }, { status: 400 });
      }
    };
    if (!companion) writeFileSync(join(profile, "vault.key"), key.toString("hex"));
    const hub = companion ? new Hub(profile, call, key, true) : new Hub(profile, call);
    hub.inbox.home = dir;
    hub.connector.cfg.name = name;
    let gate;
    if (!companion) gate = new Gate(hub, {}, call);
    else {
      hub.member = actor;
      hub.token = randomBytes(32).toString("hex");
      gate = {
        checked: true,
        email: "owner@example.test",
        valid: () => true,
        api: (_, res) => {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ member: true, email: gate.email, locked: false, companion: true }));
        },
      };
    }
    const server = createWebServer(hub, gate, call, async () => ({ at: Date.now(), sources: {} }));
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    hub.origin = "http://127.0.0.1:" + server.address().port;
    const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" })).newPage();
    p.setDefaultTimeout(9000);
    p.on("pageerror", (e) => w.issues.push(e.message));
    p.on("dialog", (d) => w.issues.push("browser box: " + d.message()));
    const file = (path) => join(m.root, path),
      settings = p.getByRole("dialog").first();
    const m = {
      hub, p, name, root, net, server, file, settings,
      put(path, text) {
        mkdirSync(dirname(file(path)), { recursive: true });
        writeFileSync(file(path), text);
        // Saved a while ago. A file from this very moment waits two seconds.
        const at = new Date(Date.now() - 60000);
        utimesSync(file(path), at, at);
      },
      get: (path) => (existsSync(file(path)) ? readFileSync(file(path), "utf8") : null),
      drop: (path) => unlinkSync(file(path)),
      // What the Windows program does by itself every ten seconds.
      async round(n = 1) {
        while (n--) {
          await hub.sync();
          await hub.connector.mirror.tick();
        }
        await hub.sync();
        await hub.connector.pulse(true).catch(() => {});
      },
      // What the page finds out by itself. It asks every 6 seconds, and at once
      // when the owner comes back to it, so this does not have to wait that long.
      async sees(what) {
        const found = typeof what === "string" ? p.getByRole("status").getByText(what).first() : what;
        for (let i = 0; !(await found.isVisible()); i++) {
          assert.ok(i < 40, name + " never shows " + what);
          await p.evaluate(() => void document.dispatchEvent(new Event("visibilitychange")));
          await delay(250);
        }
      },
      // In the state of this PC, or in a short message.
      said: (text) => p.getByRole("status").getByText(text).first().waitFor(),
      click: (name, where = p) => where.getByRole("button", { name, exact: typeof name === "string" }).last().click(),
      // The one button, until the page tells what came out.
      async sync(where = p, text = "Đã đồng bộ xong.") {
        await m.read();
        await m.click("Đồng bộ ngay", where);
        await m.news.getByText(text).waitFor();
      },
      // Short messages that came after the last read().
      news: p.locator(".toast:not([data-read])"),
      read: () => p.locator(".toast").evaluateAll((all) => all.forEach((e) => (e.dataset.read = "1"))),
      // The VPS takes its time until the returned function is called.
      hold() {
        net.wait = new Promise((ok) => (net.go = ok));
        return () => {
          net.wait = null;
          net.go();
        };
      },
      go: (hash) => p.evaluate((h) => void (location.hash = h), hash),
    };
    w.machines.push(m);
    await hub.sync();
    await p.goto(hub.origin + "/#unlock/" + hub.token);
    return m;
  };
  w.close = async () => {
    for (const { hub, server, net } of w.machines) {
      net.go();
      server.closeAllConnections();
      server.close();
      clearInterval(hub.poll);
      clearInterval(hub.heartbeat);
      clearTimeout(hub.timer);
      clearTimeout(hub.debounce);
      await hub.connector.mirror.ticking;
      await hub.log.syncing?.catch(() => {});
      while (hub.log.saving) await delay(20);
      hub.log.db.close();
    }
    ledger.db.close();
    db.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 6 });
  };
  return w;
}

/* The Windows program: one folder, one button */

async function program() {
  const w = world(true),
    pc = await w.machine("PC-01");
  const box = pc.p.getByRole("textbox", { name: "Thư mục đồng bộ" }),
    root = () => pc.hub.connector.root;
  // The first time. A folder with files in it is refused before anything moves.
  await box.waitFor();
  assert.equal(await box.inputValue(), join(home, "Finora"));
  assert.equal(new URL(pc.p.url()).hash, "#home");
  await pc.p.getByText("Chọn thư mục đồng bộ trước.").waitFor();
  assert.equal(await pc.p.getByRole("switch", { name: "Nhận việc từ web" }).count(), 0);
  await tidy(pc.p, "home-first");
  const full = join(w.dir, "đầy");
  mkdirSync(full);
  writeFileSync(join(full, "rieng-tu.md"), "x");
  await box.fill(full);
  await pc.click("Đồng bộ");
  await pc.p.getByRole("alert").getByText(/Thư mục này đã có tệp/).waitFor();
  assert.equal(await box.inputValue(), full);
  assert.deepEqual([root().folder, pc.net.sent, readdirSync(full).length], ["", 0, 1]);
  // Windows puts quotes around a path that it copies.
  await box.fill('"' + pc.root + '"');
  await pc.click("Đồng bộ");
  await pc.said("Đang đồng bộ thư mục này.");
  await pc.sees("Mọi thứ đã khớp");
  assert.ok(existsSync(pc.file("Cá nhân")));
  const slips = Array.from({ length: 30 }, (_, i) => "Kế toán/phieu-" + (i + 10) + ".txt");
  pc.put("Cá nhân/ghi-chu.md", "một\n");
  pc.put("Cá nhân/cu.md", "cũ\n");
  for (const s of slips) pc.put(s, s + "\n");
  await pc.round(2);
  const laptop = await w.machine("LAPTOP-02");
  await laptop.p.getByRole("textbox", { name: "Thư mục đồng bộ" }).fill(laptop.root);
  await laptop.click("Đồng bộ");
  await laptop.said("Đang đồng bộ thư mục này.");
  await laptop.round(2);
  await laptop.sees("Mọi thứ đã khớp");
  assert.equal(laptop.get("Cá nhân/ghi-chu.md"), "một\n");
  assert.equal(laptop.get(slips[7]), slips[7] + "\n");
  console.log("PASS · first start on two machines, a full folder refused, a new folder is a project everywhere");

  // One press on each side carries an edit, a new file and a deletion.
  pc.put("Cá nhân/ghi-chu.md", "hai\n");
  pc.put("Cá nhân/moi.md", "mới\n");
  pc.drop("Cá nhân/cu.md");
  // Of the hidden ones only a text file goes. A folder, keys and pictures stay.
  pc.put("Cá nhân/.eslintrc.json", "{}\n");
  pc.put("Cá nhân/.rieng/b.md", "ở lại\n");
  pc.put("Cá nhân/.env", "A=1\n");
  pc.put("Cá nhân/anh.png", "x");
  await pc.sync(pc.p);
  await laptop.sync(laptop.p);
  assert.deepEqual(["ghi-chu.md", "moi.md", "cu.md", ".eslintrc.json"].map((f) => laptop.get("Cá nhân/" + f)), ["hai\n", "mới\n", null, "{}\n"]);
  assert.deepEqual(Object.keys(await w.cloud()).sort(), [".eslintrc.json", "ghi-chu.md", "moi.md"]);
  // While files are on their way the page says so, and the button waits.
  const go = pc.hold();
  await pc.read();
  pc.put("Cá nhân/moi.md", "mới 2\n");
  const button = pc.p.getByRole("button", { name: "Đồng bộ ngay" });
  await button.click();
  await pc.sees(pc.p.locator(".syncState").getByText("Đang đồng bộ…"));
  assert.ok(await button.isDisabled());
  assert.equal(await pc.news.count(), 0, "said something before it was done");
  go();
  await pc.news.getByText("Đã đồng bộ xong.").waitFor();
  assert.equal((await w.cloud())["moi.md"], "mới 2\n");
  console.log("PASS · one button carries edits, new files, deletions and hidden text files, and says when it is busy");

  // Now everything that only the owner can decide, at the same time.
  await laptop.round();
  laptop.put("Cá nhân/ghi-chu.md", "bản laptop\n");
  laptop.put("Cá nhân/BAO-GIA.md", "giá laptop\n");
  await laptop.round();
  pc.put("Cá nhân/ghi-chu.md", "bản máy bàn\n");
  pc.put("Cá nhân/Bao-gia.md", "giá máy bàn\n");
  for (const s of slips) pc.drop(s);
  await pc.round(3);
  await pc.sees("Cần bạn quyết định");
  await pc.p.getByText("2 tệp cần bạn chọn").waitFor();
  await pc.p.getByText("30 tệp đã bị xóa trên máy này. Trên VPS và các máy khác vẫn còn.").waitFor();
  await laptop.round();
  // Nothing was replaced or deleted while it waits. Two names that differ only
  // by letter case are one file for Windows, and both texts are still there.
  const cloud = await w.cloud();
  assert.deepEqual([pc, laptop].map((m) => readdirSync(m.file("Cá nhân")).filter((f) => /bao-gia/i.test(f))), [["Bao-gia.md"], ["BAO-GIA.md"]]);
  assert.deepEqual([pc.get("Cá nhân/Bao-gia.md"), laptop.get("Cá nhân/BAO-GIA.md"), cloud["BAO-GIA.md"], cloud["Bao-gia.md"]], ["giá máy bàn\n", "giá laptop\n", "giá laptop\n", undefined]);
  assert.deepEqual([pc.get("Cá nhân/ghi-chu.md"), laptop.get("Cá nhân/ghi-chu.md")], ["bản máy bàn\n", "bản laptop\n"]);
  assert.equal(Object.keys(await w.cloud("Kế toán")).length, 30);
  assert.ok(slips.every((s) => laptop.get(s)));
  await tidy(pc.p, "home-need");

  // Two texts side by side, asked on the page where it is read.
  await pc.click("Xem và chọn");
  const choice = pc.p.getByRole("dialog", { name: "Chọn bản cần giữ" });
  const pick = async (path) => {
    await choice.getByRole("combobox", { name: "Còn 2 tệp cần chọn" }).or(choice.getByRole("button", { name: /Còn 2 tệp cần chọn/ })).first().click();
    await pc.p.getByRole("option", { name: path }).click();
  };
  await pick(/bao-gia\.md/i);
  await choice.getByLabel("Bản trên máy này").getByText("giá máy bàn").waitFor();
  await choice.getByLabel("Bản trên VPS").getByText("giá laptop").waitFor();
  await tidy(pc.p, "choice");
  // Edited while both texts are on the screen: the choice is for the old text.
  pc.put("Cá nhân/Bao-gia.md", "giá máy bàn 2\n");
  await pc.click("Dùng bản trên VPS", choice);
  await choice.getByRole("alert").getByText(/Tệp vừa thay đổi/).waitFor();
  assert.equal(pc.get("Cá nhân/Bao-gia.md"), "giá máy bàn 2\n");
  await pc.round();
  await pc.sees(choice.getByLabel("Bản trên máy này").getByText("giá máy bàn 2"));
  await pc.click("Dùng bản trên máy này", choice);
  await choice.getByText("ghi-chu.md").waitFor();
  await choice.getByLabel("Bản trên VPS").getByText("bản laptop").waitFor();
  await pc.click("Dùng bản trên VPS", choice);
  await pc.said("Đã xử lý xong các tệp khác nhau.");
  await choice.waitFor({ state: "detached" });
  assert.equal(pc.get("Cá nhân/ghi-chu.md"), "bản laptop\n");
  assert.equal((await w.cloud())["BAO-GIA.md"], "giá máy bàn 2\n");
  await laptop.round();
  assert.equal(laptop.get("Cá nhân/BAO-GIA.md"), "giá máy bàn 2\n");
  console.log("PASS · two versions, a choice for an older text refused, same name in another letter case asked and kept");

  // Thirty deleted files: first taken back, then meant.
  await pc.click("Lấy lại bản từ VPS");
  await pc.said("Đã giữ lại các tệp như trước.");
  assert.ok(slips.every((s) => pc.get(s) === s + "\n"));
  for (const s of slips) pc.drop(s);
  await pc.round(3);
  await pc.sees(pc.p.getByRole("button", { name: "Xóa 30 tệp trên VPS", exact: true }));
  await pc.click("Xóa 30 tệp trên VPS");
  await pc.said("Đã đồng bộ các tệp này.");
  assert.deepEqual(await w.cloud("Kế toán"), {});
  // The laptop does not follow in silence either.
  await laptop.round(2);
  await laptop.sees(laptop.p.getByText("30 tệp đã bị xóa trên VPS. Trên máy này vẫn còn."));
  assert.ok(slips.every((s) => laptop.get(s)));
  await laptop.click("Giữ bản trên máy này");
  await laptop.said("Đã giữ lại các tệp như trước.");
  assert.equal(Object.keys(await w.cloud("Kế toán")).length, 30);
  await pc.round(2);
  assert.ok(slips.every((s) => pc.get(s)));

  // A folder that is gone is no deletion. It can come back, or leave this PC.
  rmSync(pc.file("Cá nhân"), { recursive: true });
  await pc.round();
  await pc.sees(pc.p.getByText("Không thấy thư mục của dự án này"));
  assert.ok((await w.cloud())["ghi-chu.md"]);
  await pc.click("Tạo lại và lấy tệp về");
  await pc.said("Đang lấy lại tệp của Cá nhân.");
  await pc.round();
  assert.equal(pc.get("Cá nhân/ghi-chu.md"), "bản laptop\n");
  // The same for the whole sync folder. The place it moved to goes on.
  const moved = join(w.dir, "chỗ mới");
  renameSync(pc.root, moved);
  pc.root = moved;
  await pc.round();
  await pc.sees("Không thấy thư mục dự án");
  assert.equal(await pc.p.getByRole("button", { name: "Đồng bộ ngay" }).count(), 0);
  await pc.click("Chọn lại thư mục");
  const window = pc.p.getByRole("dialog", { name: "Chọn lại thư mục đồng bộ" });
  await window.getByRole("textbox", { name: "Thư mục đồng bộ" }).fill(moved);
  await tidy(pc.p, "folder-again");
  await pc.click("Đồng bộ", window);
  await window.waitFor({ state: "detached" });
  await pc.round(2);
  await pc.sees("Mọi thứ đã khớp");
  assert.deepEqual([root().folder.endsWith("chỗ mới"), Object.keys(await w.cloud("Kế toán")).length], [true, 30]);
  console.log("PASS · thirty deletions wait on both machines, a lost folder and a moved one delete nothing");

  // The settings: every project, the copies, the other machine.
  pc.put("Cá nhân/.env", "A=1\n");
  pc.put("Cá nhân/anh.png", "x");
  await pc.round();
  await pc.go("#settings/sync");
  const { settings } = pc;
  await settings.getByRole("list", { name: "Dự án trên máy này" }).getByText("Kế toán").waitFor();
  await laptop.round();
  await pc.sees(settings.getByRole("list", { name: "Các máy của bạn" }).locator("li", { hasText: "LAPTOP-02" }).getByText(/^Đã khớp \d+ tệp/));
  await settings.getByRole("button", { name: /tệp không được đồng bộ/ }).click();
  for (const f of [".env", "anh.png"]) await settings.locator(".rules li", { hasText: f }).waitFor();
  await tidy(pc.p, "sync-left-out");
  await pc.click("Đóng", settings);
  await tidy(pc.p, "sync");
  const menu = async (name, item) => {
    await pc.click("Tùy chọn · " + name, settings);
    await pc.p.getByRole("menuitem", { name: item }).click();
  };
  // What the choice above replaced comes back, here and on the laptop.
  await menu("Cá nhân", /^Bản đã lưu/);
  const copies = pc.p.getByRole("dialog", { name: "Bản đã lưu · Cá nhân" });
  await copies.getByRole("button", { name: /^Khôi phục ghi-chu\.md/ }).first().waitFor();
  await tidy(pc.p, "copies");
  await copies.getByRole("button", { name: /^Khôi phục ghi-chu\.md/ }).first().click();
  const sure = pc.p.getByRole("dialog", { name: "Khôi phục ghi-chu.md?" });
  await pc.click("Hủy", sure);
  assert.equal(pc.get("Cá nhân/ghi-chu.md"), "bản laptop\n");
  await copies.getByRole("button", { name: /^Khôi phục ghi-chu\.md/ }).first().click();
  await pc.click("Khôi phục", sure);
  await pc.said("Đã khôi phục ghi-chu.md.");
  assert.equal(pc.get("Cá nhân/ghi-chu.md"), "bản máy bàn\n");
  await pc.p.keyboard.press("Escape");
  await copies.waitFor({ state: "detached" });
  // Saved this very moment, so the button waits for it before it says done.
  await pc.sync(settings);
  await laptop.sync(laptop.p);
  assert.equal(laptop.get("Cá nhân/ghi-chu.md"), "bản máy bàn\n");

  // Off for one project, and on again.
  await menu("Kế toán", "Tắt trên máy này");
  await pc.click("Tắt trên máy này", pc.p.getByRole("dialog", { name: "Tắt đồng bộ Kế toán?" }));
  await pc.said("Đã tắt Kế toán trên máy này.");
  laptop.put(slips[0], "đổi\n");
  await laptop.round();
  await pc.round();
  assert.equal(pc.get(slips[0]), slips[0] + "\n");
  await pc.click("Bật Kế toán", settings);
  await pc.said("Đang đồng bộ Kế toán.");
  await pc.round();
  assert.equal(pc.get(slips[0]), "đổi\n");

  // No network: said once, nothing to press, and it goes on by itself.
  pc.net.down = true;
  writeFileSync(join(moved, "Cá nhân", "moi.md"), "khi mất mạng\n");
  await pc.round().catch(() => {});
  await pc.sees(settings.getByText("Đang ngoại tuyến"));
  assert.ok(await settings.getByRole("button", { name: "Đồng bộ ngay" }).isDisabled());
  await tidy(pc.p, "offline");
  pc.net.down = false;
  await pc.sees(settings.getByRole("button", { name: "Đồng bộ ngay", disabled: false }));
  await pc.sync(settings);
  assert.equal((await w.cloud())["moi.md"], "khi mất mạng\n");

  // Another folder, asked in a window of its own. Then no folder at all.
  const other = join(w.dir, "thư mục khác"),
    options = async (item) => {
      await pc.click("Tùy chọn của thư mục đồng bộ", settings);
      await pc.p.getByRole("menuitem", { name: item }).click();
    };
  await options("Đổi thư mục");
  const change = pc.p.getByRole("dialog", { name: "Đổi thư mục đồng bộ" });
  await change.getByText("Thư mục cũ giữ nguyên tệp nhưng không đồng bộ nữa.").waitFor();
  await change.getByRole("textbox", { name: "Thư mục đồng bộ" }).fill(other);
  await pc.click("Đồng bộ", change);
  await change.waitFor({ state: "detached" });
  await pc.round(2);
  assert.equal(readFileSync(join(other, "Cá nhân", "ghi-chu.md"), "utf8"), "bản máy bàn\n");
  await options("Dừng đồng bộ trên máy này");
  await pc.click("Dừng đồng bộ", pc.p.getByRole("dialog", { name: "Dừng đồng bộ trên máy này?" }));
  await pc.said("Đã dừng đồng bộ trên máy này.");
  await settings.getByRole("textbox", { name: "Thư mục đồng bộ" }).waitFor();
  await pc.round();
  assert.deepEqual([root().folder, pc.get("Cá nhân/ghi-chu.md"), existsSync(join(other, slips[3]))], ["", "bản máy bàn\n", true]);
  assert.equal(Object.keys(await w.cloud("Kế toán")).length, 30);
  assert.ok(laptop.get("Cá nhân/ghi-chu.md") && laptop.get(slips[3]));
  assert.deepEqual(w.issues, []);
  console.log("PASS · copies, one project off and on, offline, another folder and the end of the sync keep every file");
}

/* The older personal Hub: one folder and one list of files per project */

async function personal() {
  const w = world(false);
  const machine = async (name, files) => {
    const m = await w.machine(name);
    for (const [path, text] of Object.entries(files)) m.put(path, text);
    m.group = m.settings.locator("section.group", { hasText: "Đồng bộ với VPS và các máy khác" });
    await m.p.getByRole("button", { name: "Cài đặt" }).first().waitFor();
    await m.go("#settings/sync");
    await m.p.getByRole("textbox", { name: "Thư mục trên máy này" }).fill(m.root);
    await m.click("Dùng thư mục này");
    await m.click("Chọn tệp để đồng bộ");
    m.files = m.p.getByRole("dialog", { name: "Chọn tệp để đồng bộ" });
    await m.files.waitFor();
    return m;
  };
  const pc = await machine("PC", { "app.js": "let a = 1;\n", "note.md": "Bản PC\n" });
  assert.equal(pc.net.sent, 0, "sent before the owner chose");
  await tidy(pc.p, "files");
  await pc.click("Đồng bộ 2 tệp", pc.files);
  await pc.said("Đang đồng bộ 2 tệp.");
  await pc.group.getByText(/^Đã khớp 2 tệp/).waitFor();

  const laptop = await machine("LAPTOP", { "note.md": "Bản laptop\n" });
  await laptop.files.getByText(/1 tệp đang khác nhau sẽ chờ bạn chọn bản\./).waitFor();
  await laptop.click("Đồng bộ 2 tệp", laptop.files);
  await laptop.group.getByText("1 tệp khác nhau ở hai bên").waitFor();
  assert.deepEqual([laptop.get("app.js"), laptop.get("note.md")], ["let a = 1;\n", "Bản laptop\n"]);
  assert.equal((await w.cloud())["note.md"], "Bản PC\n");
  await tidy(laptop.p, "personal-choice");
  const dialog = laptop.p.getByRole("dialog", { name: "Chọn bản cần giữ" });
  await laptop.click("Xem và chọn");
  await dialog.getByLabel("Bản trên VPS").getByText("Bản PC").waitFor();
  await laptop.click("Dùng bản trên VPS", dialog);
  await laptop.said("Đã xử lý xong các tệp khác nhau.");
  assert.equal(laptop.get("note.md"), "Bản PC\n");

  // Going back travels like every other edit.
  const options = async (m, item) => {
    await m.click("Tùy chọn đồng bộ", m.group);
    await m.p.getByRole("menuitem", { name: item }).click();
  };
  await options(laptop, /^Bản đã lưu/);
  await laptop.p.getByRole("button", { name: /^Khôi phục note\.md/ }).first().click();
  await laptop.click("Khôi phục", laptop.p.getByRole("dialog", { name: "Khôi phục note.md?" }));
  await laptop.said("Đã khôi phục note.md.");
  assert.equal(laptop.get("note.md"), "Bản laptop\n");
  await laptop.p.keyboard.press("Escape");
  laptop.put("new.js", "export default 2;\n");
  await laptop.sync(laptop.group);
  await pc.sync(pc.group);
  assert.deepEqual([pc.get("note.md"), pc.get("new.js")], ["Bản laptop\n", "export default 2;\n"]);
  console.log("PASS · personal Hub: files are chosen first, two versions, going back, new files");

  // Here a deletion always asks, on the machine itself and on the other one.
  pc.drop("new.js");
  await pc.sync(pc.group, "1 tệp cần bạn quyết định.");
  assert.ok((await w.cloud())["new.js"]);
  await pc.click("Xem và chọn");
  await pc.click("Xóa cả bản trên VPS", pc.p.getByRole("dialog", { name: "Chọn bản cần giữ" }));
  await pc.said("Đã xử lý xong các tệp khác nhau.");
  assert.equal((await w.cloud())["new.js"], undefined);
  await laptop.sync(laptop.group, "1 tệp cần bạn quyết định.");
  assert.ok(laptop.get("new.js"));
  await laptop.click("Xem và chọn");
  await laptop.click("Chỉ giữ trên máy này", dialog);
  await dialog.waitFor({ state: "detached" });
  await laptop.sync(laptop.group);
  assert.deepEqual([laptop.get("new.js"), (await w.cloud())["new.js"]], ["export default 2;\n", undefined]);

  // Off without a network, and nothing is lost.
  laptop.net.down = true;
  await laptop.sees(laptop.group.getByText("Đang ngoại tuyến"));
  assert.ok(await laptop.group.getByRole("button", { name: "Đồng bộ ngay" }).isDisabled());
  await options(laptop, "Tắt đồng bộ dự án này");
  await laptop.said("Đã tắt đồng bộ. Tệp ở mọi nơi giữ nguyên.");
  assert.ok(!laptop.hub.connector.mirror.enabled("Cá nhân") && laptop.get("app.js"));
  laptop.net.down = false;
  await pc.round();
  await laptop.round();
  await laptop.sees(laptop.settings.getByRole("list", { name: "Các máy của bạn" }).locator("li", { hasText: "PC" }).getByText(/^Đã khớp 2 tệp/));
  assert.deepEqual(w.issues, []);
  console.log("PASS · personal Hub: a deletion asks twice, off while offline, the other machine in the list");
}

try {
  // One of the two alone: node tests/mirror-ui.mjs program
  const parts = { program, personal };
  await Promise.all(Object.keys(parts).filter((k) => !process.argv[2] || process.argv[2] === k).map((k) => parts[k]()));
} catch (e) {
  console.log(e.stack);
  for (const w of worlds) {
    if (w.issues.length) console.log(w.issues);
    for (const { name, p } of w.machines) {
      console.log("--- " + name + "\n" + (await p.evaluate(() => location.hash + "\n" + document.body.innerText).catch(() => "")).slice(0, 1500));
      if (process.env.HUB_SHOTS) await p.screenshot({ path: join(process.env.HUB_SHOTS, "failed-" + name + ".png") }).catch(() => {});
    }
  }
  throw e;
} finally {
  await end();
  for (const w of worlds) await w.close();
  rmSync(home, { recursive: true, force: true });
}
process.exit();
