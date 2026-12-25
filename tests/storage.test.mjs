// What the Hub keeps on a PC: measured, tidied by itself, and gone when the
// owner starts anew. Invented files only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Hub } from "../agent/hub.mjs";
import { digest } from "../server/files.mjs";
import { settings } from "../agent/settings.mjs";
import { world } from "./pair-world.mjs";
import { person, until } from "./run-world.mjs";

const project = "Quán Mây", other = "Đồ chơi", days = 86400000;
async function pc(t) {
  const w = await world(t, Hub, true), m = w.machine("pc"), { hub } = m, { desk } = hub.connector, { storage, dir: ai } = desk;
  hub.inbox.home = join(w.dir, "home");
  const s = desk.scope(desk.actor), who = person("Mây");
  s.save("profiles", [who]);
  const put = (path, age = 0, size = 1000) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, "x".repeat(size));
    const at = new Date(Date.now() - age * days);
    utimesSync(path, at, at);
    return path;
  };
  for (const name of [project, other]) {
    await hub.dispatch({ op: "project", project: name });
    mkdirSync(join(w.dir, name), { recursive: true });
    await hub.dispatch({ op: "bind", project: name, folder: join(w.dir, name) });
  }
  const [mine, toys] = [project, other].map((name) => storage.projects().find((p) => p.name === name)), home = join(ai, who.id);
  return { w, hub, desk, storage, ai, s, put, mine, toys, home, auth: put(join(home, ".codex", "auth.json"), 90) };
}
const look = async (hub, more) => {
  const ask = (x) => settings(hub, project, { action: "storage", ...x });
  await ask(more);
  await until(async () => (await ask()).busy === false && (await ask()).at, "the measuring");
  return ask();
};

test("the page tells what takes the room, and the programs of Windows are only looked at", async (t) => {
  const { hub, put, mine, home, ai, s, storage } = await pc(t);
  put(join(home, ".codex/sessions/2026/12/25/a.jsonl"), 0, 5000);
  put(join(ai, "copy-" + mine.id, "a.txt"), 0, 7000);
  put(join(ai, "copy-" + mine.id + ".json"), 0, 100);
  put(join(ai, "copy-" + "0".repeat(64), "b.txt"), 0, 300);
  const own = put(join(hub.inbox.home, ".codex/sessions/b.jsonl"), 400, 9000);
  s.save("run-1", { text: "Kết quả" });
  const d = await look(hub);
  assert.deepEqual(d.accounts, [{ name: "Mây", agent: "codex", size: 6000, talks: 5000 }]);
  assert.deepEqual(d.copies, [{ name: project, size: 7100 }, { name: "", size: 300 }]);
  assert(d.work > 0 && d.memory > 0 && d.working === false);
  assert.deepEqual(d.programs, [{ id: "codex", size: 9000 }]);
  await assert.rejects(settings(hub, project, { action: "storage", clean: "talks" }), /Xác nhận/);
  await assert.rejects(settings(hub, project, { action: "storage", clean: "work", confirm: true }), /Chọn phần/);
  await storage.sweep();
  assert(existsSync(own), "the Hub never tidies there");
});
test("by itself only what is old goes, and never a draft, a sign-in or a copy a draft needs", async (t) => {
  const { hub, desk, storage, ai, s, put, mine, toys, home, auth } = await pc(t);
  const fresh = put(join(home, ".codex/sessions/2026/12/25/a.jsonl"), 3), old = put(join(home, ".codex/sessions/2026/01/02/b.jsonl"), 40);
  const brain = join(home, ".gemini/antigravity-cli/brain");
  // A talk goes as a whole, by the newest file in it.
  put(join(brain, "x", "start.md"), 60);
  put(join(brain, "x", "end.md"), 2);
  put(join(brain, "y", "start.md"), 60);
  const copy = (p, age) => (put(join(ai, "copy-" + p.id, "a.txt"), 90), put(join(ai, "copy-" + p.id + ".json"), age), join(ai, "copy-" + p.id));
  const [used, idle, stray] = [copy(mine, 3), copy(toys, 20), copy({ id: "0".repeat(64) }, 1)];
  desk.jobs.set("held", { status: "running" });
  await storage.sweep();
  assert(existsSync(old), "nothing goes while an AI is at work");
  desk.jobs.delete("held");
  s.save("drafts-" + toys.key.slice(5), [{ id: "d" }]);
  await storage.sweep();
  assert.deepEqual([fresh, auth, used, idle, join(brain, "x")].map(existsSync), [true, true, true, true, true]);
  assert.deepEqual([old, stray, join(brain, "y")].map(existsSync), [false, false, false]);
  s.save("drafts-" + toys.key.slice(5), []);
  await storage.sweep();
  assert(existsSync(idle), "once a day is enough");
  await storage.sweep(Date.now() + 2 * days);
  assert.deepEqual([idle, idle + ".json", used].map(existsSync), [false, false, true]);
  await settings(hub, project, { action: "storage", clean: "copies", confirm: true });
  await settings(hub, project, { action: "storage", clean: "talks", confirm: true });
  assert.deepEqual([used, fresh, join(brain, "x"), auth].map(existsSync), [false, false, false, true]);
  assert(!readdirSync(ai).some((n) => n.startsWith("gone-")));
});
test("starting anew also takes results, drafts, ways back and copies", async (t) => {
  const { w, hub, desk, ai, s, put, mine, auth } = await pc(t), id = mine.key.slice(5);
  for (const name of ["run-1", "runs-" + id, "drafts-" + id, "saves-" + id, "asset-1-0", "direct-" + mine.key, "direct-marker-" + mine.key, "history"]) s.save(name, [{ text: "Riêng tư" }]);
  for (const name of ["access-" + mine.key, "routes"]) s.save(name, name === "routes" ? {} : "draft");
  put(join(ai, "copy-" + mine.id, "a.txt"));
  put(join(ai, "copy-" + mine.id + ".json"));
  put(join(ai, "index-" + mine.id + ".db"));
  desk.jobs.set("over", { status: "done", at: Date.now(), ended: Date.now() });
  await hub.sync();
  desk.jobs.set("held", { status: "running" });
  await w.web({ op: "wipe", confirm: true });
  await hub.sync();
  assert(existsSync(join(ai, "run-1.enc")), "an AI that works ends first");
  desk.jobs.delete("held");
  for (let i = 0; i < 2; i++) await hub.sync();
  assert.deepEqual(readdirSync(ai).filter((n) => /^(?:run|drafts|saves|asset|direct|history|copy|index)/.test(n)), []);
  assert.equal(desk.jobs.size, 0);
  assert(existsSync(auth) && s.load("profiles", []).length === 1 && s.load("access-" + mine.key) === "draft");
  assert(existsSync(join(w.dir, project)), "the folder of the project stays");
});
