// One sync folder per machine: two real Hubs, one VPS copy, folders on disk.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import {
  chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync,
  rmSync, unlinkSync, utimesSync, writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { Hub } from "../agent/hub.mjs";
import { checkRoot, folderName, lastRoot } from "../agent/root.mjs";
import { Engine } from "../server/engine.mjs";
import { Bridge } from "../server/bridge.mjs";
import { Ledger } from "../server/ledger.mjs";
import { DatabaseSync } from "node:sqlite";

function world(t) {
  const dir = mkdtempSync(join(tmpdir(), "hub-root-")),
    key = randomBytes(32), actor = randomUUID();
  const engine = new Engine(dir, key.toString("hex")), ledger = new Ledger(dir);
  const db = new DatabaseSync(":memory:"), web = { bridge: new Bridge({ db }, "k") };
  const hubs = new Set(), calls = [];
  // `refuse(a)` answers a request instead of the VPS.
  const net = { down: false, refuse: () => "" };
  async function close(h) {
    clearInterval(h.poll); clearInterval(h.heartbeat);
    clearTimeout(h.timer); clearTimeout(h.debounce);
    // A round or a daily copy may still be running in the background.
    await h.connector.mirror.ticking;
    await h.log.syncing;
    while (h.log.saving) await new Promise((ok) => setTimeout(ok, 20));
    h.log.db.close();
    hubs.delete(h);
  }
  t.after(async () => {
    for (const h of hubs) await close(h);
    ledger.db.close(); db.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 6 });
  });
  const machine = (name) => {
    const base = join(dir, "profile-" + name), root = join(dir, "sync-" + name);
    mkdirSync(base, { recursive: true });
    const hub = new Hub(base, async (path, body) => {
      if (net.down) throw new TypeError("fetch failed");
      const a = JSON.parse(body);
      if (path === "/api/sync") return Response.json(ledger.sync(a));
      calls.push(name + ":" + a.op);
      const error = net.refuse(a);
      if (error) return Response.json({ error }, { status: 400 });
      const { bridge } = web;
      try {
        return Response.json(["pulse", "devices"].includes(a.op) ? bridge.peers(actor, a) : await engine.handle(actor, a));
      } catch (e) {
        return Response.json({ error: e.message }, { status: 400 });
      }
    }, key, true);
    hubs.add(hub);
    hub.member = "account-1";
    const file = (p) => join(root, p);
    const act = (action, a = {}, project = "Cá nhân") =>
      hub.dispatch({ op: "hybrid", project, action, ...a });
    return {
      hub, root, act, file,
      put(p, text) {
        mkdirSync(dirname(file(p)), { recursive: true });
        writeFileSync(file(p), text);
        const at = new Date(Date.now() - 60000);
        utimesSync(file(p), at, at);
      },
      get: (p) => (existsSync(file(p)) ? readFileSync(file(p), "utf8") : null),
      drop: (p) => unlinkSync(file(p)),
      async go(n = 1) {
        while (n--) { await hub.sync(); await hub.connector.mirror.tick(); }
        await hub.sync();
      },
      state: (project = "Cá nhân") => hub.connector.root.describe().projects.find((x) => x.name === project),
      restart: async () => (await close(hub), machine(name)),
    };
  };
  const cloud = async (path, project = "Cá nhân") =>
    (await engine.handle(actor, { op: "download", project })).files.find((f) => f.path === path)?.text ?? null;
  return { dir, machine, calls, net, engine, actor, web, db, cloud };
}
const start = async (m) => { await m.act("rootSet", { folder: m.root }); await m.go(2); };

test("one folder and one press keep every project equal on both machines", async (t) => {
  const { machine, calls } = world(t);
  const pc = machine("pc"), laptop = machine("laptop");
  await pc.hub.dispatch({ op: "project", project: "Web: bán hàng" });
  await start(pc);
  await start(laptop);
  assert.ok(existsSync(pc.file("Cá nhân")) && existsSync(pc.file("Web- bán hàng")));
  assert.ok(existsSync(laptop.file("Web- bán hàng")));
  pc.put("Web- bán hàng/src/a.js", "let a = 1;\n");
  await pc.go(); await laptop.go();
  assert.equal(laptop.get("Web- bán hàng/src/a.js"), "let a = 1;\n");
  laptop.put("Web- bán hàng/src/a.js", "let a = 2;\n");
  await laptop.go(); await pc.go();
  assert.equal(pc.get("Web- bán hàng/src/a.js"), "let a = 2;\n");
  // A folder dropped on one machine is a project on the other. An empty one is not.
  mkdirSync(laptop.file("New folder"));
  laptop.put("Công cụ/x.py", "print(1)\n");
  await laptop.go(2); await pc.go(2);
  assert.equal(pc.get("Công cụ/x.py"), "print(1)\n");
  assert.ok(!pc.hub.projects().includes("New folder"));
  // When nothing changed, one small question covers every project.
  await pc.go(2);
  calls.length = 0;
  await pc.go();
  assert.deepEqual(calls.filter((c) => c.startsWith("pc:")), ["pc:heads"]);
});
test("deletions travel with a copy kept, and an emptied folder waits", async (t) => {
  const { machine } = world(t);
  const pc = machine("pc"), laptop = machine("laptop");
  await start(pc); await start(laptop);
  for (const n of ["a", "b", "c"]) pc.put("Cá nhân/" + n + ".md", n + "\n");
  await pc.go(); await laptop.go();
  pc.drop("Cá nhân/a.md");
  await pc.go();
  // Seen once only: an editor may be replacing the file.
  await laptop.go();
  assert.equal(laptop.get("Cá nhân/a.md"), "a\n");
  await pc.go(); await laptop.go();
  assert.equal(laptop.get("Cá nhân/a.md"), null);
  const { items } = await laptop.act("mirrorHistory");
  assert.equal(items[0].paths[0], "a.md");
  await laptop.act("mirrorRestore", { id: items[0].id, path: "a.md", confirm: true });
  assert.equal(laptop.get("Cá nhân/a.md"), "a\n");
  assert.ok((await pc.act("mirrorHistory")).items.some((x) => x.paths[0] === "a.md"));
  utimesSync(laptop.file("Cá nhân/a.md"), 1, 1);
  await laptop.go(); await pc.go();
  assert.equal(pc.get("Cá nhân/a.md"), "a\n");
  // Deleted here but edited there: nobody loses the edit.
  pc.drop("Cá nhân/b.md"); laptop.put("Cá nhân/b.md", "sửa\n");
  await laptop.go(); await pc.go(2);
  assert.equal(pc.state("Cá nhân").mirror.conflicts[0].path, "b.md");
  assert.equal(laptop.get("Cá nhân/b.md"), "sửa\n");
  await pc.act("mirrorPick", { path: "b.md", keep: "cloud", confirm: true, ...(({ local, cloud }) => ({ local, cloud }))(pc.state("Cá nhân").mirror.conflicts[0]) });
  assert.equal(pc.get("Cá nhân/b.md"), "sửa\n");
  for (const n of ["a", "b", "c"]) pc.drop("Cá nhân/" + n + ".md");
  await pc.go(3); await laptop.go();
  assert.equal(pc.state("Cá nhân").mirror.held, 3);
  assert.equal(laptop.get("Cá nhân/c.md"), "c\n");
});
test("a lost folder or drive never deletes anything", async (t) => {
  const { machine, net } = world(t);
  const pc = machine("pc"), laptop = machine("laptop");
  await start(pc); await start(laptop);
  pc.put("Cá nhân/a.md", "a\n");
  await pc.go(); await laptop.go();
  renameSync(pc.root, pc.root + "-off");
  await pc.go(3);
  assert.match(pc.hub.connector.root.issue, /Không thấy thư mục đồng bộ/);
  assert.ok(!existsSync(pc.root));
  renameSync(pc.root + "-off", pc.root);
  renameSync(pc.file("Cá nhân"), join(pc.root, "..", "away"));
  await pc.go(3); await laptop.go();
  assert.ok(pc.state("Cá nhân").missing);
  assert.equal(laptop.get("Cá nhân/a.md"), "a\n");
  await pc.act("rootJoin");
  await pc.go();
  assert.equal(pc.get("Cá nhân/a.md"), "a\n");
  net.down = true;
  pc.put("Cá nhân/a.md", "offline\n");
  await pc.hub.connector.mirror.tick();
  assert.match(pc.state("Cá nhân").mirror.issue, /Mất kết nối/);
  net.down = false;
  await pc.go(); await laptop.go();
  assert.equal(laptop.get("Cá nhân/a.md"), "offline\n");
});
test("only an empty or known folder is accepted, and own folders stay untouched", async (t) => {
  const { machine, dir } = world(t);
  const pc = machine("pc");
  const full = join(dir, "full"), own = join(dir, "own");
  mkdirSync(full); writeFileSync(join(full, "x.txt"), "x");
  mkdirSync(own); writeFileSync(join(own, "code.js"), "own\n");
  await assert.rejects(pc.act("rootSet", { folder: full }), /đã có tệp/);
  await assert.rejects(pc.act("rootSet", { folder: "relative" }), /Chọn một thư mục/);
  await assert.rejects(pc.act("rootSet", { folder: pc.hub.dir }), /dành riêng/);
  await pc.hub.dispatch({ op: "project", project: "Riêng" });
  await pc.hub.dispatch({ op: "bind", project: "Riêng", folder: own });
  await start(pc);
  // A folder the user linked before is never uploaded without asking.
  assert.equal(pc.state("Riêng").inside, false);
  assert.equal(pc.state("Riêng").mirror, null);
  await pc.act("rootJoin", {}, "Riêng");
  await pc.go();
  assert.ok(pc.state("Riêng").inside && pc.state("Riêng").mirror);
  assert.equal(readFileSync(join(own, "code.js"), "utf8"), "own\n");
  assert.equal(pc.get("Riêng/code.js"), null);
  pc.put("Riêng/keep.md", "giữ\n"); writeFileSync(pc.file("loose.txt"), "x");
  await pc.go();
  assert.equal(pc.hub.connector.root.loose, 1);
  // Unlinked on purpose stays unlinked. Stopping leaves the files, and the same
  // folder can be used again after that.
  await pc.hub.dispatch({ op: "bind", project: "Riêng", folder: "" });
  await pc.go(2);
  assert.equal(pc.state("Riêng").folder, "");
  await pc.act("rootOff", { confirm: true });
  assert.equal(pc.get("Riêng/keep.md"), "giữ\n");
  await start(pc);
  assert.equal(pc.get("Riêng/keep.md"), "giữ\n");
  assert.equal(pc.state("Riêng").mirror.conflicts.length, 0);
  assert.throws(() => checkRoot(pc.root, pc.hub.dir, "account-2"), /tài khoản Finora khác/);
  assert.deepEqual(["CON", "a/b", "..x.", "Dự án?"].map(folderName), ["_CON", "a-b", "x", "Dự án-"]);
  assert.ok(readdirSync(pc.root).includes(".finora-sync"));
});
test("a name that only changes upper and lower case travels and blocks nothing", async (t) => {
  const { machine, cloud, engine, actor } = world(t);
  const pc = machine("pc"), laptop = machine("laptop");
  await start(pc); await start(laptop);
  pc.put("Cá nhân/Readme.md", "đọc\n"); pc.put("Cá nhân/Docs/A.md", "a\n"); pc.put("Cá nhân/b.md", "b\n");
  await pc.go(); await laptop.go();
  renameSync(pc.file("Cá nhân/Readme.md"), pc.file("Cá nhân/README.md"));
  renameSync(pc.file("Cá nhân/Docs"), pc.file("Cá nhân/docs"));
  pc.put("Cá nhân/b.md", "b 2\n");
  await pc.go();
  assert.equal(pc.state().mirror.issue, "");
  const { files } = await engine.handle(actor, { op: "download", project: "Cá nhân" });
  assert.deepEqual(files.map((f) => f.path).sort(), ["README.md", "b.md", "docs/A.md"]);
  await laptop.go();
  assert.equal(laptop.get("Cá nhân/b.md"), "b 2\n");
  assert.deepEqual(readdirSync(laptop.file("Cá nhân")).sort(), ["README.md", "b.md", "docs"]);
  // New name and new text at once.
  renameSync(laptop.file("Cá nhân/README.md"), laptop.file("Cá nhân/readme.md"));
  laptop.put("Cá nhân/readme.md", "đọc 2\n");
  await laptop.go(); await pc.go(2);
  assert.equal(await cloud("readme.md"), "đọc 2\n");
  assert.equal(await cloud("README.md"), null);
  assert.ok(readdirSync(pc.file("Cá nhân")).includes("readme.md"));
  assert.equal(pc.get("Cá nhân/readme.md"), "đọc 2\n");
  assert.deepEqual([pc, laptop].map((m) => m.state().mirror.state), ["ok", "ok"]);
});
test("off and on, stop and start, and a new pairing keep what is known", async (t) => {
  const { machine, dir } = world(t);
  let pc = machine("pc");
  const laptop = machine("laptop");
  await start(pc); await start(laptop);
  const names = Array.from({ length: 8 }, (_, i) => "Cá nhân/" + i + ".md");
  for (const n of names) pc.put(n, "1\n");
  await pc.go(); await laptop.go();
  const edit = async (text) => { for (const n of names) laptop.put(n, text); await laptop.go(); };
  await pc.act("mirrorOff");
  assert.equal(pc.state().mirror, null);
  await edit("2\n");
  await pc.go(2);
  assert.equal(pc.get(names[0]), "1\n");
  pc.drop(names[7]);
  await pc.act("rootJoin");
  await pc.go();
  assert.deepEqual(names.map(pc.get), Array(8).fill("2\n"));
  await pc.act("rootOff", { confirm: true });
  await edit("3\n");
  pc.put("Cá nhân/mine.md", "ở đây\n");
  // The next pairing offers this folder, and its files are known.
  assert.equal(pc.hub.connector.root.describe().suggestion, pc.root);
  assert.equal(lastRoot(join(dir)), pc.root);
  pc = await pc.restart();
  await start(pc);
  await pc.go();
  assert.deepEqual(names.map(pc.get), Array(8).fill("3\n"));
  assert.deepEqual(pc.state().mirror.conflicts, []);
  await laptop.go();
  assert.equal(laptop.get("Cá nhân/mine.md"), "ở đây\n");
});
test("choosing the same folder again repairs it, and nothing moves in a foreign one", async (t) => {
  const { machine, cloud } = world(t);
  const pc = machine("pc"), mark = pc.file(".finora-sync");
  await start(pc);
  pc.put("Cá nhân/a.md", "1\n");
  await pc.go();
  unlinkSync(mark);
  pc.put("Cá nhân/a.md", "2\n");
  await pc.go();
  assert.match(pc.hub.connector.root.issue, /Chọn lại thư mục/);
  assert.equal(await cloud("a.md"), "1\n");
  await pc.act("rootSet", { folder: pc.root });
  await pc.go(2);
  assert.equal(await cloud("a.md"), "2\n");
  assert.equal(pc.hub.connector.root.issue, "");
  // Another drive with the same letter.
  writeFileSync(mark, "account-2\n");
  pc.put("Cá nhân/a.md", "lạ\n");
  await pc.go(2);
  assert.equal(await cloud("a.md"), "2\n");
  assert.equal(pc.state().mirror.state, "error");
  assert.match(pc.hub.connector.mirror.report()[0].issue, /Chọn lại thư mục/);
  assert.equal((await pc.act("rootNow")).done, false);
  await assert.rejects(pc.act("rootSet", { folder: pc.root }), /tài khoản Finora khác/);
  // The whole folder was deleted. Choosing the same place brings the files back.
  rmSync(pc.root, { recursive: true });
  await pc.go();
  assert.match(pc.hub.connector.root.issue, /Không thấy thư mục đồng bộ/);
  await pc.act("rootSet", { folder: pc.root });
  await pc.go();
  assert.equal(pc.get("Cá nhân/a.md"), "2\n");
  assert.equal(pc.state().mirror.state, "ok");
});
test("a large change shows its files and direction, and can be applied or taken back", async (t) => {
  const { machine, cloud, net } = world(t);
  let pc = machine("pc");
  const laptop = machine("laptop");
  await start(pc); await start(laptop);
  const names = Array.from({ length: 30 }, (_, i) => "Cá nhân/m" + i + ".md");
  const all = (m) => new Set(names.map(m.get));
  for (const n of names) pc.put(n, "1\n");
  await pc.go(); await laptop.go();
  // Taken back: this PC gets the VPS text again, with one copy of all files.
  for (const n of names) pc.put(n, "2\n");
  await pc.go();
  let m = pc.state().mirror;
  assert.deepEqual([m.state, m.held, m.heldList.length, m.heldList[0].side, m.heldList[0].gone], ["held", 30, 30, "vps", undefined]);
  await assert.rejects(pc.act("mirrorHeld", { choice: "back" }), /không còn chờ/);
  await pc.act("mirrorHeld", { choice: "back", confirm: true });
  assert.deepEqual([...all(pc)], ["1\n"]);
  assert.equal(await cloud("m0.md"), "1\n");
  assert.equal((await pc.act("mirrorHistory")).items[0].paths.length, 30);
  // Applied while an AI works there, then a restart. The answer still counts.
  for (const n of names) pc.drop(n);
  pc.put("Cá nhân/other.md", "x\n");
  await pc.go(2);
  m = pc.state().mirror;
  assert.deepEqual([m.held, m.heldList[0]], [30, { path: "m0.md", side: "vps", gone: true }]);
  net.refuse = (a) => a.op === "upload" && "Dự án đang chạy.";
  await assert.rejects(pc.act("mirrorHeld", { choice: "apply", confirm: true }), /AI đang làm việc/);
  assert.deepEqual([pc.state().mirror.state, pc.state().mirror.issue], ["wait", ""]);
  net.refuse = () => "";
  pc = await pc.restart();
  await pc.go(2);
  assert.equal(await cloud("m0.md"), null);
  assert.equal(pc.state().mirror.state, "ok");
  // The other PC would lose 30 files. Its owner keeps them everywhere.
  await laptop.go();
  m = laptop.state().mirror;
  assert.deepEqual([m.held, m.heldList[0]], [30, { path: "m0.md", side: "here", gone: true }]);
  assert.deepEqual([...all(laptop)], ["1\n"]);
  await laptop.act("mirrorHeld", { choice: "back", confirm: true });
  assert.equal(await cloud("m29.md"), "1\n");
  assert.equal(laptop.state().mirror.state, "ok");
  for (const n of names) laptop.drop(n);
  await laptop.go(2);
  assert.equal((await laptop.act("mirrorHeld", { choice: "apply", confirm: true })).done, true);
  assert.equal(await cloud("m29.md"), null);
});
test("a run on the VPS is waiting, a read-only file names itself, and the others go on", async (t) => {
  const { machine, cloud, net } = world(t);
  const pc = machine("pc"), laptop = machine("laptop");
  await start(pc); await start(laptop);
  pc.put("Cá nhân/a.md", "1\n"); pc.put("Cá nhân/b.md", "1\n");
  await pc.go(); await laptop.go();
  net.refuse = (a) => a.op === "upload" && "Dự án đang chạy.";
  pc.put("Cá nhân/a.md", "2\n");
  assert.deepEqual(await pc.act("rootNow"), {
    ok: true, done: false, text: "AI đang làm việc trong Cá nhân. Hub đồng bộ tiếp khi xong.",
  });
  assert.deepEqual([pc.state().mirror.state, pc.state().mirror.issue], ["wait", ""]);
  net.refuse = () => "";
  pc.put("Cá nhân/b.md", "2\n");
  assert.equal((await pc.act("rootNow")).done, true);
  chmodSync(laptop.file("Cá nhân/a.md"), 0o444);
  await laptop.go(3);
  const { mirror } = laptop.state();
  assert.deepEqual([laptop.get("Cá nhân/a.md"), laptop.get("Cá nhân/b.md")], ["1\n", "2\n"]);
  assert.equal(mirror.state, "error");
  assert.match(mirror.issue, /a\.md.*Chỉ đọc/);
  assert.deepEqual(mirror.skippedList, [{ path: "a.md", why: "Đang để chế độ chỉ đọc" }]);
  // The website hears about it without the name of the file.
  assert.equal(laptop.hub.connector.mirror.report()[0].issue, "Có tệp chưa cập nhật được trên máy này.");
  pc.drop("Cá nhân/a.md");
  await pc.go(2); await laptop.go(2);
  assert.equal(await cloud("a.md"), null);
  assert.equal(laptop.get("Cá nhân/a.md"), "1\n");
  assert.equal((await laptop.act("mirrorHistory")).items.filter((x) => x.paths.includes("a.md")).length, 0);
  chmodSync(laptop.file("Cá nhân/a.md"), 0o666);
  await laptop.go();
  assert.equal(laptop.get("Cá nhân/a.md"), null);
  assert.equal(laptop.state().mirror.state, "ok");
});
test("the button says done only when it is done", async (t) => {
  const { machine, cloud, net } = world(t);
  const pc = machine("pc");
  await start(pc);
  // Saved this very second, as an editor does.
  writeFileSync(pc.file("Cá nhân/now.md"), "vừa lưu\n");
  assert.deepEqual(await pc.act("rootNow"), { ok: true, done: true, text: "Đã đồng bộ xong." });
  assert.equal(await cloud("now.md"), "vừa lưu\n");
  net.down = true;
  const v = await pc.act("rootNow");
  assert.equal(v.done, false);
  assert.match(v.text, /^Mất kết nối/);
  net.down = false;
  renameSync(pc.root, pc.root + "-off");
  assert.match((await pc.act("rootNow")).text, /Không thấy thư mục đồng bộ/);
});
test("what stays out is listed with its reason, and a lost project can leave this machine", async (t) => {
  const { machine, cloud, engine, actor, calls } = world(t);
  const pc = machine("pc"), laptop = machine("laptop");
  await pc.hub.dispatch({ op: "project", project: "Web" });
  await start(pc); await start(laptop);
  pc.put("Web/a.js", "1\n"); pc.put("Web/big.txt", "x".repeat(400001)); pc.put("Web/logo.png", "png");
  pc.put("Hợp đồng/a.docx", "docx"); pc.put("build/a.js", "1\n"); mkdirSync(pc.file("Trống"));
  await pc.go(2); await laptop.go(2);
  assert.deepEqual(pc.state("Web").mirror.skippedList.map((f) => f.path).sort(), ["big.txt", "logo.png"]);
  assert.ok(pc.state("Web").mirror.skippedList.every((f) => f.why));
  assert.deepEqual(pc.hub.connector.root.describe().ignored.map((x) => x.name).sort(), ["Hợp đồng", "build"]);
  assert.ok(!pc.hub.projects().includes("Trống"));
  // The AIs on the VPS get the names from every machine, each name once.
  const unseen = async () =>
    (await engine.handle(actor, { op: "info", project: "Web" })).withheld.map((f) => f.path).sort();
  assert.deepEqual(await unseen(), ["big.txt", "logo.png"]);
  laptop.put("Web/clip.mp4", "mp4");
  await laptop.go();
  assert.deepEqual(await unseen(), ["big.txt", "clip.mp4", "logo.png"]);
  pc.put("Web/big.txt", "1\n");
  await pc.go(2);
  calls.length = 0;
  await pc.go();
  assert.deepEqual([await unseen(), calls], [["clip.mp4", "logo.png"], ["pc:heads"]]);
  rmSync(pc.file("Web"), { recursive: true });
  await pc.go(2);
  assert.equal(pc.state("Web").mirror.state, "missing");
  await pc.act("mirrorOff", {}, "Web");
  await pc.go(2); await laptop.go();
  assert.deepEqual([pc.state("Web").folder, pc.state("Web").mirror, existsSync(pc.file("Web"))], ["", null, false]);
  assert.equal(laptop.get("Web/a.js"), "1\n");
  assert.equal(await cloud("a.js", "Web"), "1\n");
  await pc.act("rootJoin", {}, "Web");
  await pc.go();
  assert.equal(pc.get("Web/a.js"), "1\n");
});
test("machines stay in the list after a restart, tell their trouble and can be removed", async (t) => {
  const { machine, web, db } = world(t);
  const pc = machine("pc"), laptop = machine("laptop");
  await start(pc); await start(laptop);
  pc.put("Cá nhân/a.md", "1\n");
  await pc.go(); await laptop.go();
  rmSync(laptop.file("Cá nhân"), { recursive: true });
  await laptop.go();
  await laptop.act("configure", { name: "Máy xách tay" }); await pc.act("configure", { name: "Máy bàn" });
  await laptop.hub.connector.pulse(true); await pc.hub.connector.pulse(true);
  const me = pc.hub.connector.me, other = laptop.hub.connector.me;
  const list = async () => (await pc.act("state")).devices;
  assert.deepEqual((await list()).map((d) => [d.id, d.live]), [[me, true], [other, true]]);
  assert.match((await list())[1].mirror[0].issue, /Không thấy thư mục/);
  await assert.rejects(pc.act("forgetMachine", { id: other }), /đang kết nối/);
  // The service was updated. Nobody has reported again yet.
  web.bridge = new Bridge({ db }, "k");
  t.mock.method(Date, "now", (now => () => now() + 60000)(Date.now));
  const later = await list();
  assert.deepEqual(later.map((d) => [d.id, d.live]), [[me, false], [other, false]]);
  assert.equal(later[1].mirror[0].files, 1);
  assert.deepEqual((await pc.act("forgetMachine", { id: other })).devices.map((d) => d.id), [me]);
  web.bridge = new Bridge({ db }, "k");
  assert.deepEqual((await list()).map((d) => d.id), [me]);
  await laptop.hub.connector.pulse(true);
  assert.equal((await list()).length, 2);
});
