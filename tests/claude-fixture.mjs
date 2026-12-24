import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {world,start} from "./pair-world.mjs";
import {project} from "./run-world.mjs";
import {locate} from "../agent/runner.mjs";

export async function claudeFixture(t){
  const local=mkdtempSync(join(tmpdir(),"hub-fake-claude-")), old=process.env.LOCALAPPDATA;
  process.env.LOCALAPPDATA=local;
  const packed=process.env.HUB_DRAFT_PACKAGE;
  const pair=await world(t,packed?(await import(pathToFileURL(join(packed,"agent/hub.mjs")))).Hub:undefined);
  t.after(()=>{
    if(old===undefined)delete process.env.LOCALAPPDATA;else process.env.LOCALAPPDATA=old;
    rmSync(local,{recursive:true,force:true,maxRetries:10});
  });
  const folder=join(local,"AI-Memory-Hub/cli/claudecode"), exe=join(folder,"claude.exe");
  mkdirSync(folder,{recursive:true});
  execFileSync(join(process.env.SystemRoot,"Microsoft.NET/Framework64/v4.0.30319/csc.exe"),
    ["/nologo","/r:System.Web.Extensions.dll","/out:"+exe,join(import.meta.dirname,"claude-stub.cs")],{windowsHide:true});
  writeFileSync(join(folder,"active"),"claude.exe");
  assert.equal(locate("claudecode"),exe);
  if(packed)assert.equal((await import(pathToFileURL(join(packed,"agent/runner.mjs")))).locate("claudecode"),exe);
  const pc=pair.machine("pc"), {hub}=pc;
  await hub.dispatch({op:"project",project});
  await start(pc);
  pc.put(project+"/game.js","export const hp=1;");
  await pc.go(2);
  return {pc,hub,desk:hub.connector.desk,folder};
}
