// Every setting can be stored while AIs work. What they stand on changes when they are done.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { digest } from "../server/files.mjs";
import { start, world } from "./pair-world.mjs";
import { person, project, until } from "./run-world.mjs";

const only = { skip: process.platform !== "win32" };
async function make(t) {
  const w = await world(t, undefined, true, true), pc = w.machine("pc"), { hub } = pc, { desk } = hub.connector;
  await hub.dispatch({ op: "project", project });
  await start(pc);
  const mai = person("Mai", "codex", { checked: Date.now() });
  desk.scope(desk.actor).save("profiles", [mai]);
  const folder = hub.connector.binding(project), place = { project, folder, device: hub.log.device }, id = "work-" + digest(project);
  return {
    hub, desk, mai, folder, place, id, w,
    // An AI at work, as the Hub sees it.
    begin() {
      hub.runs.set("held", { project, folder, controller: new AbortController() });
      desk.jobs.set("held", { id: "held", actor: desk.actor, project: id, profile: mai.id, status: "running", at: Date.now(), steps: [] });
      assert(desk.busy);
    },
    end() {
      hub.runs.delete("held");
      desk.jobs.delete("held");
      hub.ping();
    },
    names: () => desk.scope(desk.actor).load("profiles", []).map((p) => p.name),
  };
}

test("time, queue, rights, tools and SQL are stored while an AI works", only, async (t) => {
  const { hub, desk, place, id, mai, begin, end } = await make(t);
  begin();
  const work = desk.workload({ ...place, action: "status" });
  assert.equal(desk.workload({ ...place, action: "save", confirmed: true, config: { ...work, mode: "long", slots: 3, leave: { [mai.id]: 20 } } }).mode, "long");
  assert.deepEqual([desk.queue.slots, desk.workload({ ...place, action: "status" }).leave[mai.id]], [3, 20]);
  const connection = { server: "demo", database: "Demo", auth: "windows", user: "", password: "", label: "Thử", mask: "", trust: false };
  assert.equal(desk.sql({ ...place, action: "save", confirmed: true, connection }).database, "Demo");
  assert.deepEqual(desk.sql({ ...place, action: "remove", confirmed: true }), {});
  for (const level of ["read", "draft", "auto", "read", "draft"]) {
    await desk.selectAccess({ ...place, level });
    assert.deepEqual([desk.level(project), desk.auto(project)], [level === "auto" ? "draft" : level, level === "auto"]);
  }
  assert.equal((await desk.extensions({ ...place, action: "web", on: false }, async () => true)).web, false);
  // An account can be left out of the project from the next step on.
  await hub.dispatch({ op: "hybrid", project, action: "account", id: mai.id, actionType: "toggle", enabled: false });
  assert.equal(desk.accounts(desk.scope(desk.actor), id)[0].enabled, false);
  // A window with full rights would write to the folder at the same time.
  await assert.rejects(desk.selectAccess({ ...place, level: "full", warning: true }, async () => true), /AI đang làm việc/);
  end();
});

test("a folder and a name chosen meanwhile wait, and are used when the AI is done", only, async (t) => {
  const { hub, folder, mai, w, begin, end, names } = await make(t), next = join(w.dir, "ma-nguon");
  mkdirSync(next);
  begin();
  assert.match((await hub.dispatch({ op: "bind", project, folder: next })).later, /ngay khi AI làm xong/);
  assert.equal(hub.connector.binding(project), folder);
  const rename = { op: "hybrid", project, action: "account", id: mai.id, actionType: "rename", previous: "Mai", name: "Lan" };
  assert.match((await hub.dispatch(rename)).later, /Hub đổi tên Mai thành Lan/);
  assert.deepEqual(names(), ["Mai"]);
  // The engine asks about the account and not about the project.
  await assert.rejects(hub.dispatch({ op: "hybrid", project, action: "drop", id: mai.id }), /Mai đang làm việc/);
  assert.deepEqual((await hub.dispatch({ op: "view", project })).later.map((x) => x.kind).sort(), ["account", "folder"]);
  // Kept on the disk as well, for a Hub that closes before.
  const files = readdirSync(hub.dir).filter((f) => f.endsWith(".json")).map((f) => readFileSync(join(hub.dir, f), "utf8"));
  assert(files.some((text) => text.includes("ngay khi AI làm xong")));
  await hub.later.settle();
  assert.equal(hub.connector.binding(project), folder, "still at work");
  end();
  await until(() => hub.connector.binding(project) === next && names()[0] === "Lan", "applied");
  assert.deepEqual(hub.later.list(), []);
});

test("the last choice counts, the folder of now takes it back, and one that is gone is said once", only, async (t) => {
  const { hub, folder, w, begin, end } = await make(t), dirs = ["mot", "hai"].map((n) => join(w.dir, n));
  const bind = (folder) => hub.dispatch({ op: "bind", project, folder });
  dirs.forEach((d) => mkdirSync(d));
  begin();
  for (const d of dirs) await bind(d);
  assert.equal(hub.later.list().length, 1);
  await bind(folder);
  assert.deepEqual(hub.later.list(), []);
  await bind(dirs[1]);
  end();
  await until(() => hub.connector.binding(project) === dirs[1], "the last one");
  begin();
  await bind(dirs[0]);
  rmSync(dirs[0], { recursive: true });
  end();
  await until(() => /Chưa làm được/.test(hub.issue), "said");
  assert.deepEqual([hub.later.list(), hub.connector.binding(project)], [[], dirs[1]]);
});
