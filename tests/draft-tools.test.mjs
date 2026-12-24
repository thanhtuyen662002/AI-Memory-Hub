import test from "node:test";
import assert from "node:assert/strict";
import { draftTools, safeText } from "../agent/draft-tools.mjs";
import { editPlan, approvedPlan } from "../agent/team-plan.mjs";
import { saveReviewed } from "../server/saves.mjs";
import { revision } from "../server/files.mjs";
import { person } from "./run-world.mjs";

const profile = person("Lan");
const ctx = {
  accounts: [profile],
  who: () => profile,
  localDraft: true,
  files: [
    { path: "src/a.js", text: "one" },
    { path: "src/b.test.js", text: "two" },
    { path: "src/package.json", text: "{}" },
    { path: "src-old/b.js", text: "outside" },
  ],
};
const request = { summary: "adjust", work: [{ member: "Lan", task: "align", paths: ["src/"] }] };

test("L2 · regions stay local and stale plans, hidden and ambiguous roots fail", () => {
  const plan = editPlan(request, ctx);
  assert.ok(approvedPlan(plan, ctx).hubTools);
  assert.throws(() => approvedPlan(plan, { ...ctx, localDraft: false }));
  assert.throws(() => editPlan(request, { ...ctx, localDraft: false }));
  assert.throws(
    () => approvedPlan(plan, { ...ctx, files: [...ctx.files, { path: "src/new.js", text: "new" }] }),
    /đã đổi/,
  );
  for (const path of ["/", "../", "./", "SRC/", "src/../", "src/.git/", "missing/"])
    assert.throws(() => editPlan({ ...request, work: [{ ...request.work[0], paths: [path] }] }, ctx));
});

test("L2 · no file or secret outside approved text, no implicit test or package edits", async () => {
  const plan = editPlan(request, ctx),
    log = [];
  let files = ctx.files;
  const invoke = draftTools({
    plan,
    original: files,
    hidden: [{ path: "src/private.js", why: "Ẩn" }],
    get: () => files,
    update: (f) => (files = f),
    blocked: () => [],
    log: (x) => log.push(x),
  }).call;
  for (const path of [
    "src-old/b.js",
    "src/../src/a.js",
    "src/.git/config",
    "src/.env",
    "src/a.js:other",
    "src/link/../a.js",
    "src/private.js",
    "C:/x.mjs",
    "src/a.js.",
  ])
    for (const [name, args] of [
      ["hub_read", { path, offset: 0 }],
      ["hub_create", { path, text: "hello" }],
    ])
      assert.equal((await invoke(name, args)).success, false, path);
  for (const [path, before] of [
    ["src/b.test.js", "two"],
    ["src/package.json", "{}"],
  ])
    assert.equal((await invoke("hub_replace", { path, before, after: "x" })).success, false);
  const secret = "const password = 'example" + "value12345678';";
  assert.equal((await invoke("hub_create", { path: "src/z.js", text: secret })).success, false);
  assert.ok(!safeText(secret).includes("example"));
  assert.ok(!JSON.stringify(log).includes("private.js"));
  assert.equal((await invoke("hub_find", { query: "outside" })).text, "[]");
  assert.equal((await invoke("hub_test", { command: "ignored" })).success, false);
  assert.equal((await invoke("toString", {})).success, false);
  assert.equal(files, ctx.files);
});

test("L2 · reject change 501 and independently reject saving a draft over 500", async () => {
  const files = Array.from({ length: 500 }, (_, i) => ({ path: "src/f" + i + ".js", text: "ok" }));
  let overflow = false;
  const tools = draftTools({
    plan: { paths: ["src/"] },
    original: [],
    hidden: [],
    get: () => files,
    blocked: () => [],
    log: () => {},
    overflow: () => (overflow = true),
  });
  assert.match((await tools.call("hub_create", { path: "src/new.js", text: "ok" })).text, /500/);
  assert.ok(overflow);
  const draft = { id: "id", ready: true, open: [], plan: { hubTools: true }, files: [...files, {}] };
  assert.throws(() => saveReviewed({ load: (k) => (k.startsWith("saves") ? [] : [draft]) }, "work-x", "id"), /500/);
});
test("L2 · reject deleted originals and a concurrent change during save", () => {
  const original = [{ path: "src/a.js", text: "one" }],
    edit = { path: "src/a.js", before: "one", after: null };
  const draft = { id: "id", ready: true, open: [], plan: { hubTools: true }, base: revision(original), files: [edit] };
  let calls = 0;
  const storage = {
    load: (k) => (k.startsWith("saves") ? [] : k.startsWith("drafts") ? [draft] : ++calls <= 1 ? original : []),
  };
  assert.throws(() => saveReviewed(storage, "work-x", "id"), /xóa.*a.js/);
  edit.after = "two";
  calls = 0;
  assert.throws(() => saveReviewed(storage, "work-x", "id"), /đã đổi/);
});

test("L3 · arbitrary commands stay locked independent of requested level, tool name or RPC parameters", async () => {
  const { toolSpecs } = await import("../agent/draft-tools.mjs");
  const { decide } = await import("../agent/permissions.mjs");
  assert.deepEqual(toolSpecs.map(t=>t.name),["hub_list","hub_read","hub_find","hub_create","hub_replace","hub_test"]);
  const tools=draftTools({plan:{paths:["src/"]},get:()=>[],hidden:[],log:()=>{}});
  for (const level of ["read","draft","auto"]) {
    assert.equal(decide({project:"test",machine:"laptop",ai:"codex",level,action:"command"}).decision,"deny");
    for (const name of ["command/exec","hub_exec","hub_test"])
      assert.equal((await tools.call(name,{level,command:["node","--test"],network:true})).success,false);
  }
});
