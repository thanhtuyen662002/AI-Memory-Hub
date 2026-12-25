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

test("R174 · flat and split projects declare test inputs separately from editable files", async () => {
  for (const [area, source, check, pkg] of [
    ["menu.mjs", "menu.mjs", "menu.test.mjs", false],
    ["src/", "src/menu.js", "tests/menu.test.js", true],
  ]) {
    const files = [
      { path:source, text:"export default 1" },
      { path:check, text:"import x from '"+(pkg ? "../" : "./")+source+"';" },
      ...(pkg ? [{path:"package.json",text:'{"type":"module"}'}] : []),
      { path:"bait.js", text:"not approved" },
    ];
    const plan=editPlan({...request, work:[{...request.work[0],paths:[area]}]}, {...ctx,files});
    assert.equal(plan.untested, undefined);
    assert.deepEqual(plan.testInputs, pkg ? [check,"package.json"] : [check]);
    assert.deepEqual(plan.unlocked, []);
    assert.throws(()=>approvedPlan({...plan,testInputs:[...plan.testInputs,"bait.js"]},{...ctx,files}));
    const tools=draftTools({plan,original:files,get:()=>files,hidden:[],log:()=>{},blocked:()=>[]});
    for(const path of [...plan.testInputs,"bait.js"]) {
      assert.equal((await tools.call("hub_read",{path,offset:0})).success,false);
      assert.equal((await tools.call("hub_replace",{path,before:"1",after:"2"})).success,false);
    }
  }
});

test("R175 · Node preload locks native access and cached connection functions before loading project code", async () => {
  const {execFileSync}=await import("node:child_process");
  const {readFileSync}=await import("node:fs");
  const preload=readFileSync(new URL("../agent/test-offline.mjs",import.meta.url),"utf8");
  execFileSync(process.execPath,["--permission","--import=data:text/javascript,"+encodeURIComponent(preload),"--input-type=module","-e",`
    import assert from "node:assert/strict";
    import http from "node:http";
    import https from "node:https";
    const blocked=globalThis.fetch;
    for(const [target,key] of [[process,"binding"],[process,"_linkedBinding"],[http.Agent.prototype,"createConnection"],[https.Agent.prototype,"createConnection"]]){
      assert.equal(target[key],blocked,key);
      assert.throws(()=>target[key](),/Hub/);
      assert.equal(Reflect.deleteProperty(target,key),false);
      assert.equal(Reflect.set(target,key,()=>{}),false);
    }
  `],{windowsHide:true,stdio:"pipe"});
});

async function draftFailure(t,kind,spare=false) {
  const {buildTeam}=await import("../server/team-build.mjs");
  const {mkdtempSync,rmSync}=await import("node:fs");
  const {tmpdir}=await import("node:os");
  const {join}=await import("node:path");
  const root=mkdtempSync(join(tmpdir(),"fake-team-error-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const files=ctx.files.slice(0,1), accounts=[profile,person("May","antigravity"),...(spare?[person("An")]:[])];
  const plan=editPlan(request,{...ctx,files,accounts});
  plan.parts[0].tuning={model:"gpt-6-luna",effort:"medium"};
  const seen=[], refused=[],j={project:"work-test",id:"foo",steps:[]};
  const s={root,temp:root,load:key=>key===j.project?files:[],save:()=>{}};
  const out=await buildTeam(s,{teamBuild:{plan,request:"edit"}},j,{
    hidden:[],accounts:()=>accounts,pause:0,refused:(_,m)=>refused.push(m),
    start:(p,member,dir,tools)=>({
      ready:tools && kind==="fallback"?Promise.reject(Object.assign(Error("unsupported"),{unsupported:true})):Promise.resolve(),
      close(){},
      async ask(prompt,opts) {
        seen.push({id:p.id,model:opts.model,prompt});
        if(!tools) return {text:JSON.stringify({note:"ok",edits:[]})};
        if(seen.length===1) {
          if(kind==="timeout") throw Object.assign(Error("8 phút"),{late:true});
          throw Object.assign(Error(kind.toUpperCase()),{kind});
        }
        return {text:"ok"};
      }
    })
  });
  return {out,seen,refused,accounts};
}
for(const kind of ["quota","login","model","timeout","fallback","spare"])
  test("R177 · writer handles "+kind, async t=>{
    const {out,seen,refused,accounts}=await draftFailure(t,kind==="spare"?"quota":kind,kind==="spare");
    if(kind==="model") {
      assert.deepEqual(refused,["gpt-6-luna"]);
      assert.equal(seen.length,2);
      assert.equal(seen[1].model,undefined);
    } else if(kind==="spare") assert.deepEqual(seen.map(x=>x.id),[profile.id,accounts[2].id]);
    else if(kind==="fallback") assert.match(seen[0].prompt,/src\/a\.js[\s\S]*one/);
    else if(kind==="timeout") {assert.match(out.text,/30 phút/); assert.equal(seen.length,1);}
    else {
      assert.equal(out.error,kind);
      assert.equal(out.account,profile.id);
      assert.match(out.text,kind==="quota"?/hết hạn mức/:/đăng nhập/);
      assert.equal(seen.length,1);
    }
  });

test("N19 · a config file such as .eslintrc.json stays editable, .env and hidden folders do not", async () => {
  const files = [{ path: ".eslintrc.json", text: "{}" }, { path: "src/.prettierrc.json", text: "{}" }, { path: "src/a.js", text: "one" }];
  const plan = editPlan({ ...request, work: [{ ...request.work[0], paths: [".eslintrc.json", "src/"] }] }, { ...ctx, files });
  assert.ok(approvedPlan(plan, { ...ctx, files }).hubTools);
  let now = files;
  const { call } = draftTools({ plan, original: files, hidden: [], get: () => now, update: (f) => (now = f), blocked: () => [], log: () => {} });
  for (const path of [".eslintrc.json", "src/.prettierrc.json"])
    assert.equal((await call("hub_replace", { path, before: "{}", after: '{"a":1}' })).success, true, path);
  for (const path of ["src/.env", "src/.env.json", "src/.mcp.json", "src/.git/a.js", ".npmrc"])
    assert.equal((await call("hub_create", { path, text: "x" })).success, false, path);
  for (const path of [".env", ".github/", ".mcp.json"])
    assert.throws(() => editPlan({ ...request, work: [{ ...request.work[0], paths: [path] }] }, { ...ctx, files }));
});

test("N20 · tests outside the area bring the project files they use, and the card names them", () => {
  const files = [
    { path: "src/a.js", text: "export const a = 1;" },
    { path: "lib/b.js", text: "import './deep.js';" },
    { path: "lib/deep.js", text: "" },
    { path: "lib/other.js", text: "" },
    { path: "data/menu.json", text: "{}" },
    { path: "tests/helper.js", text: "export const b = () => import('../lib/b.js');" },
    { path: "tests/a.test.js", text: "import test from 'node:test';\nimport { readFileSync } from 'node:fs';\nimport { b } from './helper.js';\nimport { a } from '../src/a.js';\ntest('x', () => readFileSync('data/menu.json'));" },
  ];
  const plan = editPlan({ ...request, work: [{ ...request.work[0], paths: ["src/a.js"] }] }, { ...ctx, files });
  assert.equal(plan.untested, undefined);
  assert.deepEqual(plan.testInputs, ["lib/b.js", "lib/deep.js", "data/menu.json", "tests/helper.js", "tests/a.test.js"]);
  assert.ok(approvedPlan(plan, { ...ctx, files }));
  const lacking = editPlan({ ...request, work: [{ ...request.work[0], paths: ["src/a.js"] }] }, { ...ctx, files: files.filter((f) => f.path !== "tests/helper.js") });
  assert.match(lacking.untested, /tests\/helper\.js nhưng máy này không có/);
});
