import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { locate } from "../agent/runner.mjs";
import { world, start } from "./pair-world.mjs";
import { person, project, until } from "./run-world.mjs";

test("N12 · dispatch through the Windows launcher to each managed executable", async t => {
  const local = mkdtempSync(join(tmpdir(), "hub-launch-")), old = process.env.LOCALAPPDATA;
  process.env.LOCALAPPDATA = local;
  t.after(() => {
    if (old === undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA = old;
    rmSync(local, { recursive: true, force: true, maxRetries: 6 });
  });
  const stub = join(local, "stub.exe");
  execFileSync(join(process.env.SystemRoot, "Microsoft.NET/Framework64/v4.0.30319/csc.exe"),
    ["/nologo", "/r:System.Web.Extensions.dll", "/out:" + stub, fileURLToPath(new URL("./desk-stub.cs", import.meta.url))],
    { windowsHide: true });
  const names = { codex: "codex", antigravity: "agy", claudecode: "claude" };
  for (const [id, name] of Object.entries(names)) {
    const folder = join(local, "AI-Memory-Hub/cli", id), file = name + ".exe";
    mkdirSync(folder, { recursive: true });
    copyFileSync(stub, join(folder, file));
    writeFileSync(join(folder, "active"), file);
    assert.equal(locate(id), join(folder, file));
  }
  const pc = (await world(t)).machine("pc"), { hub } = pc, { desk } = hub.connector;
  await hub.dispatch({ op: "project", project });
  await start(pc);
  pc.put(project + "/menu.mjs", "export const price = 25;");
  await pc.go(2);
  for (const [id, name] of Object.entries(names)) await t.test(id, async () => {
    const profile = person(name, id, { checked: Date.now() });
    desk.scope(desk.actor).save("profiles", [profile]);
    const { task } = await hub.dispatch({ op: "run", project, text: "N12-question", id: randomUUID(), members: [profile.id], target: "cloud" });
    await until(() => !hub.runs.size, "Windows answer");
    const events = hub.log.rows(task);
    assert.ok(events.some(e => e.type === "answer" && e.text?.includes("reply-from-" + name)), JSON.stringify(events.map(e=>[e.type,e.text,e.issue])));
    assert.equal(events.findLast(e => e.type === "finish")?.state, "done");
  });
});

test("R172 · Antigravity gets a small project in its first question, also with a .gitignore and a picture", async t => {
  const pc = (await world(t)).machine("pc"), { hub } = pc, { desk } = hub.connector, asked = [];
  await hub.dispatch({ op: "project", project });
  await start(pc);
  pc.put(project + "/menu.mjs", "export const price = 25;");
  pc.put(project + "/.gitignore", "tmp");
  pc.put(project + "/logo.png", "not a real picture");
  await pc.go(2);
  const profile = person("Bơ", "antigravity", { checked: Date.now() });
  desk.scope(desk.actor).save("profiles", [profile]);
  desk.perform = async (opts, seat, prompt) => (asked.push(prompt), { text: "Giá là 25." });
  await hub.dispatch({ op: "run", project, text: "Giá bao nhiêu?", id: randomUUID(), members: [profile.id], target: "cloud" });
  await until(() => !hub.runs.size, "the answer");
  assert.equal(asked.length, 1);
  assert.match(asked[0], /export const price = 25;/);
});
