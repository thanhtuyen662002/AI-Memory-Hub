import test from "node:test";
import { fixture } from "./draft-fixture.mjs";
import assert from "node:assert/strict";
import { join } from "node:path";
import { existsSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { project, until } from "./run-world.mjs";
test(
  "L2 · Desk.launch, scoped writer, fixed tests and review in an actual Hub",
  { skip: process.platform !== "win32" },
  async (t) => {
    const { pc, hub, profile, cli, diag } = await fixture(t);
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
      return { task, act, id:end.id };
    }
    const { task, act } = await draft("new");
    assert.ok(existsSync(join(cli, "written")));
    const tested = hub.log.rows(task).filter(e=>e.type==="test");
    assert.deepEqual(tested.map(e=>e.ok),[false,true]);
    for (const row of tested) assert.match(row.text,/Codex · node --test · .* · mã [01]/);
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
    const restarted=await pc.restart();
    await restarted.go(2);
    const next=restarted.hub;
    await next.dispatch({op:"resume",project,task:stopped.task,id:stopped.id,confirmed:true});
    await until(() => !next.runs.size, "resume", 100);
    const resumed = next.log.rows(stopped.task).findLast((e) => e.type === "finish");
    assert.ok(resumed.ready, resumed.text);
    await next.dispatch({ op: "dropDraft", project, task: stopped.task, id: resumed.id });
    assert.equal(pc.get(project + "/g0/p0.mjs"), "export const price=25;");
    assert.equal(existsSync(join(cli, "error")), false);
  },
);
