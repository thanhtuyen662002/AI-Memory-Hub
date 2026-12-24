import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { world } from "./pair-world.mjs";
import * as policy from "../agent/permissions.mjs";
const project = "Quán";
const source = path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("R21 · local revocation counter independent of a replayed connector; old profiles locked",async t=>{
  const {hub}= (await world(t)).machine("pc");
  const c=hub.connector;
  hub.rightsKey=randomBytes(32);
  const old=structuredClone(c.cfg);
  assert.equal(c.rights(project,true).version,1);
  c.cfg=old;
  assert.equal(c.rights(project).version,1);
  c.cfg.rights="bad";
  assert.equal(c.rights(project).level,"read");
  hub.member="";
  assert.equal(c.rights(project).legacy,true);
});
test("R22 · authenticate listener before sending anything, including install identity",()=>{
  const key=randomBytes(32), nonce=policy.challenge();
  assert.equal(policy.serverTrusted(key,{nonce}),false);
  const hello=policy.welcome(key);
  assert.equal(policy.serverTrusted(key,hello),true);
  assert.equal(policy.serverTrusted(randomBytes(32),hello),false);
  assert.equal(policy.serverTrusted(key,{...hello,pid:0}),false);
});
test("R23 · a missing operation cannot start a Windows program",async t=>{
  const {hub}= (await world(t)).machine("pc");
  // No executable name or lookup possible. Reject before creating any home.
  assert.throws(()=>hub.connector.desk.launch({id:"bad"}),/thao tác|nhận ra/i);
});
test("R24 · selecting the companion keeps raw destination separate from the room protocol",async t=>{
  const {hub}= (await world(t)).machine("pc");
  const a = target => hub.dispatch({op:"hybrid",project,action:"configure",target});
  await a("cloud");
  const result=await a("local");
  const destination=await hub.dispatch({op:"destination",project});
  assert.equal(result.target,destination.target);
  assert.equal(destination.selected,"local");
  assert.equal(destination.target,hub.state(project).target);
});
test("R25 · native radios and tooltip-only descriptions are not allowed",()=>{
  assert.equal(source("src/settings-files.tsx").includes('<input type="radio"'),false);
  assert.doesNotMatch(source("src/composer.tsx"),/title=\{data.rights/);
  assert.doesNotMatch(source("src/room-local.tsx"), /locked/);
  assert.match(source("src/room-local.tsx"), /Cho Codex sửa tệp trong thư mục/);
  assert.match(source("src/room-local.tsx"), /Chạy kiểm thử ở bước cuối/);
  assert.doesNotMatch(source("agent/hub.mjs"), /this\.program\s*[!=]==?|simulated/);
});
test("R26 · no privilege request by CLI, peers or generated responses",async t=>{
  const {hub}= (await world(t)).machine("pc");
  const request={op:"lowerRights",project,level:"auto",approved:true};
  await assert.rejects(hub.dispatch(request,true),/chỉ hạ/i);
  await assert.rejects(hub.dispatch(request,false,{from:"outsider"}),/chỉ hạ/i);
  await assert.rejects(hub.dispatch(request),/không hợp lệ/i);
  assert.equal(hub.connector.rights(project).level,"read");
});

import { readdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { Bridge } from "../server/bridge.mjs";
test("R21 · missing counter may never be reused as initial version",async t=>{
  const {hub}= (await world(t)).machine("pc");
  hub.rightsKey=randomBytes(32);
  hub.connector.rights(project,true);
  unlinkSync(join(hub.dir,readdirSync(hub.dir).find(n=>n.startsWith("access-"))));
  assert.equal(hub.connector.rights(project).version,undefined);
  assert.equal(hub.connector.rights(project).level,"read");
  assert.throws(()=>hub.connector.rights(project,true));
});
test("R21 · invalid counter may not start a fresh sequence without a profile",async t=>{
  const {hub}= (await world(t)).machine("pc");
  hub.rightsKey=randomBytes(32);
  hub.connector.rights(project,true);
  delete hub.connector.cfg.rights;
  const {writeFileSync}=await import("node:fs");
  writeFileSync(join(hub.dir,readdirSync(hub.dir).find(n=>n.startsWith("access-"))),"{");
  assert.throws(()=>hub.connector.rights(project,true));
});
test("R23 · missing scope is denied",()=>{
  assert.throws(()=>policy.readerMode({id:"codex"}));
  assert.throws(()=>policy.readerMode({id:"codex",project}));
});
test("R25 · rights survive restart for both mirror and machine projects",t=>{
  const db=new DatabaseSync(":memory:");
  t.after(()=>db.close());
  const device=randomUUID(),p=randomUUID(),m=randomUUID(),actor=randomUUID();
  new Bridge({db},"k").peers(actor,{op:"pulse",device,name:"A",projects:[p],rights:"read",
    mirror:[{project:m,files:2,waiting:0,at:0}]});
  const b=new Bridge({db},"k");
  const [d]=b.peers(actor,{op:"devices",device}).devices;
  assert.equal(d.rights,"read");
  assert.deepEqual(new Set(d.rightProjects),new Set([p,m]));
  b.forget(actor,b.users.get(actor).devices,device);
  assert.equal(db.prepare("select count(*) n from computer_rights").get().n,0);
});
test("R24 · hosted preflight and retry must not bypass destination",()=>{
  assert.doesNotMatch(source("src/room-state.ts"),/hosted && !selection/);
  assert.doesNotMatch(source("src/room.tsx"),/again=.{0,25}room.send\(s, deliver/);
});
