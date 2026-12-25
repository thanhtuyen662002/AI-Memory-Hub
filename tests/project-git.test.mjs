import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {saveBranch,gitInfo} from "../agent/project-git.mjs";
const bytes=text=>Buffer.from(text).toString("base64");
function repo(t){
  const root=mkdtempSync(join(tmpdir(),"git-check-"));
  t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:5}));
  const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8",windowsHide:true,
    env:{PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,HOME:root,GIT_CONFIG_NOSYSTEM:"1",GIT_CONFIG_GLOBAL:join(root,"empty")}}).trim();
  const put=(file,data)=>writeFileSync(join(root,file),data);
  git("init","-q","-b","demo","--template=");
  git("config","user.name","Trial");git("config","user.email","trial@example.test");
  git("config","core.autocrlf","false");
  mkdirSync(join(root,"src"));
  put("src/x.js","25");put("z.js","private base");
  git("add","src/x.js","z.js");git("commit","-qm","initial");
  put("z.js","other");git("add","z.js");
  put("src/x.js","30");
  const changes=[{path:"src/x.js",fromBytes:bytes("25"),to:bytes("30")}];
  return {root,put,git,changes};
}
test("K9 · save one branch, leave HEAD, hooks, private staged work and index alone",t=>{
  const {root,put,git,changes}=repo(t);
  const before=readFileSync(join(root,".git","index")),head=git("rev-parse","HEAD");
  mkdirSync(join(root,".git/hooks"));
  put(".git/hooks/pre-commit","#!/bin/sh\necho run > touched\nexit 1\n");
  const {branch,oid}=saveBranch(root,changes);
  assert.match(branch,/^hub\//);
  assert.equal(git("rev-parse",branch),oid);
  assert.equal(git("rev-parse","HEAD"),head);
  assert.equal(git("show",branch+":src/x.js"),"30");
  assert.equal(git("show",branch+":z.js"),"private base");
  assert.deepEqual(readFileSync(join(root,".git","index")),before);
  assert.equal(existsSync(join(root,"touched")),false);
  assert.match(gitInfo(root,branch),/src\/x.js/);
  git("fsck","--strict");
});
test("K9 · reject unsaved user changes, merge in progress, LFS, submodules and redirected gitdirs",t=>{
  const {root,put,changes}=repo(t);
  assert.throws(()=>saveBranch(root,[{...changes[0],fromBytes:bytes("other")}]));
  for(const path of [".git/MERGE_HEAD",".gitmodules",".gitattributes"]){
    put(path,"*.js filter=lfs");
    assert.throws(()=>saveBranch(root,changes));
    rmSync(join(root,path));
  }
  const other=join(root,"other");
  mkdirSync(other);
  assert.throws(()=>saveBranch(other,changes));
  put("other/.git","gitdir: ../.git");
  assert.throws(()=>saveBranch(other,changes));
});
test("K9 · enabling commits requires verification and the same project, history is opt-in",async t=>{
  const {configure,extensions,afterSave}=await import("../agent/extensions.mjs");
  const {root,changes}=repo(t);
  const db=new Map(),s={load:(k,d)=>db.get(k)??d,save:(k,v)=>db.set(k,v)};
  const ctx={id:"trial",s,folder:root,active:()=>true};
  const set=(on,pass)=>configure(ctx,{action:"git",on},async()=>pass);
  assert.equal(extensions(ctx),undefined);
  await assert.rejects(set(true,false));
  await set(true,true);
  assert.match(await extensions(ctx).call({path:"Git",tool:"history",input:""}),/demo/);
  assert.equal(extensions({...ctx,id:"other"}),undefined);
  afterSave(ctx,changes);
  assert.match((await configure(ctx,{action:"status"})).result,/hub\//);
  await set(false,false);
  assert.equal(extensions(ctx),undefined);
});
test("R264 · preserve lockfiles, routes, @, + and decomposed names in unrelated Git tree entries",t=>{
  const {root,git,put,changes}=repo(t);
  for(const p of ["yarn.lock","[id].tsx","(group)","@test+me","Giá.txt","Kế toán.md".normalize("NFD")]){
    put(p,"trial");git("add","--",p);
  }
  git("commit","-qm","Project files");
  const {branch}=saveBranch(root,changes);
  assert.equal(git("diff","--name-only","HEAD",branch),"src/x.js");
  git("fsck","--strict");
});
