import test from "node:test";
import { rm } from "node:fs/promises";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { locate } from "../agent/runner.mjs";
import { world, start } from "./pair-world.mjs";
import { person, project, until } from "./run-world.mjs";

test(
  "L2 · Desk.launch, scoped writer, fixed tests and review in an actual Hub",
  { skip: process.platform !== "win32" },
  async (t) => {
    const local = mkdtempSync(join(tmpdir(), "draft-launch-")),
      old = process.env.LOCALAPPDATA;
    process.env.LOCALAPPDATA = local;
    const pair = await world(t);
    t.after(async () => {
      if (old === undefined) delete process.env.LOCALAPPDATA;
      else process.env.LOCALAPPDATA = old;
      await rm(local, { recursive: true, force: true, maxRetries: 8 });
    });
    const cli = join(local, "AI-Memory-Hub/cli/codex"),
      exe = join(cli, "codex.exe");
    mkdirSync(cli, { recursive: true });
    execFileSync(
      join(process.env.SystemRoot, "Microsoft.NET/Framework64/v4.0.30319/csc.exe"),
      ["/nologo", "/r:System.Web.Extensions.dll", "/out:" + exe, join(import.meta.dirname, "draft-stub.cs")],
      { windowsHide: true },
    );
    writeFileSync(join(cli, "active"), "codex.exe");
    assert.equal(locate("codex"), exe);
    const pc = pair.machine("pc"),
      { hub } = pc,
      { desk } = hub.connector;
    await hub.dispatch({ op: "project", project });
    await start(pc);
    const profile = person("May", "codex", { checked: Date.now() });
    desk.scope(desk.actor).save("profiles", [profile]);
    for (let g = 0; g < 5; g++)
      for (let i = 0; i < 11; i++) pc.put(project + "/g" + g + "/p" + i + ".mjs", "export const price=25;");
    pc.put(project + "/bait.mjs", "export const flag=1");
    pc.put(project + "/g0/secret-bait.mjs", "const password = 'sample" + "value12345678';");
    pc.put(
      project + "/g0/check.test.mjs",
      `import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { price } from './p0.mjs';
test('offline check',()=>{
  assert.throws(()=>net.connect(0),/Hub/);
  assert.equal(price,30,'expected-thirty');
});`,
    );
    await pc.go(2);
    const diag = (task) =>
      JSON.stringify([
        existsSync(join(cli, "error")) && readFileSync(join(cli, "error"), "utf8"),
        hub.log
          .rows(task)
          .slice(-8)
          .map((e) => [e.type, e.state, e.text?.slice(-350)]),
      ]);
    async function draft(mode) {
      writeFileSync(join(cli, "mode"), mode);
      const { task } = await hub.dispatch({
        op: "run",
        project,
        text: "Please update all prices",
        id: randomUUID(),
        members: [profile.id],
        target: "cloud",
      });
      await until(() => !hub.runs.size, "plan", 50);
      const plan = hub.log.rows(task).find((e) => e.type === "plan");
      assert.ok(plan?.approval.hubTools, diag(task));
      await hub.dispatch({ op: "grant", project, task, id: plan.id, confirmed: true });
      if (mode === "stop") {
        await until(() => existsSync(join(cli, "stop.ready")) || !hub.runs.size, "first write", 50);
        await hub.dispatch({ op: "stop", project, task });
      }
      await until(() => !hub.runs.size, "draft", 100);
      const end = hub.log.rows(task).findLast((e) => e.type === "finish");
      assert.ok(end.draft && (mode === "stop" ? !end.ready : end.ready), diag(task));
      const act = (op) => hub.dispatch({ op, project, task, id: end.id, confirmed: true });
      const { files } = await act("changes");
      assert.equal(files.length, mode === "new" ? 60 : 1, diag(task));
      assert.equal(pc.get(project + "/g0/p0.mjs"), "export const price=25;");
      return { task, act };
    }
    const { task, act } = await draft("new");
    assert.ok(existsSync(join(cli, "written")));
    await Promise.all([act("saveDraft"), act("saveDraft")]);
    const saved = hub.log.rows(task).filter((e) => e.save);
    assert.equal(saved.length, 1);
    assert.equal(pc.get(project + "/g4/p11.mjs"), "export const price=30;");
    await hub.dispatch({ op: "undo", project, task, id: saved[0].id, confirmed: true });
    assert.equal(pc.get(project + "/g0/p0.mjs"), "export const price=25;");
    const oldPlan = await draft("old");
    pc.put(project + "/g0/p0.mjs", "export const price=88;");
    await assert.rejects(oldPlan.act("saveDraft"), /đã đổi/);
    await oldPlan.act("dropDraft");
    assert.equal(pc.get(project + "/g0/p0.mjs"), "export const price=88;");
    pc.put(project + "/g0/p0.mjs", "export const price=25;");
    const stopped = await draft("stop");
    await assert.rejects(stopped.act("saveDraft"));
    writeFileSync(join(cli, "mode"), "resume");
    await stopped.act("resume");
    await until(() => !hub.runs.size, "resume", 100);
    const resumed = hub.log.rows(stopped.task).findLast((e) => e.type === "finish");
    assert.ok(resumed.ready, diag(stopped.task));
    await hub.dispatch({ op: "dropDraft", project, task: stopped.task, id: resumed.id });
    assert.equal(pc.get(project + "/g0/p0.mjs"), "export const price=25;");
    assert.equal(existsSync(join(cli, "error")), false, diag(stopped.task));
  },
);
