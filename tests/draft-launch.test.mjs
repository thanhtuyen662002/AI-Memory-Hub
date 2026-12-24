import test from "node:test";
import { fixture } from "./draft-fixture.mjs";
import assert from "node:assert/strict";
import { join } from "node:path";
import { existsSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { roomContext } from "../agent/memory.mjs";
import { project, until } from "./run-world.mjs";
test(
  "L2 · Desk.launch, scoped writer, fixed tests and review in an actual Hub",
  { skip: process.platform !== "win32" },
  async (t) => {
    const { pc, hub, profile, cli, diag, pair } = await fixture(t);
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
    const shared = () => hub.log.rows(task).filter((e) => e.kind === "checkpoint"), before = shared().length;
    const heard = () => roomContext(hub.log, project, task, "Is it saved?").memory;
    assert.match(heard(), /Chủ dự án chưa lưu, tệp gốc còn như cũ/);
    assert.ok(existsSync(join(cli, "written")));
    const tested = hub.log.rows(task).filter(e=>e.type==="test");
    assert.deepEqual(tested.map(e=>e.ok),[false,true]);
    for (const row of tested) assert.match(row.text,/Codex · node --test · .* · mã [01]/);
    await Promise.all([act("saveDraft"), act("saveDraft")]);
    const saved = hub.log.rows(task).filter((e) => e.save);
    assert.equal(saved.length, 1);
    assert.equal(pc.get(project + "/g4/p11.mjs"), "export const price=30;");
    // The other conversations hear of the save once, and the VPS gets the files.
    assert.equal(shared().length, before + 1);
    assert.match(shared().at(-1).text, /^Yêu cầu · Please update all prices\nĐã lưu 60 tệp\. g0\/p0\.mjs, .* và 40 tệp khác\nUpdate prices$/);
    await until(async () => (await pair.cloud("g4/p11.mjs", project)) === "export const price=30;", "the saved files on the VPS", 100);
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

test("L2 · closing the Hub during the first write keeps the draft for the next start",
  { skip: process.platform !== "win32" }, async (t) => {
    const { pc, hub, profile, cli, diag } = await fixture(t);
    writeFileSync(join(cli, "mode"), "stop");
    const { task } = await hub.dispatch({
      op: "run", project, text: "Please update all prices", id: randomUUID(), members: [profile.id], target: "cloud",
    });
    await until(() => !hub.runs.size, "plan", 50);
    const plan = hub.log.rows(task).find((e) => e.type === "plan");
    assert.ok(plan?.approval.hubTools, diag(task));
    await hub.dispatch({ op: "grant", project, task, id: plan.id, confirmed: true });
    await until(() => existsSync(join(cli, "stop.ready")), "first write", 50);
    const pending = hub.log.rows(task).findLast((e) => e.type === "finish");
    hub.suspended = true;
    hub.connector.desk.close();
    await until(() => !hub.runs.size, "closed", 100);
    const again = await pc.restart();
    await again.go(2);
    const next = again.hub;
    const finish = () => next.log.rows(task).findLast((e) => e.type === "finish" && e.ref === plan.id && e.id !== pending?.id);
    await until(() => !next.runs.size && finish(), "interrupted write", 50);
    const kept = finish();
    assert.ok(kept.draft && !kept.ready, kept.text);
    const { files } = await next.dispatch({ op: "changes", project, task, id: kept.id });
    assert.equal(files.length, 1);
    writeFileSync(join(cli, "mode"), "resume");
    await next.dispatch({ op: "resume", project, task, id: kept.id, confirmed: true });
    await until(() => !next.runs.size, "resume", 100);
    assert.ok(finish().ready, finish().text);
    assert.equal(again.get(project + "/g0/p0.mjs"), "export const price=25;");
    assert.equal(existsSync(join(cli, "error")), false);
  });
