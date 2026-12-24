import test from "node:test";
import assert from "node:assert/strict";
import {dockerArgs,images,runBox} from "../agent/isolated-run.mjs";
import {prepare} from "../ops/prepare-elevated.mjs";

test("K3 · setup is never attempted in readiness mode",async()=>{
  for(const owner of [false,true]){
    const methods=[];
    const start=async(args,opts)=>{
      const send=msg=>{
        if(!msg)return;
        methods.push(msg.method);
        if(msg.id===1)opts.event({id:1,result:{}},send);
        if(msg.id===2)opts.event({id:2,result:{status:"updateRequired"}},send);
        if(msg.id===3)opts.event({method:"windowsSandbox/setupCompleted",params:{mode:"elevated",success:true}},send);
      };
      opts.input(send);
    };
    const result=await prepare(start,"fake",owner);
    assert.equal(result.complete,owner);
    assert.equal(methods.includes("windowsSandbox/setupStart"),owner);
  }
});
test("K3 · no Docker flags from a project or tool, one disposable mount, no network or inherited credentials",()=>{
  for(const family of Object.keys(images)){
    const args=dockerArgs("hub-test","mock",family,["sh","-c","echo test","--network=host"]);
    const prefix=args.slice(0,args.indexOf(images[family]));
    assert.ok(prefix.includes("--network=none") && prefix.includes("--pull=never"));
    assert.equal(prefix.filter(x=>x==="--mount").length,1);
    assert.ok(prefix.includes("--cap-drop=ALL") && prefix.includes("--read-only"));
    assert.ok(!prefix.includes("--network=host"));
    assert.match(images[family],/@sha256:[0-9a-f]{64}$/);
  }
  assert.throws(()=>dockerArgs("test","a,b","node",["true"]));
  assert.throws(()=>dockerArgs("test","a","other",["true"]));
  assert.equal(typeof runBox,"function");
});

import {packageList,commandCard} from "../agent/box-packages.mjs";
import {commandSession} from "../agent/box-session.mjs";
import {digest} from "../server/files.mjs";

test("K3 · package card only accepts fixed names and cannot be reused after editing manifests",async()=>{
  const req=text=>[{path:"requirements.txt",text},{path:"test.py",text:""}];
  for(const bad of ["-r nested.txt","../../files==1.2.3","name==*","https://example.org/x==1.2.3","a==1.2.3?secret"])
    assert.throws(()=>packageList(req(bad),"python"));
  const files=req("pytest==8.3.4");
  const card=commandCard(files);
  assert.deepEqual(card.families[0].packages,["pytest@8.3.4"]);
  const ticket={card:digest(JSON.stringify(card)),download:false};
  assert.throws(()=>commandSession(ticket,req("pytest==8.3.5"),"fake"));
  const session=commandSession(ticket,files,"fake");
  await assert.rejects(session.run({family:"node",command:'["npm","test"]'}),/duyệt/);
  await assert.rejects(session.run({family:"python",command:"ls"}),/đối số/);
  session.stop();
  await assert.rejects(session.run({family:"python",command:'["pytest"]'}),/dừng/);
  await session.close();
});
