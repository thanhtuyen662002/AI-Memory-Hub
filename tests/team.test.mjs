import test from "node:test";
import assert from "node:assert/strict";
import {TeamDiscussion} from "../agent/team.mjs";
import {mentions,decoratedTag,scanTags} from "../src/mentions.mjs";
import {forProject} from "../server/profile-routing.mjs";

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
const group=ask("@Mây @Lan @Mochi cùng bàn","team").steps;
test("Peers can ask each other, nominate a later speaker, share evidence and converge early",()=>{
  const team=new TeamDiscussion(group,7);
  team.accept("@Mochi, dự toán bao nhiêu?");
  assert.equal(team.queue.at(-1).tag,"Mochi");
  assert(team.prompt().includes("dự toán bao nhiêu?"));
  team.accept("@Lan 120 triệu có đủ không?");
  assert.equal(team.queue.at(-1).tag,"Lan");
  team.accept("@Mochi tính cả dự phòng chưa?");
  assert.equal(team.queue.at(-1).tag,"Mochi");
  team.accept("Đã có dự phòng.");
  assert.equal(team.queue.at(-1).tag,"Mây");
  assert(team.prompt().includes("120 triệu") && team.prompt().includes("Đã có dự phòng."));
  team.accept("@Lan kết luận.");
  assert.equal(team.queue.length,5);
});
test("Uninvited members, loops, duplicates and oversized budgets cannot expand the discussion",()=>{
  assert.throws(()=>new TeamDiscussion(group,3));
  assert.throws(()=>new TeamDiscussion(group,9));
  assert.throws(()=>new TeamDiscussion([group[0],group[0]],5));
  for(const limit of [4,5,6,7,8]){
    const team=new TeamDiscussion(group,limit);
    for(const [i,m] of team.queue.entries()){
      assert(i<limit);
      team.accept(i===0?"@Ngoài xử lý":(m.tag==="Mây"?"@Lan":"@Mây")+" hỏi lại "+i);
    }
    assert.deepEqual(new Set(team.queue.map(s=>s.tag)),new Set(["Mây","Lan","Mochi"]));
    assert.equal(team.queue.at(-1).tag,"Mây");
  }
});
