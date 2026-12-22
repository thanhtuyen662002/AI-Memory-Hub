import test from "node:test";
import assert from "node:assert/strict";
import {mentions,decoratedTag,scanTags} from "../src/mentions.mjs";
import {forProject} from "../server/profile-routing.mjs";
import {planPrompt} from "../agent/planner.mjs";
import {modelGuide} from "../agent/models.mjs";

const profiles=forProject(["Mây ☁️","Mochi","Lan","Ngọc","Ngoài"].map((name,i)=>({
  name,id:"profile-"+i,agent:i===1?"antigravity":"codex",
})));
const ask=(text,mode)=>mentions(text,profiles,mode);
test("Shared Vietnamese questions keep their full intent, explicit jobs keep their tasks",()=>{
  for(const text of [
    "@Mây_ Bạn có giao tiếp được với @Mochi không",
    "@Mây_️ Bạn có giao tiếp được với @Mochi không?",
    "@Mây hỏi @Mochi được không ạ?",
    "@Mây với @Mochi cùng xem phương án này",
    "@Mây @Mochi hai bạn nghĩ sao?",
    "Hai bạn nói chuyện được không @Mây và @Mochi?",
  ]){
    const m=ask(text);
    assert(!m.error && m.dialogue && !m.team && !m.roundTrip,text);
    assert.deepEqual(m.steps.map(s=>[s.profileId,s.part,s.mode]),[["profile-0","","do"],["profile-1","","do"]]);
  }
  const ordered=ask("@Mây soạn thư @Mochi phản biện");
  assert(!ordered.dialogue);
  assert.equal(ordered.steps[1].mode,"review");
  assert.equal(ordered.steps[0].part,"soạn thư");
  assert(!ask("@Mây kiểm tra @Test chạy").dialogue);
  assert(ask("@Mây @Mochi hỏi lại","roundtrip").steps[2].profileId==="profile-0");
  assert(ask("@Mây @Mây hỏi","team").error);
  assert(ask("@Mây @Test hỏi","team").error);
  assert(ask("@Mây @Mochi hỏi","admin").error);
});
test("Icons survive input, old tags and multi-codepoint emoji without polluting tasks",()=>{
  const [a]=forProject([{agent:"codex",name:"Bảo 👩🏽‍💻🇻🇳",id:"q"}]);
  assert.equal(decoratedTag(a),"Bảo 👩🏽‍💻🇻🇳");
  const message="@Bảo 👩🏽‍💻🇻🇳 soạn thảo";
  assert.equal(mentions(message,[a]).steps[0].part,"soạn thảo");
  assert.equal(scanTags("@Mây_ chào",profiles).found[0].display,"Mây ☁️");
  assert.equal(scanTags("abc@Mochi.test",profiles).found.length,0);
  assert.equal(mentions("@Mây ☁️ @Mochi chào",profiles,"team").team,true);
  assert(mentions("@Mây ☁️ ",profiles).error);
});
test("A PC plans with the same advice about models as a room on the VPS",()=>{
  const agents=["codex","antigravity"], guide=modelGuide(agents);
  assert(planPrompt("Sửa giá",agents,false,[],null).includes("\n"+guide+"\n"));
  // The owner chose the models. Then nobody is told to pick one.
  assert(!planPrompt("Sửa giá",agents,false,[],null,false).includes("model"));
});
