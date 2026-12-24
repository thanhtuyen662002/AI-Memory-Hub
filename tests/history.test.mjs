import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync,readFileSync,unlinkSync,renameSync,mkdirSync,existsSync } from "node:fs";
import { join } from "node:path";
import { example } from "./bench-fixture.mjs";
import { distribute } from "../agent/workbench.mjs";
import { History } from "../agent/history.mjs";
import { sampleTarget } from "./sample-target.mjs";

function setup(t,count,options={}) {
  const a=example(t,count),b=example(t,count);
  const left=sampleTarget(a,"laptop"),right=sampleTarget(b,"pc");
  const history=new History(a.bench,[left,right],{...options,authorize:(t,p)=>grants.get(p)===t});
  return {...a,b,left,right,history};
}
const grants=new WeakMap();
const accept=ticket=>{
  const p={owner:ticket.token,review:ticket.version,checks:ticket.version};
  grants.set(p,ticket);
  return p;
};
test("R56 C6 · 60 edits verified byte for byte locally and on peer, single use",async t=>{
  const {bench,plan,names,history,root,b}=setup(t,60);
  const initial=names.map(p=>readFileSync(join(root,p)));
  const job=bench.create(plan);
  await distribute(job,({cwd})=>names.forEach(p=>writeFileSync(join(cwd,p),"Đổi "+p)));
  const ticket=history.preview(job);
  assert.ok(ticket.sync);
  assert.throws(()=>history.apply(ticket,{...accept(ticket),owner:null}));
  history.apply(ticket,accept(ticket));
  assert.throws(()=>history.apply(ticket,accept(ticket)));
  for(const p of names)assert.equal(readFileSync(join(b.root,p),"utf8"),"Đổi "+p);
  const back=history.undo();
  history.apply(back,accept(back));
  for(const dir of [root,b.root])names.forEach((p,i)=>assert.deepEqual(readFileSync(join(dir,p)),initial[i]));
});
test("C6 · move a folder, case only, undo on both devices",t=>{
  const {bench,root,b,history,plan}=setup(t,0);
  for(const dir of [root,b.root]){
    mkdirSync(join(dir,"Hàng"));
    for(let i=0;i<30;i++)writeFileSync(join(dir,"Hàng",i+".md"),"Giá "+i);
  }
  for(const name of ["Mới","hàng"]){
    const draft=bench.create(plan),cwd=draft.copies[0];
    renameSync(join(cwd,"Hàng"),join(cwd,name));
    const save=history.preview(draft);
    assert.equal(save.moves.length,30);
    assert.ok(save.sync);
    history.apply(save,accept(save));
    assert.equal(readFileSync(join(b.root,name,"29.md"),"utf8"),"Giá 29");
    const undo=history.undo();
    history.apply(undo,accept(undo));
    assert.ok(existsSync(join(b.root,"Hàng","0.md")));
  }
});
test("C6 · deletion limit, concurrent change, locked target and quota",t=>{
  const {bench,root,b,history,names,plan,right,left}=setup(t,11);
  const draft=bench.create(plan);
  for(const p of names)unlinkSync(join(draft.copies[0],p));
  const ticket=history.preview(draft);
  assert.equal(ticket.deletes.length,11);
  assert.throws(()=>history.apply(ticket,{...accept(ticket),owner:null}));
  assert.throws(()=>new History(bench,[left,right],{budget:2}).preview(draft),/chỗ/);
  writeFileSync(join(b.root,names[0]),"PC sửa");
  assert.throws(()=>history.apply(ticket,accept(ticket)));
  assert.ok(existsSync(join(root,names[0])));
  assert.throws(()=>history.preview(draft));
  writeFileSync(join(b.root,names[0]),readFileSync(join(root,names[0])));
  const again=history.preview(draft);
  right.replace=()=>{throw Error("EBUSY")};
  assert.throws(()=>history.apply(again,accept(again)),/EBUSY/);
  assert.ok(existsSync(join(root,names[0])));
});
test("C6 · 20 encrypted checkpoints and stale undo",t=>{
  const {bench,plan,names,root,history}=setup(t,1);
  for(let i=0;i<21;i++){
    const d=bench.create(plan);
    writeFileSync(join(d.copies[0],names[0]),"Nội dung "+i);
    const ticket=history.preview(d);
    history.apply(ticket,accept(ticket));d.release();
  }
  const rows=bench.db.prepare("select body from saves").all();
  assert.equal(rows.length,20);
  assert.ok(rows.every(r=>!r.body.includes("Nội dung")));
  const back=history.undo(),f=join(root,names[0]),data=readFileSync(f);
  unlinkSync(f);writeFileSync(f,data);
  assert.throws(()=>history.apply(back,accept(back)));
});

test("C6 · name swap, new draft after review and modified peer block replay",t=>{
  const {bench,plan,names,root,b,history}=setup(t,2);
  const draft=bench.create(plan),cwd=draft.copies[0];
  const texts=names.map(p=>readFileSync(join(root,p),"utf8"));
  names.forEach((p,i)=>writeFileSync(join(cwd,p),texts[1-i]));
  const old=history.preview(draft);
  writeFileSync(join(cwd,names[0]),"Khác");
  assert.throws(()=>history.apply(old,accept(old)));
  writeFileSync(join(cwd,names[0]),texts[1]);
  const next=history.preview(draft);
  history.apply(next,accept(next));
  assert.equal(readFileSync(join(b.root,names[1]),"utf8"),texts[0]);
  writeFileSync(join(b.root,names[1]),"PC sửa");
  assert.throws(()=>history.undo());
});

test("R61 · undo twice steps back twice",t=>{
  const {bench,plan,history,root,names}=setup(t,1);
  for(const text of ["một","hai"]){
    const d=bench.create(plan);
    writeFileSync(join(d.copies[0],names[0]),text);
    const save=history.preview(d);
    history.apply(save,accept(save));d.release();
  }
  for(let i=0;i<2;i++){const u=history.undo();history.apply(u,accept(u));}
  assert.match(readFileSync(join(root,names[0]),"utf8"),/Giá gốc/);
});
test("R61 · partial write fails at fifth file",t=>{
  const {bench,plan,history,right,root,b,names}=setup(t,6);
  const d=bench.create(plan);
  for(const p of names)writeFileSync(join(d.copies[0],p),"Mới");
  const save=history.preview(d);
  right.beforeFile=n=>{if(n===4)throw Error("EBUSY")};
  assert.throws(()=>history.apply(save,accept(save)),/EBUSY/);
  for(const dir of [root,b.root])for(const p of names)assert.match(readFileSync(join(dir,p),"utf8"),/Giá gốc/);
});
test("R62 · local-only csv cannot enter a synchronized pair",t=>{
  const {bench,plan,history}=setup(t,1);
  const d=bench.create(plan);
  writeFileSync(join(d.copies[0],"t.csv"),"a,b");
  assert.throws(()=>history.preview(d));
});
test("R63 · public ticket cannot grant permission",t=>{
  const {bench,plan,names,left}=setup(t,1);
  const h=new History(bench,[left]);
  const d=bench.create(plan);
  writeFileSync(join(d.copies[0],names[0]),"a");
  const s=h.preview(d);
  assert.throws(()=>h.apply(s,{owner:s.token,review:s.version,checks:s.version}),/quyền/);
});

test("R64 · recovery cannot release a running transaction, earlier drift unrelated to undo",t=>{
  const {bench,plan,history,root,names,left,right}=setup(t,2);
  const other=new History(bench,[left,right]);
  left.beforeFile=()=>assert.throws(()=>other.recover());
  for(let i=0;i<2;i++){
    const d=bench.create(plan);
    writeFileSync(join(d.copies[0],names[i]),"mới");
    const s=history.preview(d);
    history.apply(s,accept(s));d.release();
    writeFileSync(join(root,names[0]),"Thay đổi thủ công");
  }
  const u=history.undo();history.apply(u,accept(u));
  assert.equal(readFileSync(join(root,names[0]),"utf8"),"Thay đổi thủ công");
});
test("R63 · duplicate content is not evidence of a rename",async()=>{
  const {describe}=await import("../agent/history.mjs");
  const change=(path,before,after)=>({path,before,after});
  assert.equal(describe([change("a","x",null),change("b","x",null),change("c",null,"x")]).deletes.length,2);
});
