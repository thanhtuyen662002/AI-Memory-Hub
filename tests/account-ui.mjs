import { chromium } from "playwright-core";
import { randomUUID, randomBytes } from "node:crypto";
import { basename } from "node:path";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { createPortal, digest } from "../enterprise/service.mjs";
import { web } from "../enterprise/http.mjs";
import { rooms } from "../enterprise/rooms.mjs";
import { Engine } from "../server/engine.mjs";

const dir=mkdtempSync(join(tmpdir(),"profile-flow-"));
const profiles=["Đầu tàu","Lan","Mochi","Người dùng có tên rất dài để kiểm tra", "Hà","Minh","Mai","An","Mây ☁️"].map((name,i)=>({
  id:randomUUID(),name,agent:i===2?"antigravity":"codex",method:i===7?"api":"browser",state:"ready",
  checked:Date.now(), limits:[88,47,11,0].slice(0,i===2?4:2).map((remaining,j)=>({
    name:["Gemini · 5 giờ","Gemini · 7 ngày","Claude · 5 giờ","Claude · 7 ngày"][j].slice(i===2?0:9),
    remaining,reset:Date.now()+3600000,
  })),
}));
const calls=[];
const engine=new Engine(dir,randomBytes(32).toString("hex"),async (opts,j,prompt)=>{
  const index=profiles.findIndex(p=>p.id===basename(opts.home));
  calls.push({index,model:opts.models?.[opts.id]?.model,prompt});
  if(prompt.includes("TEAM_PLAN")) return {text:JSON.stringify({writer:"a2",task:"Sửa hàm cộng",paths:["sum.mjs","sum.test.mjs"],reviews:[{member:"a1",task:"Đối chiếu phép cộng"}]})};
  if(prompt.includes("TEAM_REVIEW")) return {text:'{"ok":true,"note":"Đã kiểm tra hàm cộng"}'};
  if(prompt.includes("TEAM_EDIT")) {
    assert.equal(opts.write,false);
    return {text:JSON.stringify({note:"Đã sửa bản nháp",edits:[
      {path:"sum.mjs",before:"",after:"export const sum=(a,b)=>a+b;"},
      {path:"sum.test.mjs",before:"",after:"import {sum} from './sum.mjs'; if(sum(2,3)!==5) throw Error();"}
    ]})};
  }
  if(opts.id==="test") return {ok:true,text:"PASS",report:{complete:true,exit:0,failed:0,passed:1}};
  const hub=v=>"\n```hub\n"+JSON.stringify(v)+"\n```";
  const room=prompt.includes("phòng làm việc Memory Hub"), asked=prompt.slice(prompt.lastIndexOf("[NGƯỜI DÙNG]"));
  if(room && (asked.includes("Cùng bàn phương án thử") || prompt.includes("nhắn bạn]\nPhương án thử:"))) {
    if(index===1) return {text:"Đã kiểm tra, còn 47%."};
    if(index===2) return {text:"@Mây rủi ro là hết hạn mức."};
    return {text:prompt.includes("trả lời bạn") ? "Nhóm thống nhất phương án A." : "@Mochi và @Lan xem giúp."+hub({send:[
      {to:"@Lan",text:"Phương án thử: kiểm tra hạn mức"},{to:"@Mochi",text:"Phương án thử: tìm rủi ro"}]})};
  }
  if(room && asked.includes("chia việc cho hai trợ lý") && !prompt.includes(", trợ lý được") && !prompt.includes("trả lời bạn")) return {text:"Mình chia việc."+hub({spawn:[
    {name:"Bản nháp",task:"lập bản nháp",account:"a2"},
    {name:"Góp ý",task:"đọc và góp ý",account:"a3",effort:"high"},
  ]})};
  return {text:"Kết quả thử "+calls.length+" từ hồ sơ "+index};
});
let init=false;
const portal=createPortal(dir,randomBytes(32),(d,k,db)=>rooms(d,k,db,async (actor,a)=>{
  assert(["start","poll","info","account","download","say"].includes(a.op),a.op);
  if(!init){engine.scope(actor).save("profiles",profiles);init=true;}
  return Response.json(await engine.handle(actor,a));
})), ticket=randomBytes(32).toString("hex");
portal.bootstrap("admin@example.test", digest(ticket));
const origin = "http://127.0.0.1";
const srv = web(portal, (process.env.HUB_OUT || ".local/enterprise") + "/public", origin);
srv.listen(0, "127.0.0.1");
await once(srv, "listening");
const url = origin + ":" + srv.address().port;
srv.prependListener("request", (req) => {
  if (req.headers.host === new URL(url).host)
    req.headers.host = new URL(origin).host;
  if (req.headers.origin === url) req.headers.origin = origin;
});
const browser = await chromium.launch({ channel: "msedge" });

const errors=[];
const p=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true});
p.setDefaultTimeout(10000);
p.on("pageerror",e=>errors.push(e.message));
const click=name=>p.getByRole("button",{name,exact:true}).click();
const label=name=>p.getByLabel(name,{exact:true});
const fits=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
try {
  await p.goto(url+"/#invite="+ticket);
  const pass="Test-"+randomUUID();
  await label("Nhập lại mật khẩu").fill(pass);
  await label("Mật khẩu").fill(pass);
  await click("Kích hoạt và đăng nhập");
  const input=label("Tin nhắn");
  await input.waitFor();
  await click("Hạn mức");
  const rings=p.locator(".quotaGrid button");
  await rings.nth(8).waitFor();
  await rings.nth(2).hover();
  await p.locator(".quotaDetails").getByText("Claude · 7 ngày").waitFor();
  assert.equal(await rings.nth(2).locator("circle.low").count(),2);
  await p.locator(".memoryPanel").screenshot({path:".local/qa-quota.png"});
  await click("Quản lý tài khoản VPS");
  await p.locator(".hyProfile").first().getByText("Đổi tên").click();
  await label("Tên dùng cho mọi dự án").fill("Trưởng nhóm");
  await click("Lưu tên");
  await p.locator(".hyProfile").getByText("@Trưởng_nhóm",{exact:true}).waitFor();
  await label("Model của Lan").selectOption("gpt-6.2-sol");
  const toggle=label("Dùng Hà trong dự án này");
  await toggle.click();
  await p.waitForFunction(()=>!document.querySelector('[aria-label="Dùng Hà trong dự án này"]').checked);
  await p.keyboard.press("Escape");
  await p.waitForFunction(()=>document.querySelectorAll(".quotaGrid button").length===8);
  await input.fill("@");
  await p.getByRole("option",{name:/Trưởng_nhóm/}).waitFor();
  assert.equal(await p.getByRole("option",{name:/@Hà/}).count(),0);
  await p.getByRole("option",{name:/Trưởng_nhóm/}).click();
  assert.equal(await input.inputValue(),"@Trưởng_nhóm ");
  await input.pressSequentially("A ");
  await input.fill("@Trưởng_nhóm viết bản nháp @Lan phản biện");
  await click("Gửi");
  await p.getByText("Kết quả thử 2 từ hồ sơ 1",{exact:true}).first().waitFor();
  assert.deepEqual(calls.map(c=>c.index),[0,1]);
  assert.equal(calls[1].model,"gpt-6.2-sol");
  await input.fill("@Trưởng_nhóm chia việc cho hai trợ lý và tổng hợp");
  await click("Gửi");
  await p.getByText("Kết quả thử 6 từ hồ sơ 0",{exact:true}).first().waitFor({timeout:16000});
  assert.deepEqual(calls.map(c=>c.index),[0,1,0,1,2,0]);
  assert(!calls[2].prompt.includes("@Hà"));
  assert(calls[5].prompt.includes("Kết quả thử 4") && calls[5].prompt.includes("Kết quả thử 5"));
  await p.getByText("2 việc đã giao").waitFor();
  await p.getByText("Hoàn tất · 3 AI, 4 lượt.").waitFor();
  await p.getByText(/Trợ lý @Trưởng_nhóm_1/).waitFor();
  await fits();
  await p.locator("button.flow").click();
  await label("Bước 1").selectOption(profiles[1].id);
  await click("Thêm bước");
  await label("Bước 2").selectOption(profiles[0].id);
  await click("Xong");
  await input.fill("Thử các bước đã chọn");
  await click("Gửi");
  await p.getByText("Kết quả thử 8 từ hồ sơ 0",{exact:true}).first().waitFor();
  assert.deepEqual(calls.slice(-2).map(c=>c.index),[1,0]);
  const question="@Mây_ Bạn có giao tiếp được với @Mochi không";
  await input.fill("@Mâ");
  await p.getByRole("option",{name:/@Mây/}).click();
  assert.equal(await input.inputValue(),"@Mây ☁️ ");
  await input.fill(question);
  assert.equal(await p.locator(".tagBackdrop mark").count(),2);
  assert.equal(await label("Cách trao đổi").inputValue(),"dialogue");
  await click("Gửi");
  await p.getByText("Kết quả thử 10 từ hồ sơ 2",{exact:true}).first().waitFor();
  assert.deepEqual(calls.slice(-2).map(c=>c.index),[8,2]);
  for(const {prompt} of calls.slice(-2)) {
    assert(prompt.includes(question));
    assert(!prompt.includes("Phần việc cụ thể của bạn"));
  }
  assert(calls[9].prompt.includes('"name":"Mochi"') && calls[9].prompt.includes("Kết quả thử 9 từ hồ sơ 8"));
  await p.getByText(/Hub đã chuyển lời của Mây/).waitFor();
  await p.locator(".me .bodyText").last().screenshot({path:".local/qa-user-tags.png"});
  assert.equal(await p.locator(".me .bodyText mark").filter({hasText:"Mây"}).last().innerText(),"@Mây ☁️");
  assert.equal(await p.locator(".by .nameIcon").last().textContent(),"☁️");
  await input.fill(question);
  await label("Cách trao đổi").selectOption("roundtrip");
  await click("Gửi");
  await p.getByText("Kết quả thử 13 từ hồ sơ 8",{exact:true}).first().waitFor();
  assert(calls[12].prompt.includes("Kết quả thử 12 từ hồ sơ 2"));
  await click("Làm việc nhóm");
  for(const name of ["@Mây","@Lan","@Mochi"]) await p.locator(".teamPick button").filter({hasText:name}).click();
  await p.locator(".teamPick").screenshot({path:".local/qa-team-pick.png"});
  await click("Đưa nhóm vào ô chat");
  await input.fill((await input.inputValue())+"Cùng bàn phương án thử");
  assert.equal(await label("Cách trao đổi").inputValue(),"team");
  await label("Giới hạn lượt nhóm").selectOption("6");
  await click("Gửi");
  await p.getByText("Nhóm thống nhất phương án A.",{exact:true}).first().waitFor({timeout:16000});
  assert.deepEqual(calls.slice(13).map(c=>c.index).toSorted(),[1,2,8,8]);
  assert(calls[16].prompt.includes("còn 47%") && calls[16].prompt.includes("rủi ro là hết hạn mức"));
  await p.getByText("Hoàn tất · 3 AI, 4 lượt.").last().waitFor();
  await p.locator(".entry:not(.me) .bodyText mark").filter({hasText:"@Mochi"}).first().waitFor();
  await p.screenshot({path:".local/qa-team.png"});
  await p.setViewportSize({width:360,height:780});
  await click("Tiếp tục cùng nhóm");
  assert.equal(await p.locator(".teamPick button[aria-pressed=true]").count(),3);
  await fits();
  await click("Đưa nhóm vào ô chat");
  await fits();
  const prefix=await input.inputValue();
  assert(prefix.includes("@Mây ☁️"));
  await input.fill(prefix+" Các bạn trao đổi giúp mình nhé!");
  await p.screenshot({path:".local/qa-team-mobile.png"});
  await input.fill("Dòng thử nhiều ký tự có dấu. ".repeat(60)+prefix+"cùng bàn");
  await input.press("Control+End");
  await p.waitForFunction(()=>{const t=document.querySelector(".tagEditor textarea"),b=document.querySelector(".tagBackdrop");
    return t.scrollTop>0 && Math.abs(t.scrollTop-b.scrollTop)<2 && Math.abs(t.scrollHeight-b.scrollHeight)<2;});
  await input.fill(prefix);
  assert.equal(await label("Giới hạn lượt nhóm").inputValue(),"6");
  await click("Mở bộ nhớ");
  await rings.nth(2).tap();
  await p.locator(".quotaDetails").getByText("Claude · 5 giờ").waitFor();
  await fits();
  await p.screenshot({path:".local/qa-quota-mobile.png"});
  await p.keyboard.press("Escape");
  await p.setViewportSize({width:1440,height:900});
  await input.fill("@Mây @An thảo luận phương án B");
  await label("Cách trao đổi").selectOption("team");
  await click("Gửi");
  await p.locator(".grant").getByText(/API có thể phát sinh phí · An/).waitFor();
  assert.equal(calls.length,17);
  await p.locator(".grant").getByRole("button",{name:"Dừng",exact:true}).click();
  await p.locator(".grant").waitFor({state:"hidden"});
  assert.equal(calls.length,17);
  await input.fill("@Mochi @Mây viết hàm cộng và kiểm thử");
  await label("Cách trao đổi").selectOption("team");
  const allow=label("Tự phân công, sửa và kiểm thử");
  const drawn=()=>allow.evaluate(e=>[e.offsetWidth,parseFloat(getComputedStyle(e).borderTopWidth)>0,getComputedStyle(e).backgroundColor]);
  const off=await drawn();
  assert.deepEqual(off.slice(0,2),[18,true]);
  await allow.check();
  assert.notEqual((await drawn())[2],off[2]);
  await click("Gửi");
  await p.locator(".teamGrant").getByText("sum.mjs",{exact:true}).waitFor();
  assert.equal(calls.length,18);
  await p.screenshot({path:".local/qa-team-grant.png"});
  await p.setViewportSize({width:390,height:844});
  await p.waitForFunction(()=>{
    const grant=document.querySelector(".grant .primary")?.getBoundingClientRect();
    return grant && grant.bottom<=document.querySelector(".feed").getBoundingClientRect().bottom;
  });
  await fits();
  await p.screenshot({path:".local/qa-team-grant-mobile.png"});
  await click("Duyệt và chạy");
  await p.getByText(/Kiểm thử và phản biện đạt/).first().waitFor({timeout:15000});
  assert.deepEqual(calls.slice(17).map(c=>c.index),[2,8,-1,2]);
  assert(calls.at(-1).prompt.includes("Đã sửa bản nháp"));
  await fits();
  assert.deepEqual(errors,[]);
  console.log("PASS Edge · tên, model, bật/tắt, 2 Codex + Antigravity, điều phối, hạn mức, trao đổi 2 chiều, trợ lý phụ, nhóm chạy song song, desktop và cảm ứng");
} catch(e) {
  console.log(errors,await p.locator("[role=alert],[role=status]").allTextContents(),calls.map(c=>c.index));
  await p.screenshot({path:".local/qa-failed.png"});
  throw e;
} finally {
  await browser.close();
  srv.closeAllConnections();
  srv.close();
  portal.close();
  rmSync(dir,{recursive:true,force:true,maxRetries:4});
}
