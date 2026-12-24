// Always use a private paired Hub and a fake executable. No actual shutdown.
import test from "node:test";
import assert from "node:assert/strict";
import {join} from "node:path";
import {existsSync,writeFileSync} from "node:fs";
import {randomInt,randomUUID} from "node:crypto";
import {fixture} from "./draft-fixture.mjs";
import {project,until} from "./run-world.mjs";
const cuts=new Set();
while(cuts.size<10)cuts.add(randomInt(1,61));
test("K6 · restart from ten distinct checkpoints",{timeout:400000},async t=>{
  for(const cut of cuts){
    const result=await t.test("restart after file "+cut,async t=>{
      const {hub,pc,profile,cli,diag}=await fixture(t);
      const d=hub.connector.desk;
      d.workload({action:"save",project,folder:hub.connector.binding(project),device:hub.log.device,
        confirmed:true,config:{mode:"long",slots:2,quietFrom:22,quietTo:7}});
      writeFileSync(join(cli,"mode"),"stop");
      writeFileSync(join(cli,"cut"),String(cut));
      const {task}=await hub.dispatch({op:"run",project,text:"Update all prices",id:randomUUID(),members:[profile.id],target:"cloud"});
      const idle=h=>until(()=>!h.runs.size,"idle",500);
      await idle(hub);
      const plan=hub.log.rows(task).find(x=>x.type==="plan");
      await hub.dispatch({op:"grant",project,task,id:plan.id,confirmed:true});
      await until(()=>existsSync(join(cli,"stop.ready")) || !hub.runs.size,"checkpoint",500);
      assert.ok(existsSync(join(cli,"stop.ready")),diag(task));
      hub.suspended=true;
      d.close();
      await idle(hub);
      const restarted=await pc.restart(),next=restarted.hub;
      await restarted.go(2);
      await idle(next);
      const latest=()=>next.log.rows(task).findLast(x=>x.type==="finish");
      const part=latest();
      assert.ok(part?.draft,part?.text);
      assert.equal((await next.dispatch({op:"changes",project,task,id:part.id})).files.length,cut);
      writeFileSync(join(cli,"mode"),"resume");
      await next.dispatch({op:"resume",project,task,id:part.id,confirmed:true});
      await idle(next);
      const ready=latest();
      assert.ok(ready.ready,ready.text);
      const save=()=>next.dispatch({op:"saveDraft",project,task,id:ready.id,confirmed:true});
      await save();await save();
      assert.equal(next.log.rows(task).filter(x=>x.save).length,1);
      assert.equal(restarted.get(project+"/g4/p11.mjs"),"export const price=30;");
    });
    if(result===false)break;
  }
});
