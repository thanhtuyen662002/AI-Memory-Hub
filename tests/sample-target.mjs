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
    const rows=snapshot();
    for(const f of delta)if(f.before!==null){
      assert.equal(readEntry(root,f.path).identity,rows.get(f.path).identity);
      const path=parentFor(root,f.path);
      unlinkSync(path);
      for(let p=dirname(path);p!==root;p=dirname(p)){
        try{rmdirSync(p);}catch(e){if(e.code==="ENOTEMPTY")break;throw e;}
      }
    }
    for(const f of delta)if(f.after!==null){
      const path=parentFor(root,f.path,true);
      writeFileSync(path,f.after,{flag:"wx",mode:f.mode});chmodSync(path,f.mode);
    }
    const after=verify(snapshot(),delta,"after");
    return ()=>replace(delta.map(f=>({...f,before:f.after,after:f.before})),after);
  };
  return {snapshot,id,replace};
}
