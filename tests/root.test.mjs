// One sync folder per machine: two real Hubs, one VPS copy, folders on disk.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync,
  rmSync, unlinkSync, utimesSync, writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { Hub } from "../agent/hub.mjs";
import { checkRoot, folderName } from "../agent/root.mjs";
import { Engine } from "../server/engine.mjs";
import { Bridge } from "../server/bridge.mjs";
import { Ledger } from "../server/ledger.mjs";
import { DatabaseSync } from "node:sqlite";

function world(t) {
  const dir = mkdtempSync(join(tmpdir(), "hub-root-")),
    key = randomBytes(32), actor = randomUUID();
  const engine = new Engine(dir, key.toString("hex")), ledger = new Ledger(dir);
  const db = new DatabaseSync(":memory:"), bridge = new Bridge({ db }, "k");
  const hubs = [], calls = [];
  const net = { down: false };
  t.after(async () => {
    for (const h of hubs) {
      clearInterval(h.poll); clearInterval(h.heartbeat);
      clearTimeout(h.timer); clearTimeout(h.debounce);
      // A round or a daily copy may still be running in the background.
      await h.connector.mirror.ticking;
      await h.log.syncing;
      while (h.log.saving) await new Promise((ok) => setTimeout(ok, 20));
      h.log.db.close();
    }
    ledger.db.close(); db.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 6 });
  });
  const machine = (name) => {
    const base = join(dir, "profile-" + name), root = join(dir, "sync-" + name);
    mkdirSync(base);
    const hub = new Hub(base, async (path, body) => {
      if (net.down) throw new TypeError("fetch failed");
      const a = JSON.parse(body);
      if (path === "/api/sync") return Response.json(ledger.sync(a));
      calls.push(name + ":" + a.op);
      try {
        return Response.json(["pulse", "devices"].includes(a.op) ? bridge.peers(actor, a) : await engine.handle(actor, a));
      } catch (e) {
        return Response.json({ error: e.message }, { status: 400 });
      }
    }, key, true);
    hubs.push(hub);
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
      state: (project) => hub.connector.root.describe().projects.find((x) => x.name === project),
    };
  };
  return { dir, machine, calls, net, engine, actor };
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
