// One sync folder per machine: two real Hubs, the real website gate in front of
// the real AI service, folders on disk.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync,
  rmSync, unlinkSync, utimesSync, writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { Hub } from "../agent/hub.mjs";
import { checkRoot, folderName, lastRoot } from "../agent/root.mjs";
import { Engine } from "../server/engine.mjs";
import { createPortal, digest, Fault } from "../enterprise/service.mjs";
import { rooms } from "../enterprise/rooms.mjs";

async function world(t) {
  const dir = mkdtempSync(join(tmpdir(), "hub-root-")), token = () => randomBytes(32).toString("hex");
  const engine = new Engine(dir, token()), key = randomBytes(32), hubs = new Set(), calls = [];
  // `editing` names the project the AIs change now. `refuse(a)` answers instead of the VPS.
  const net = { down: false, editing: "", refuse: () => "" };
  let portal;
  const boot = () => {
    portal?.close();
    portal = createPortal(dir, key, (d, k, db) =>
      rooms(d, k, db, async (actor, a) => {
        const error = net.refuse(a);
        if (error) return Response.json({ error }, { status: 400 });
        // An approved edit holds the project the way the service marks it.
        if (net.editing) engine.jobs.set("held", { actor, project: "work-" + digest(net.editing), id: "held", locks: true, status: "running", steps: [], at: Date.now() });
        else engine.jobs.delete("held");
        try {
          return Response.json(await engine.handle(actor, a));
        } catch (e) {
          return Response.json({ error: e.message, kind: e.kind, stale: e.stale, account: e.account }, { status: 400 });
        }
      }));
  };
  boot();
  const ticket = token(), email = "owner@example.test", ip = "127.0.0.1";
  portal.bootstrap(email, digest(ticket));
  const ctx = { ip, setCookie(v) { this.cookie = v; } };
  ctx.sid = (await portal.act({
    op: "activate", email, ticket, proof: token(),
    wrapped: randomBytes(100).toString("base64"), pub: randomBytes(65).toString("base64"),
  }, ctx)).sid;
  const paired = {};
  for (const name of ["pc", "laptop"]) {
    const verifier = token();
    const { code } = await portal.act({ op: "hub", data: { op: "pairWindows", challenge: digest(verifier) } }, ctx);
    paired[name] = await portal.device({ op: "enroll", code, verifier, keep: true, name }, { ip });
  }
  const actor = paired.pc.id;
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
    portal.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 6 });
  });
  const machine = (name) => {
    const base = join(dir, "profile-" + name), root = join(dir, "sync-" + name), s = paired[name];
    mkdirSync(base, { recursive: true });
    const hub = new Hub(base, async (path, body) => {
      if (net.down) throw new TypeError("fetch failed");
      const op = path.slice(5), data = JSON.parse(body);
      if (op === "hybrid") calls.push(name + ":" + data.op);
      try {
        return Response.json(await portal.device({ op, data }, s));
      } catch (e) {
        // What enterprise/http.mjs answers.
        if (!(e instanceof Fault)) throw e;
        return Response.json({ error: e.message, ...e.more }, { status: e.status });
      }
    }, Buffer.from(s.vault, "hex"), true);
    hubs.add(hub);
    hub.member = s.id;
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
  const names = async (project = "Cá nhân") =>
    (await engine.handle(actor, { op: "download", project })).files.map((f) => f.path).sort();
  return { dir, machine, calls, net, engine, actor, boot, cloud, names };
}
const start = async (m) => { await m.act("rootSet", { folder: m.root }); await m.go(2); };

test("one folder and one press keep every project equal on both machines", async (t) => {
  const { machine, calls } = await world(t);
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
test("a folder named like a hidden project brings that project back, and no second one", async (t) => {
  const { machine } = await world(t);
  const pc = machine("pc"), laptop = machine("laptop");
  const names = ["Sổ tay", "Web: bán hàng", "Để dành"];
  const hide = (project) => laptop.hub.dispatch({ op: "project", project, hidden: true });
  const seen = (m) => [m.hub.projects().sort(), m.hub.hidden().sort()];
  for (const project of names) await laptop.hub.dispatch({ op: "project", project });
  await start(laptop);
  laptop.put("Sổ tay/a.md", "a\n"); laptop.put("Web- bán hàng/b.js", "b\n");
  await laptop.go();
  for (const project of names) await hide(project);
  await laptop.go();
  await start(pc);
  assert.deepEqual([seen(pc), readdirSync(pc.root).sort()], [[["Cá nhân"], [...names].sort()], [".finora-sync", "Cá nhân"]]);
  // An empty folder, and one in other letters without the sign Windows forbids.
  mkdirSync(pc.file("Sổ tay")); pc.put("web- BÁN HÀNG/c.js", "c\n");
  await pc.go(3); await laptop.go();
  const now = [["Cá nhân", "Sổ tay", "Web: bán hàng"], ["Để dành"]];
  assert.deepEqual([seen(pc), seen(laptop)], [now, now]);
  assert.deepEqual([pc.get("Sổ tay/a.md"), pc.get("web- BÁN HÀNG/b.js")], ["a\n", "b\n"]);
  assert.equal(laptop.get("Web- bán hàng/c.js"), "c\n");
  // A project that was hidden while its folder was here stays hidden after a stop.
  await hide("Sổ tay");
  await laptop.go(); await pc.go();
  await pc.act("rootOff", { confirm: true });
  await start(pc);
  assert.ok(pc.hub.hidden().includes("Sổ tay") && pc.state("Sổ tay").inside);
});
test("deletions travel with a copy kept, and an emptied folder waits", async (t) => {
  const { machine } = await world(t);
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
test("a file that is saved while its deletion arrives is not lost", async (t) => {
  const { machine } = await world(t);
  const pc = machine("pc"), laptop = machine("laptop"), { mirror } = pc.hub.connector, keep = mirror.keep.bind(mirror);
  await start(pc); await start(laptop);
  for (const n of ["a", "b", "c"]) pc.put("Cá nhân/" + n + ".md", "1\n");
  await pc.go(); await laptop.go();
  for (const n of ["a", "b"]) laptop.drop("Cá nhân/" + n + ".md");
  await laptop.go(2);
  // The copies are made, and then the owner saves one of the files.
  t.mock.method(mirror, "keep", (project, items, reason) => {
    keep(project, items, reason);
    if (items.length) pc.put("Cá nhân/b.md", "vừa lưu\n");
  });
  await pc.go(2);
  assert.deepEqual([pc.get("Cá nhân/a.md"), pc.get("Cá nhân/b.md")], [null, "vừa lưu\n"]);
  assert.deepEqual(pc.state().mirror.conflicts.map((f) => [f.path, f.kind]), [["b.md", "cloudGone"]]);
});
test("a Hub that dies while it deletes does not delete the file again when it is back", async (t) => {
  const { machine, cloud } = await world(t), laptop = machine("laptop");
  let pc = machine("pc");
  await start(pc); await start(laptop);
  pc.put("Cá nhân/a.md", "1\n"); pc.put("Cá nhân/b.md", "1\n");
  await pc.go(); await laptop.go();
  laptop.drop("Cá nhân/a.md");
  await laptop.go(2);
  // The PC is switched off after the file is gone and before the Hub can note it.
  const { mirror } = pc.hub.connector, swap = mirror.swap.bind(mirror);
  t.mock.method(mirror, "swap", (...a) => {
    const failed = swap(...a);
    t.mock.method(mirror, "save", () => { throw Error("off"); });
    return failed;
  });
  await pc.go();
  assert.equal(pc.get("Cá nhân/a.md"), null);
  pc = await pc.restart();
  // Meanwhile the owner took the file back on the laptop.
  laptop.put("Cá nhân/a.md", "1\n");
  await laptop.go(); await pc.go(3); await laptop.go();
  assert.deepEqual([pc.get("Cá nhân/a.md"), await cloud("a.md"), laptop.get("Cá nhân/a.md")], ["1\n", "1\n", "1\n"]);
});
test("a file and a folder of the same name change places on every machine", async (t) => {
  const { machine, names } = await world(t);
  const pc = machine("pc"), laptop = machine("laptop");
  const texts = (m) => ["Cá nhân/ghi", "Cá nhân/ghi/1.md", "Cá nhân/ghi.md", "Cá nhân/ghi.md/1.md"].map((p) => {
    try { return m.get(p); } catch { return "folder"; }
  });
  await start(pc); await start(laptop);
  pc.put("Cá nhân/ghi.md", "1\n"); pc.put("Cá nhân/x.md", "x\n");
  await pc.go(); await laptop.go();
  pc.drop("Cá nhân/ghi.md"); pc.put("Cá nhân/ghi.md/1.md", "2\n");
  // In one step, so the VPS never holds both.
  await pc.go();
  assert.deepEqual(await names(), ["ghi.md/1.md", "x.md"]);
  await laptop.go();
  assert.deepEqual([texts(laptop), laptop.state().mirror.state], [[null, null, "folder", "2\n"], "ok"]);
  assert.deepEqual((await laptop.act("mirrorHistory")).items[0].paths, ["ghi.md"]);
  rmSync(laptop.file("Cá nhân/ghi.md"), { recursive: true }); laptop.put("Cá nhân/ghi.md", "3\n");
  await laptop.go();
  assert.deepEqual(await names(), ["ghi.md", "x.md"]);
  // A folder below without a file holds nothing back.
  mkdirSync(pc.file("Cá nhân/ghi.md/cũ"));
  await pc.go();
  assert.deepEqual([texts(pc), pc.state().mirror.state], [[null, null, "3\n", null], "ok"]);
  // Something else lies in the folder here. It stays, and the owner hears why.
  pc.drop("Cá nhân/ghi.md"); pc.put("Cá nhân/ghi.md/1.md", "4\n"); pc.put("Cá nhân/ghi.md/anh.png", "png");
  await pc.go(); await laptop.go();
  rmSync(laptop.file("Cá nhân/ghi.md"), { recursive: true }); laptop.put("Cá nhân/ghi.md", "5\n");
  await laptop.go(); await pc.go(2);
  assert.equal(pc.state().mirror.issue, "Chưa cập nhật được ghi.md. Đổi tên tệp hoặc thư mục đang trùng tên, Hub sẽ tự thử lại.");
  renameSync(pc.file("Cá nhân/ghi.md"), pc.file("Cá nhân/ghi cũ"));
  await pc.go();
  assert.deepEqual([pc.get("Cá nhân/ghi.md"), pc.get("Cá nhân/ghi cũ/anh.png"), pc.state().mirror.state], ["5\n", "png", "ok"]);
});
test("a lost folder or drive never deletes anything", async (t) => {
  const { machine, net } = await world(t);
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
  const { machine, dir } = await world(t);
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
  // A folder of its own that synced before and is gone keeps nobody from starting anew.
  const lost = join(dir, "lost");
  mkdirSync(lost); writeFileSync(join(lost, "b.md"), "b\n");
  await pc.hub.dispatch({ op: "project", project: "Cũ" });
  await pc.hub.dispatch({ op: "bind", project: "Cũ", folder: lost });
  const { mirror } = pc.hub.connector;
  mirror.cfg[mirror.id("Cũ")] = { project: "Cũ", folder: lost, files: {}, fresh: true, skip: [], auto: false };
  await mirror.now("Cũ");
  await pc.go();
  renameSync(lost, lost + "-off");
  await mirror.pass("Cũ");
  assert.equal(pc.state("Cũ").mirror.state, "missing");
  await pc.act("rootJoin", {}, "Cũ");
  await pc.go(2);
  assert.equal(pc.get("Cũ/b.md"), "b\n");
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
// A Hub from before knows names letter by letter, but its disk does not. It takes
// a second spelling on the VPS for a deleted file, and then deletes it everywhere.
test("a name keeps its upper and lower case on the VPS and on every machine, and the content arrives", async (t) => {
  const { machine, calls, cloud, names } = await world(t);
  const pc = machine("pc"), laptop = machine("laptop");
  const uploads = () => calls.filter((c) => c.endsWith(":upload")).length;
  await start(pc); await start(laptop);
  pc.put("Cá nhân/Readme.md", "đọc\n"); pc.put("Cá nhân/Docs/A.md", "a\n");
  await pc.go(); await laptop.go();
  const before = uploads();
  renameSync(pc.file("Cá nhân/Readme.md"), pc.file("Cá nhân/README.md"));
  renameSync(pc.file("Cá nhân/Docs"), pc.file("Cá nhân/docs"));
  await pc.go(2); await laptop.go(2); await pc.go();
  assert.equal(uploads(), before);
  // Edits on both sides and a new file in the folder that is spelled in two ways.
  pc.put("Cá nhân/README.md", "đọc 2\n"); pc.put("Cá nhân/docs/new.md", "mới\n");
  await pc.go(); await laptop.go();
  assert.equal(laptop.get("Cá nhân/Readme.md"), "đọc 2\n");
  laptop.put("Cá nhân/Docs/A.md", "a 2\n");
  await laptop.go(); await pc.go();
  assert.equal(pc.get("Cá nhân/docs/A.md"), "a 2\n");
  assert.equal(await cloud("Docs/new.md"), "mới\n");
  assert.deepEqual(await names(), ["Docs/A.md", "Docs/new.md", "Readme.md"]);
  assert.deepEqual([pc, laptop].map((m) => readdirSync(m.file("Cá nhân")).sort()), [["README.md", "docs"], ["Docs", "Readme.md"]]);
  assert.deepEqual([pc, laptop].map((m) => m.state().mirror.state), ["ok", "ok"]);
});
test("a file that comes back has the name it had on the VPS", async (t) => {
  const { machine, names } = await world(t);
  const pc = machine("pc"), laptop = machine("laptop"), all = ["Docs/a.md", "Docs/b.md"];
  await start(pc); await start(laptop);
  for (const p of all) laptop.put("Cá nhân/" + p, p + "\n");
  await laptop.go(); await pc.go();
  renameSync(pc.file("Cá nhân/Docs"), pc.file("Cá nhân/docs"));
  renameSync(pc.file("Cá nhân/docs/a.md"), pc.file("Cá nhân/docs/A.md"));
  await pc.go();
  // Deleted here or by the other machine, and taken from the kept copies.
  for (const m of [pc, laptop]) {
    m.drop("Cá nhân/Docs/a.md");
    await m.go(2); await pc.go();
    assert.deepEqual([await names(), pc.get("Cá nhân/docs/A.md")], [["Docs/b.md"], null]);
    const [{ id, paths: [path] }] = (await pc.act("mirrorHistory")).items;
    await pc.act("mirrorRestore", { id, path, confirm: true });
    pc.put("Cá nhân/" + path, pc.get("Cá nhân/" + path));
    await pc.go(); await laptop.go();
    assert.deepEqual(await names(), all);
  }
  // Deleted, and made again later with other letters. A Hub from before that was off knows only the first name.
  pc.drop("Cá nhân/Docs/a.md");
  await pc.go(2); await laptop.go();
  assert.deepEqual(await names(), ["Docs/b.md"]);
  pc.put("Cá nhân/Docs/A.md", "a\n");
  await pc.go(); await laptop.go();
  assert.deepEqual(await names(), all);
  // The whole project was emptied elsewhere, and this machine takes it back.
  renameSync(pc.file("Cá nhân/Docs/a.md"), pc.file("Cá nhân/Docs/A.md"));
  await pc.go();
  for (const p of all) laptop.drop("Cá nhân/" + p);
  await laptop.go(2);
  await laptop.act("mirrorHeld", { choice: "apply", confirm: true });
  await pc.go();
  assert.deepEqual([await names(), pc.state().mirror.held], [[], 2]);
  await pc.act("mirrorHeld", { choice: "back", confirm: true });
  assert.deepEqual(await names(), all);
});
test("off and on, stop and start, and a new pairing keep what is known", async (t) => {
  const { machine, dir } = await world(t);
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
test("a damaged settings file is set aside, and the Hub opens and asks for the folder", async (t) => {
  const { machine, cloud, names } = await world(t);
  let pc = machine("pc");
  const laptop = machine("laptop"), root = () => pc.hub.connector.root.describe();
  await start(pc); await start(laptop);
  pc.put("Cá nhân/a.md", "1\n"); pc.put("Cá nhân/b.md", "b\n");
  await pc.go(); await laptop.go();
  let old = "1\n";
  for (const [i, name] of ["bindings.json", "connector.json", "mirror-off.json", "mirror.json"].entries()) {
    const file = join(pc.hub.dir, name), bad = Buffer.alloc(i * 20);
    // Often the disk was full, and it still is when the Hub opens.
    const full = i ? ["connector.json.next", "mirror-off.json.next"].map((x) => join(pc.hub.dir, x)) : [];
    laptop.put("Cá nhân/a.md", name);
    await laptop.go();
    writeFileSync(file, bad);
    for (const x of full) mkdirSync(x);
    pc = await pc.restart();
    for (const x of full) rmSync(x, { recursive: true });
    const aside = readdirSync(pc.hub.dir).filter((x) => x.startsWith(name + "."));
    assert.deepEqual(aside.map((x) => readFileSync(join(pc.hub.dir, x))), [bad]);
    // Nothing moves, also after the next start, until the folder is chosen again.
    pc.drop("Cá nhân/b.md");
    await pc.go(3);
    pc = await pc.restart();
    await pc.go();
    assert.deepEqual([root().folder, pc.get("Cá nhân/a.md"), await names()], [pc.root, old, ["a.md", "b.md"]]);
    assert.match(root().issue, /^Hub không đọc được cài đặt đồng bộ trên máy này\. Chọn lại thư mục/);
    await pc.act("rootSet", { folder: root().folder });
    await pc.go(2);
    assert.deepEqual([root().issue, pc.get("Cá nhân/b.md"), await names()], ["", "b\n", ["a.md", "b.md"]]);
    old = pc.get("Cá nhân/a.md");
    if (name !== "mirror.json") assert.equal(old, name);
  }
  // Without the list of what was equal, two different texts wait for the owner.
  assert.deepEqual([old, await cloud("a.md"), pc.state().mirror.conflicts.map((f) => f.kind)], ["mirror-off.json", "mirror.json", ["both"]]);
});
test("a project that could not be saved on this machine is tried again", async (t) => {
  const { machine } = await world(t);
  const pc = machine("pc"), laptop = machine("laptop"), file = join(pc.hub.dir, "bindings.json");
  await start(pc); await start(laptop);
  laptop.put("Mới/a.md", "1\n");
  await laptop.go(2);
  // Replaced as a whole and not written over, so a full disk leaves the old one.
  linkSync(file, file + ".old");
  const before = readFileSync(file, "utf8");
  t.mock.method(pc.hub, "saveBindings", () => { throw Error("ENOSPC"); }, { times: 1 });
  await pc.go();
  assert.match(pc.hub.connector.root.issue, /^Không tạo được thư mục Mới\./);
  await pc.go(2);
  assert.deepEqual([pc.hub.connector.root.issue, pc.get("Mới/a.md")], ["", "1\n"]);
  assert.deepEqual([readFileSync(file + ".old", "utf8"), readFileSync(file, "utf8").includes("Mới")], [before, true]);
});
test("choosing the same folder again repairs it, and nothing moves in a foreign one", async (t) => {
  const { machine, cloud } = await world(t);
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
  const { machine, cloud, net } = await world(t);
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
  net.editing = "Cá nhân";
  await assert.rejects(pc.act("mirrorHeld", { choice: "apply", confirm: true }), /AI đang làm việc/);
  assert.deepEqual([pc.state().mirror.state, pc.state().mirror.issue], ["wait", ""]);
  net.editing = "";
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
test("the question about an emptied folder stays open until it is answered", async (t) => {
  const { machine, names } = await world(t);
  let pc = machine("pc");
  const laptop = machine("laptop"), all = ["a.md", "b.md", "c.md", "d.md"];
  const here = (m) => all.filter((n) => m.get("Cá nhân/" + n) !== null);
  const open = async () => [pc.state().mirror.held, pc.state().mirror.conflicts.length, await names()];
  await start(pc); await start(laptop);
  for (const n of all) pc.put("Cá nhân/" + n, "1\n");
  await pc.go(); await laptop.go();
  // One of the files changed elsewhere, and the Hub looks while the others are being deleted.
  laptop.put("Cá nhân/a.md", "2\n");
  await laptop.go();
  for (const n of ["a.md", "b.md"]) pc.drop("Cá nhân/" + n);
  await pc.go();
  for (const n of ["c.md", "d.md"]) pc.drop("Cá nhân/" + n);
  await pc.go();
  assert.deepEqual(await names(), all);
  await pc.go();
  assert.deepEqual(await open(), [3, 1, all]);
  // Fewer files are missing now. That is no answer for the others, also not after a restart.
  await pc.act("mirrorPick", { path: "a.md", keep: "cloud", confirm: true, local: null, cloud: pc.state().mirror.conflicts[0].cloud });
  await pc.go(2);
  assert.deepEqual(await open(), [3, 0, all]);
  pc = await pc.restart();
  assert.equal(pc.state().mirror.held, 3);
  pc.put("Cá nhân/b.md", "1\n");
  await pc.go(3);
  assert.deepEqual(await open(), [2, 0, all]);
  await pc.act("mirrorHeld", { choice: "back", confirm: true });
  assert.deepEqual([here(pc), await names(), pc.state().mirror.state], [all, all, "ok"]);
  // The other way round: all were deleted elsewhere, and one of them was changed here.
  pc.put("Cá nhân/a.md", "3\n");
  for (const n of all) laptop.drop("Cá nhân/" + n);
  await laptop.go(2);
  await laptop.act("mirrorHeld", { choice: "apply", confirm: true });
  await pc.go(2);
  assert.deepEqual([here(pc), await open()], [all, [3, 1, []]]);
});
test("a run on the VPS is waiting, a read-only file names itself, and the others go on", async (t) => {
  const { machine, cloud, net } = await world(t);
  const pc = machine("pc"), laptop = machine("laptop");
  await start(pc); await start(laptop);
  pc.put("Cá nhân/a.md", "1\n"); pc.put("Cá nhân/b.md", "1\n");
  await pc.go(); await laptop.go();
  pc.put("Cá nhân/a.md", "2\n");
  // The VPS before this release tells it only in words.
  for (const busy of [{ editing: "Cá nhân" }, { refuse: (a) => a.op === "upload" && "Dự án đang chạy." }]) {
    Object.assign(net, { editing: "" }, busy);
    assert.deepEqual(await pc.act("rootNow"), {
      ok: true, done: false, text: "AI đang làm việc trong Cá nhân. Hub đồng bộ tiếp khi xong.",
    });
    assert.deepEqual([pc.state().mirror.state, pc.state().mirror.issue], ["wait", ""]);
  }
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
  const { machine, cloud, net } = await world(t);
  const pc = machine("pc");
  await start(pc);
  // Saved this very second, as an editor does.
  writeFileSync(pc.file("Cá nhân/now.md"), "vừa lưu\n");
  assert.deepEqual(await pc.act("rootNow"), { ok: true, done: true, text: "Đã đồng bộ xong." });
  assert.equal(await cloud("now.md"), "vừa lưu\n");
  // A later version holds a password. It stays here, and the button says so.
  writeFileSync(pc.file("Cá nhân/now.md"), 'password: "Hunter2!"\n');
  const kept = await pc.act("rootNow");
  assert.deepEqual([kept.done, await cloud("now.md")], [false, "vừa lưu\n"]);
  assert.equal(kept.text, "Cá nhân: Chưa gửi được bản mới của now.md. Có khóa hoặc mật khẩu ở dòng 1. VPS còn giữ bản cũ.");
  net.down = true;
  const v = await pc.act("rootNow");
  assert.equal(v.done, false);
  assert.match(v.text, /^Mất kết nối/);
  net.down = false;
  renameSync(pc.root, pc.root + "-off");
  assert.match((await pc.act("rootNow")).text, /Không thấy thư mục đồng bộ/);
});
test("a newer text that may not leave this PC is no equal file, and the AIs hear of it", async (t) => {
  const { machine, cloud, engine, actor, calls } = await world(t), pc = machine("pc"), why = "Có khóa hoặc mật khẩu ở dòng 2";
  const heard = async () => (await engine.handle(actor, { op: "info", project: "Cá nhân" })).withheld;
  await start(pc);
  for (const n of ["a.md", "b.md", "c.md"]) pc.put("Cá nhân/" + n, "1\n");
  await pc.go();
  pc.put("Cá nhân/a.md", 'a\npassword: "Hunter2!"\n'); pc.put("Cá nhân/b.md", "x".repeat(3000001));
  // Nobody can say whether this one is newer.
  linkSync(pc.file("Cá nhân/c.md"), pc.file("c"));
  await pc.go();
  const { last } = pc.state().mirror;
  await pc.go(2);
  let m = pc.state().mirror;
  assert.deepEqual([await cloud("a.md"), m.state, m.last], ["1\n", "error", last]);
  assert.equal(m.issue, "Chưa gửi được bản mới của a.md và 1 tệp khác. " + why + ". VPS còn giữ bản cũ.");
  assert.deepEqual(m.skippedList.map((f) => f.why), [why + ". VPS còn giữ bản cũ", "Lớn hơn 400 KB. VPS còn giữ bản cũ", "Là liên kết tới nơi khác"]);
  assert.equal(pc.hub.connector.mirror.report()[0].issue, "Có tệp đã đổi nhưng chưa gửi được lên VPS.");
  assert.deepEqual(await heard(), [{ path: "a.md (bản mới hơn)", why }, { path: "b.md (bản mới hơn)", why: "Lớn hơn 400 KB" }]);
  // Told once is enough, also while it stays so.
  calls.length = 0;
  await pc.go();
  assert.deepEqual(calls, ["pc:heads"]);
  for (const n of ["a.md", "b.md"]) pc.put("Cá nhân/" + n, "2\n");
  await pc.go();
  m = pc.state().mirror;
  assert.deepEqual([await cloud("a.md"), await cloud("b.md"), m.state, m.last > last, await heard()], ["2\n", "2\n", "ok", true, []]);
  // Repaired while sync was off. The AIs must not go on hearing of it.
  pc.put("Cá nhân/a.md", 'a\npassword: "Hunter2!"\n');
  await pc.go();
  assert.equal((await heard()).length, 1);
  await pc.act("rootOff", { confirm: true });
  pc.put("Cá nhân/a.md", "3\n");
  await pc.act("rootSet", { folder: pc.root });
  await pc.go(2);
  assert.deepEqual([await cloud("a.md"), await heard()], ["3\n", []]);
});
test("a file with a problem is named before many pictures", async (t) => {
  const { machine, engine, actor } = await world(t), pc = machine("pc");
  await start(pc);
  for (let i = 0; i < 120; i++) pc.put("Cá nhân/" + i + ".png", "png");
  for (let i = 0; i < 8; i++) pc.put("Cá nhân/" + i + ".md", "x".repeat(390000));
  await pc.go(2);
  const { withheld } = await engine.handle(actor, { op: "info", project: "Cá nhân" });
  assert.deepEqual([withheld.length, /^\d\.md$/.test(withheld[0].path)], [100, true], withheld[0].path);
});
test("too many requests in one minute are not told as a lost connection", async (t) => {
  const { machine, cloud } = await world(t), pc = machine("pc");
  await start(pc);
  pc.put("Cá nhân/a.md", "1\n");
  const ask = () => pc.hub.connector.rpc("heads", { projects: [] });
  for (let i = 0; i < 160; i++) await ask().catch(() => {});
  await assert.rejects(ask(), /Quá nhiều yêu cầu/);
  const v = await pc.act("rootNow");
  assert.equal(v.done, false);
  assert.match(v.text, /Có quá nhiều thay đổi cùng lúc\. Hub gửi tiếp sau một phút\.$/);
  assert.equal(await cloud("a.md"), null);
});
test("what stays out is listed with its reason, and a lost project can leave this machine", async (t) => {
  const { machine, cloud, engine, actor, calls } = await world(t);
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
test("names the VPS did not take are no failed sync, and follow later", async (t) => {
  const { machine, engine, actor, net, calls } = await world(t);
  const pc = machine("pc"), laptop = machine("laptop");
  await start(pc); await start(laptop);
  const heard = async () => (await engine.handle(actor, { op: "info", project: "Cá nhân" })).withheld.map((f) => f.path);
  net.refuse = (a) => a.op === "upload" && a.withheld && !a.files.length && "Không nhận được danh sách.";
  pc.put("Cá nhân/a.md", "1\n"); pc.put("Cá nhân/logo.png", "png");
  assert.deepEqual(await pc.act("rootNow"), { ok: true, done: true, text: "Đã đồng bộ xong." });
  await pc.go(2); await laptop.go();
  const { state, issue, last } = pc.state().mirror;
  assert.deepEqual([state, issue, last > 0, laptop.get("Cá nhân/a.md")], ["ok", "", true, "1\n"]);
  assert.equal(pc.hub.connector.mirror.report()[0].issue, undefined);
  assert.deepEqual(await heard(), []);
  net.refuse = () => "";
  await pc.go();
  assert.deepEqual([await heard(), pc.state().mirror.state], [["logo.png"], "ok"]);
  // Told once is enough.
  await pc.go();
  calls.length = 0;
  await pc.go();
  assert.deepEqual(calls, ["pc:heads"]);
});
test("machines stay in the list after a restart, tell their trouble and can be removed", async (t) => {
  const { machine, boot } = await world(t);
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
  boot();
  t.mock.method(Date, "now", (now => () => now() + 60000)(Date.now));
  const later = await list();
  assert.deepEqual(later.map((d) => [d.id, d.live]), [[me, false], [other, false]]);
  assert.equal(later[1].mirror[0].files, 1);
  assert.deepEqual((await pc.act("forgetMachine", { id: other })).devices.map((d) => d.id), [me]);
  boot();
  assert.deepEqual((await list()).map((d) => d.id), [me]);
  await laptop.hub.connector.pulse(true);
  assert.equal((await list()).length, 2);
});
