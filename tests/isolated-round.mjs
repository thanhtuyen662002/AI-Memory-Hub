// Manual integration check, only on a PC with Docker Desktop and the pinned
// official Node image. The Codex process is the same test program as in L2.
import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {writeFileSync} from "node:fs";
import {join} from "node:path";
import {fixture} from "./draft-fixture.mjs";
import {project,until} from "./run-world.mjs";
for(const failed of [true,false])test(failed?"K3 · green hub_test cannot hide a failed Docker command":"K3 · owner grants one isolated command job, red, repair, green, review, save and undo",async t=>{
  const sample={path:"src/price.ts",old:"export const price=25;",files:{"flood.mjs":'console.log("z".repeat(150000))',"package.json":'{"name":"demo","version":"1.0.0","scripts":{"test":"node --test price.test.mjs"}}'}};
  const {hub,pc,profile,cli,diag}=await fixture(t,sample);
  writeFileSync(join(cli,"docker"),"yes");
  if(failed)writeFileSync(join(cli,"last-red"),"yes");
  const {task}=await hub.dispatch({op:"run",project,id:randomUUID(),members:[profile.id],target:"cloud",text:"Update the rule and try npm test"});
  const act=(op,id,params={})=>hub.dispatch({op,project,task,id,confirmed:true,...params});
  const wait=()=>until(()=>!hub.runs.size,"room",300),rows=()=>hub.log.rows(task);
  await wait();
  const plan=rows().findLast(x=>x.type==="plan");
  assert.ok(plan?.approval.disk?.commands?.families?.some(x=>x.name==="node"),diag(task));
  await assert.rejects(hub.dispatch({op:"grant",task,project,id:plan.id,confirmed:true,box:true},true));
  await act("grant",plan.id,{box:true});
  await wait();
  const end=rows().findLast(x=>x.type==="finish");
  if(failed){
    assert.ok(!end.ready && end.draft && end.text.includes("Docker"),diag(task));
    assert.ok(rows().some(x=>x.type==="test" && /Docker node.*node flood.*quá dài/i.test(x.text)),diag(task));
    await assert.rejects(act("saveDraft",end.id));
    assert.equal(pc.get(project+"/"+sample.path),sample.old);
    return;
  }
  assert.ok(end.ready,diag(task));
  const reports=rows().filter(x=>x.type==="test" && x.text?.includes("Docker"));
  assert.deepEqual(reports.map(x=>x.ok),[false,true]);
  assert.ok(reports.every(x=>x.text.includes("npm test")));
  assert.equal(pc.get(project+"/"+sample.path),sample.old);
  await act("saveDraft",end.id);
  assert.equal(pc.get(project+"/"+sample.path),sample.old.replace("25","30"));
  await act("undo",rows().findLast(x=>x.save).id);
  assert.equal(pc.get(project+"/"+sample.path),sample.old);
});

test("K9 · Python delivers an encrypted local ZIP via a fake writer and the actual command gate",async t=>{
  const sample={path:"src/price.ts",old:"export const price=25;",files:{
    "package.json":'{"name":"demo","version":"1.0.0","scripts":{"test":"node --test price.test.mjs"}}',
    "deliver.py":'import zipfile\nwith zipfile.ZipFile("report.zip","w") as z: z.writestr("giá.txt","Cà phê")'
  }};
  const {hub,profile,cli,diag}=await fixture(t,sample);
  writeFileSync(join(cli,"product"),"yes");
  writeFileSync(join(cli,"docker"),"yes");
  const msg=randomUUID();
  const {task}=await hub.dispatch({op:"run",project,id:msg,members:[profile.id],target:"cloud",text:"Update the rule, npm test and export ZIP"});
  await until(()=>!hub.runs.size,"plan",200);
  const plan=hub.log.rows(task).findLast(x=>x.type==="plan");
  assert.ok(plan?.approval.disk.commands.families.some(x=>x.name==="python"),diag(task));
  await hub.dispatch({op:"grant",task,project,id:plan.id,confirmed:true,box:true});
  await until(()=>!hub.runs.size,"grant",200);
  const rows=hub.log.rows(task);
  assert.ok(rows.findLast(x=>x.type==="finish").ready,diag(task));
  const shelf=await hub.dispatch({op:"picture",action:"shelf",project});
  assert.equal(shelf.items[0]?.name,"report.zip",diag(task));
  const action={op:"picture",action:"save",project,task,msg,ref:shelf.items[0].id,device:hub.log.device,folder:hub.connector.binding(project)};
  await assert.rejects(hub.dispatch(action));
  assert.equal((await hub.dispatch({...action,confirmed:true})).path,"report.zip");
});

test("R262 · exported ZIP bytes survive pip output and stderr diagnostics",async t=>{
  const {commandSession}=await import("../agent/box-session.mjs");
  const {commandCard}=await import("../agent/box-packages.mjs");
  const {digest}=await import("../server/files.mjs");
  const {tmpdir}=await import("node:os");
  const {mkdtempSync,rmSync}=await import("node:fs");
  const root=mkdtempSync(join(tmpdir(),"zip-cache-"));
  t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:4}));
  const files=[{path:"requirements.txt",text:"packaging==24.2\n"},{path:"trial.py",text:'import zipfile,packaging,sys\nprint("trial",file=sys.stderr)\nwith zipfile.ZipFile("test.zip","w") as z:z.writestr("ok.txt",packaging.__version__)'}];
  const card=commandCard(files);
  assert.equal(card.families[0].packages.length,1);
  const box=commandSession({download:true,card:digest(JSON.stringify(card))},files,root);
  let valid=false;
  try{
    const out=await box.run({family:"python",command:JSON.stringify(["hub-export","test.zip","python","trial.py"])},files,[],
      {product:(name,text)=>{const b=Buffer.from(text,"base64");valid=b.toString("base64")===text && b.toString("ascii",0,2)==="PK" && b.includes("24.2");return name;}});
    assert.ok(out.ok && valid);
  }finally{await box.close();}
});
