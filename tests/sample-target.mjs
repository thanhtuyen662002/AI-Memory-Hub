import { join,dirname,basename } from "node:path";
import { tmpdir } from "node:os";
import { rmdirSync,writeFileSync,chmodSync,unlinkSync,realpathSync } from "node:fs";
import { tree,parentFor,readEntry } from "../agent/workbench.mjs";
import { verify } from "../agent/history.mjs";
import assert from "node:assert/strict";

export function sampleTarget({root},id){
  const snapshot=()=>tree(root).rows;
  const replace=(delta,expected)=>{
    assert.equal(dirname(dirname(realpathSync(root))),realpathSync(tmpdir()));
    assert.match(basename(dirname(root)),/^desk-example-\w+$/);
    assert.equal(verify(snapshot(),delta,"before"),expected);
    const rows=snapshot(),rollback=[];
    try{
    for(const f of delta)if(f.before!==null){
      target.beforeFile?.(rollback.length);
      assert.equal(readEntry(root,f.path).identity,rows.get(f.path).identity);
      const path=parentFor(root,f.path);
      unlinkSync(path);
      rollback.push(()=>{
        const old=parentFor(root,f.path,true);
        writeFileSync(old,f.before,{flag:"wx",mode:f.mode});chmodSync(old,f.mode);
      });
      for(let p=dirname(path);p!==root;p=dirname(p)){
        try{rmdirSync(p);}catch(e){if(e.code==="ENOTEMPTY")break;throw e;}
      }
    }
    for(const f of delta)if(f.after!==null){
      const path=parentFor(root,f.path,true);
      writeFileSync(path,f.after,{flag:"wx",mode:f.mode});chmodSync(path,f.mode);
      const made=readEntry(root,f.path);
      rollback.push(()=>{
        assert.equal(readEntry(root,f.path).identity,made.identity);
        unlinkSync(path);
      });
    }
    const after=verify(snapshot(),delta,"after");
    return ()=>replace(delta.map(f=>({...f,before:f.after,after:f.before})),after);
    }catch(e){for(const undo of rollback.reverse())undo();throw e;}
  };
  const target={snapshot,id,replace};
  return target;
}
