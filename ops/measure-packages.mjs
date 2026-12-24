// Manual K3 test. Requires existing .NET 8 SDK, npm, Docker Desktop and
 // the three pinned images. Fetches only synthetic fixtures, outside Hub.
import {mkdirSync,writeFileSync,readFileSync,readdirSync,existsSync,mkdtempSync,rmSync} from "node:fs";
import {join,dirname} from "node:path";
import {tmpdir} from "node:os";
import {execFileSync} from "node:child_process";
import {environment} from "./probe-process.mjs";
import {acquire,installCommand} from "../agent/box-packages.mjs";
import {ensureImage,runBox} from "../agent/isolated-run.mjs";
import assert from "node:assert/strict";

function fixtures(base){
const env=environment(join(base,"empty"),'test');
const put=(d,p,s)=>{mkdirSync(join(base,d),{recursive:true});writeFileSync(join(base,d,p),s)};
put('node','package.json',JSON.stringify({name:'fakegame',private:true,type:"module",scripts:{test:'node --test rule.mjs',build:'vite build'},devDependencies:{vite:'6.4.1',vitest:'3.2.6'}}));
put('node','rule.mjs','import test from "node:test";import assert from "node:assert/strict";test("rule",()=>assert.equal(3*8,24))');
put('node','rule.test.mjs','import { test, expect } from "vitest";test("tax",()=>expect(3*8).toBe(24))');
put('node','index.html','<p>Demo game</p><script type="module" src="/score.js"></script>');
put('node','score.js','document.querySelector("p").textContent="Score 30"');
put('python','test_price.py','def test_price():\n    assert 3*8 == 24');
put('python','requirements.txt','pytest==8.4.2\niniconfig==2.1.0\npackaging==25.0\npluggy==1.6.0\npygments==2.19.2\n');
put('dotnet','Stock.csproj','<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net8.0</TargetFramework><IsTestProject>true</IsTestProject></PropertyGroup><ItemGroup><PackageReference Include="Microsoft.NET.Test.Sdk" Version="17.11.1"/><PackageReference Include="xunit" Version="2.9.2"/><PackageReference Include="xunit.runner.visualstudio" Version="2.8.2"/></ItemGroup></Project>');
put('dotnet','Tax.cs','using Xunit;public class Tax { [Fact] public void Total(){Assert.Equal(24,3*8);} }');
const npm=join(dirname(process.execPath),'node_modules/npm/bin/npm-cli.js');
if(!existsSync(npm))throw Error("npm");
console.log(execFileSync(process.execPath,[npm,'install','--ignore-scripts','--registry=https://registry.npmjs.org','--no-audit','--no-fund','--package-lock-only','--no-update-notifier','--cache='+join(base,'npm-cache')],{cwd:join(base,'node'),env,windowsHide:true,timeout:150000,encoding:"utf8",stdio:["ignore","pipe","pipe"]}));
}
function nuget(dir){
const cwd=join(dir,"dotnet"),home=join(dir,"dotnet-home");
const env={...environment(home,"test"),DOTNET_CLI_HOME:home,DOTNET_CLI_TELEMETRY_OPTOUT:"1",DOTNET_GENERATE_ASPNET_CERTIFICATE:"false",DOTNET_ADD_GLOBAL_TOOLS_TO_PATH:"false",DOTNET_NOLOGO:"1",NUGET_PACKAGES:join(home,"packages")};
writeFileSync(join(cwd,"NuGet.Config"),'<configuration><packageSources><clear/><add key="Nuget" value="https://api.nuget.org/v3/index.json" /></packageSources></configuration>');
writeFileSync(join(dir,"global.json"),'{"sdk":{"version":"8.0.300"}}');
console.log(execFileSync(join(process.env.ProgramFiles,'dotnet','dotnet.exe'),["restore","--use-lock-file","--configfile","NuGet.Config","-p:NuGetAudit=false","--verbosity","quiet"],{cwd,env,windowsHide:true,encoding:'utf8',timeout:150000,stdio:["ignore","pipe","pipe"]}));
}

const base=mkdtempSync(join(tmpdir(),"hub-packages-"));
try{
  const commands={
    node:["npm test","./node_modules/.bin/vitest run --maxWorkers=2 --minWorkers=1","npm run build"],
    python:["python -m pytest"],
    dotnet:["dotnet build --no-restore","dotnet test --no-restore"]
  };
  for(const family of Object.keys(commands))await ensureImage(family,false);
  fixtures(base);
  nuget(base);
  for(const [family,list] of Object.entries(commands)){
    const files=readdirSync(join(base,family),{withFileTypes:true})
      .filter(f=>f.isFile() && f.name!=="NuGet.Config")
      .map(f=>({path:f.name,text:readFileSync(join(base,family,f.name),"utf8")}));
    const cache=await acquire(join(base,"cache-"+family),files,family,new AbortController().signal);
    console.log(family,cache.items.length);
    for(const command of list){
      const root=mkdtempSync(join(base,"run-"));
      for(const f of files)writeFileSync(join(root,f.path),f.text);
      const args=installCommand(root,files,family,cache,command.split(" "));
      const result=await runBox(root,family,args);
      console.log(command,result.exit,result.text.slice(-320));
      assert.ok(result.ok);
    }
  }
}finally{rmSync(base,{recursive:true,force:true,maxRetries:5});}
