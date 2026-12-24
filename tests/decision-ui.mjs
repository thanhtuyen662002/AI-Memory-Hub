// node tests/decision-ui.mjs · isolated fake previews
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { fits,themes } from "./ui.mjs";
const script=(await build({stdin:{resolveDir:process.cwd(),loader:"tsx",contents:
  'import {createRoot} from "react-dom/client";import {DecisionCard} from "./src/decision";'+
  'const root=createRoot(document.querySelector("#card")); window.draw=data=>root.render(<DecisionCard data={data} send={async (...args)=>{window.last=args}}/>);'},
  write:false,bundle:true,jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'}})).outputFiles[0].text;
const browser=await chromium.launch({channel:"msedge"});
try{
  const page=await browser.newPage();
  await page.setContent('<!doctype html><html lang="vi"><title>Duyệt thay đổi</title><style>:root{color-scheme:light dark}button{min-height:44px;max-width:100%;font:inherit}</style><main><h1>Bản nháp</h1><div id="card"></div></main></html>');
  await page.addScriptTag({content:script});
  await page.addScriptTag({path:createRequire(import.meta.url).resolve("axe-core/axe.min.js")});
  const plan={goal:"Cập nhật giá",scope:["Thực đơn/**"],writers:["Mây"],reviewer:"Cỏ",permission:"Bản nháp"};
  await page.evaluate(p=>window.draw(p),plan);
  await page.getByText("Duyệt mục tiêu và bắt đầu").click();
  for(const n of [1,60,500]){
    const model={...plan,id:String(n),summary:"Cập nhật giá",files:Array.from({length:n},(_,i)=>({path:"Món "+i+".md",before:"Sáng",after:"à".repeat(600),binary:n===60&&i===0})),
      tests:"Đạt",review:"Đồng ý",uncertain:"Chưa thử thật",counts:[0,n,0,0],confirm:["Món 0.md"],ready:true,deleted:[],moves:[]};
    await page.evaluate(p=>window.draw(p),model);
    await page.waitForFunction(n=>document.querySelectorAll(".foldHead").length===n,n);
    const check=page.getByRole("checkbox"),save=page.getByRole("button",{name:"Lưu",exact:true});
    assert.ok(await save.isDisabled());
    await check.press("Space");
    assert.equal(await save.isEnabled(),n!==60);
    await page.locator(".foldHead").first().press("Enter");
    await themes(page,async scheme=>{
      for(const [width,height] of [[1440,900],[1024,768],[768,1024],[390,844],[320,568],[844,390]]){
        await page.setViewportSize({width,height});
        await fits(page);
        const violations=await page.evaluate(async()=> (await axe.run(document,{resultTypes:["violations"]})).violations.map(v=>v.id));
        assert.deepEqual(violations,[],scheme+" "+width+" "+violations);
      }
    });
    await page.getByText("Bỏ riêng tệp này và kiểm tra lại").first().click();
    assert.deepEqual(await page.evaluate(()=>window.last),["omit","Món 0.md",{id:model.id,confirmed:[]}]);
    if(n===1){
      await save.click();
      const [action,,approval]=await page.evaluate(()=>window.last);
      assert.equal(action,"save");
      assert.equal(approval.id,model.id);assert.equal(approval.confirmed.length,1);
    }
    console.log("PASS",n,"files both themes, keyboard and axe");
  }
}finally{await browser.close();}
