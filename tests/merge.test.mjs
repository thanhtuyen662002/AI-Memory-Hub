import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { LaptopMerge, commitMerge } from "../agent/merge.mjs";
import { planMerge } from "../agent/merge-plan.mjs";
import { facts } from "../agent/memory.mjs";
import { pending } from "../agent/approval.mjs";
import { fixture } from "./merge-fixture.mjs";
const setup = async (t) => {
  const f = await fixture();
  t.after(f.close);
  return f;
};
test("merge preview, encrypted backups, references, conflicts, deletion, deduplication and privacy", async (t) => {
  const f = await setup(t),
    log = f.hub.log;
  const p = await f.preview();
  assert.equal(p.deleted, 1);
  assert.equal(p.conflicts, 1);
  assert.equal(p.attachments, 1);
  assert(!JSON.stringify(p).includes(f.text));
  await assert.rejects(
    f.run({ op: "mergeCommit", token: p.token }, "wrong"),
    /Xem trước/,
  );
  assert(!log.events.has(f.entry));
  const result = await f.commit(p.token);
  assert.equal(result.pending, false);
  assert.equal(log.events.get(f.id).text, "pc");
  assert(!log.all.some((e) => e.task === f.deleted || e.type === "share"));
  const fork = log.all.find((e) => e.title === "[Laptop] Laptop");
  assert.equal(log.rows(fork.task).find((e) => e.type === "note").ref, fork.id);
  assert.equal(
    log.rows(f.task).find((e) => e.type === "artifact").data,
    Buffer.from(f.text).toString("base64"),
  );
  assert.equal(
    f.hub.summary(f.project).find((e) => e.id === f.task).version,
    1,
  );
  assert(f.laptop.events.has(f.entry));
  for (const file of ["primary", "laptop"]) {
    const path = join(f.dir, "merge-backups", result.batch, file + ".sqlite");
    assert(!readFileSync(path).includes(f.text));
    const db = new DatabaseSync(path, { readOnly: true });
    assert.equal(
      db.prepare("SELECT count(*) n FROM log WHERE id=?").get(f.entry).n,
      file === "primary" ? 0 : 1,
    );
    db.close();
  }
  await assert.rejects(f.commit(p.token));
  const again = await f.preview();
  assert.equal(again.events, 0);
  assert.equal(again.duplicates, p.events);
});
test("merge rejects stale previews, expiry, logout, queued laptop edits and failed local writes", async (t) => {
  const f = await setup(t),
    log = f.hub.log;
  const p = await f.preview();
  log.add(randomUUID(), { project: f.project, type: "user", text: "new" });
  await assert.rejects(f.commit(p.token), /đã đổi/);
  const q = await f.preview();
  f.merge.preview.until = 0;
  await assert.rejects(f.commit(q.token));
  const r = await f.preview();
  await assert.rejects(
    f.run({ op: "mergeCommit", token: r.token }, "s", () => false),
  );
  f.laptop.add(f.task, { project: f.project, type: "user", text: "unsynced" });
  await assert.rejects(f.preview(), /đồng bộ/);
  const first = f.laptop.events.get(f.entry);
  assert.throws(() => commitMerge(log, [first, first], randomUUID()));
  assert(!log.events.has(first.id));
  assert(!log.db.prepare("SELECT 1 FROM log WHERE id=?").get(first.id));
  assert(!existsSync(join(f.dir, "merged")));
});
test("post-commit network loss recovers by encrypted id after restart without duplicate delivery", async (t) => {
  const f = await setup(t),
    p = await f.preview(),
    send = f.hub.send;
  let lost = false;
  f.hub.send = async (body) => {
    const result = await send(body);
    if (body.batch.length && !lost) {
      lost = true;
      throw Error("offline");
    }
    return result;
  };
  const result = await f.commit(p.token);
  assert(lost && result.pending);
  assert.equal(f.hub.log.pending, p.events);
  const count = f.owner.sync({ batch: [], cursor: 0 }).head;
  f.hub.merger = new LaptopMerge(f.hub, f.merge.authorize);
  assert.equal(f.hub.merger.pending, result.batch);
  await f.hub.sync();
  assert(!f.hub.merger.pending);
  assert.equal(f.owner.sync({ batch: [], cursor: 0 }).head, count);
  const again = await f.hub.merger.run(
    {
      op: "mergePreview",
      laptopPassword: "laptop--10",
      primaryPassword: "primary-10",
    },
    "s",
    () => true,
  );
  assert.equal(again.events, 0);
});
test("merge counts repeated import occurrences and matches only the same thread, project and alias", () => {
  const task = randomUUID(),
    one = {
      type: "import",
      task,
      kind: "entry",
      base: 0,
      at: 1,
      project: "A",
      source: "openai",
      alias: "me",
      role: "user",
      text: "hello",
      id: randomUUID(),
    };
  const target = {
    all: [one],
    events: new Map([[one.id, one]]),
    deleted: new Set(),
  };
  const source = [
    { ...one, id: randomUUID(), via: "web" },
    { ...one, id: randomUUID(), via: "web" },
    { ...one, id: randomUUID(), via: "web", task: randomUUID() },
  ];
  const plan = planMerge(source, target, randomUUID());
  assert.equal(plan.summary.duplicates, 1);
  assert.equal(plan.additions.length, 2);
});

test("merge keeps edited memories and decisions, and a plan from there cannot be approved here", () => {
  const task = randomUUID(),
    row = (type, more, at = 1) => ({ id: randomUUID(), task, kind: "entry", base: 0, at, project: "A", type, ...more });
  const plan = row("plan", { text: "Đổi menu", steps: [], approval: { paths: ["menu.js"] } }),
    note = row("note", { text: "Giá cũ", status: "accepted" }),
    source = [plan, row("undone", { ref: plan.id }), row("decision", { ref: plan.id, state: "declined" }), note, row("amend", { ref: note.id, text: "Giá mới" })];
  const into = (all) => planMerge(source, { all, events: new Map(all.map((e) => [e.id, e])), deleted: new Set() }, randomUUID());
  const { additions } = into([]);
  assert.equal(additions.length, source.length);
  assert.equal(pending(additions.filter((e) => e.type !== "decision")), null);
  assert.equal(facts(additions)[0].text, "Giá mới");
  // Changed in another way over here: both versions stay.
  const { summary } = into([note, row("amend", { ref: note.id, text: "Giá khác" })]);
  assert.equal(summary.conflicts, 1);
});

test("a concurrent VPS deletion wins over a merge without permanently blocking the queue", async (t) => {
  const f = await setup(t),
    p = await f.preview(),
    send = f.hub.send;
  let changed = false;
  f.hub.send = async (body) => {
    if (body.batch.length && !changed) {
      changed = true;
      const deletion = f.hub.log.make(
        f.task,
        { type: "erased", project: f.project },
        { kind: "delete" },
      );
      f.owner.push(deletion);
    }
    return send(body);
  };
  const result = await f.commit(p.token);
  assert(result.attention && !result.pending);
  assert(!f.hub.log.events.has(f.entry));
  assert(f.hub.log.deleted.has(f.task));
  assert(f.laptop.events.has(f.entry));
  assert.equal((await f.preview()).events, 0);
});
test("only one preview runs at a time; invalidated session cannot resume a merge", async (t) => {
  const f = await setup(t);
  const first = f.preview();
  await assert.rejects(f.preview(), /Đang hợp nhất/);
  const p = await first;
  await f.run({ op: "mergeCancel", token: p.token });
  await assert.rejects(f.commit(p.token));
  await assert.rejects(
    f.run({ op: "mergeRetry" }, "s", () => false),
    /Phiên/,
  );
  assert(!f.hub.log.events.has(f.entry));
});
