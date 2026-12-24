// Test-only provider interface. It carries no credentials or CLI entry point.
import { randomUUID } from "node:crypto";
import { guard,textIssue } from "../server/files.mjs";
import { clean } from "./secrets.mjs";
import { activity } from "./rehearsal.mjs";
import { foldPath } from "./workbench.mjs";
import { seal } from "./log.mjs";
import { decide,locked } from "./permissions.mjs";
import { Decision } from "./decision.mjs";

const text=s=>typeof s==="string" && !!s.trim() && s.length<=4096 && !/[\p{Cf}\p{Cc}\u034f\ufe00-\ufe0f]/u.test(s) && clean(s)===s && !textIssue(s);
const provider=new Set(["codex","antigravity","claudecode"]);
export function verdict(data,version){
  guard(data && data.version===version && data.conclusion==="Đồng ý" && text(data.summary) &&
    text(data.change) && (data.uncertain===""||text(data.uncertain)) &&
    Array.isArray(data.issues) && data.issues.length<=100 && data.issues.every(i=>i?.level==="Nhẹ" && text(i.message)),
    "Chưa có kết luận hợp lệ hoặc còn lỗi cần sửa.");
  const {summary,change,uncertain,issues}=data;
  return {summary,change,uncertain,issues:issues.map(({level,message})=>({level,message})),version,approved:true};
}
async function bounded(fn,ms,signal){
  const timeout=AbortSignal.timeout(ms);
  const stop=signal?AbortSignal.any([timeout,signal]):timeout;
  stop.throwIfAborted();
  let reject;
  const end=()=>reject(Error("Đã dừng hoặc hết thời gian chờ."));
  const expired=new Promise((_,r)=>{reject=r;stop.addEventListener("abort",end,{once:true});});
  const keep=setTimeout(()=>{},ms+1);
  try{return await Promise.race([expired,Promise.resolve().then(()=>fn(stop))]);}
  finally{clearTimeout(keep);stop.removeEventListener("abort",end);}
}
export async function trialTeam({bench,accounts,plan,preferred,write,review,check,owner,access,receipt,targets,
  timeout=600000,signal}){
  guard(Number.isInteger(timeout)&&timeout>0&&timeout<=600000,"Thời gian không hợp lệ.");
  signal?.throwIfAborted();
  guard(text(plan.goal)&&plan.scope.every(text),"Mục tiêu hoặc phạm vi không hợp lệ.");
  accounts=accounts.filter(a=>a.paid===false);
  guard(accounts.every(a=>text(a.id)&&provider.has(a.ai)&&a.paid===false&&Number.isFinite(a.remaining)&&a.remaining>=0)
    && new Set(accounts.map(a=>foldPath(a.id.trim()))).size===accounts.length,"Chỉ dùng tài khoản giả riêng biệt, không tính phí.");
  const list=structuredClone(accounts).filter(a=>a.remaining>0).sort((a,b)=>
    Number(b.id===preferred)-Number(a.id===preferred)||b.remaining-a.remaining);
  guard(list.length,"Không còn người viết.");
  const solo=accounts.length===1;
  guard(solo||list.length>=2,"Chưa có tài khoản khác để soát.");
  // Reserve one account for review before authorizing the work.
  const reviewer=solo?list[0]:list.pop();
  const label=solo?reviewer.id+" (cùng tài khoản, phiên khác)":reviewer.id;
  const job=bench.create({...plan,writers:list.map(a=>a.id)});
  const audit=[],slot=0;
  try{
  bench.db.exec("CREATE TABLE IF NOT EXISTS team_audit(id TEXT PRIMARY KEY,job TEXT REFERENCES jobs(id) ON DELETE CASCADE,body TEXT)");
  const log=(id,account,role)=>bench.db.prepare("INSERT INTO team_audit VALUES(?,?,?)")
    .run(id,job.id,seal(bench.key,{id,base:job.id,kind:"team"},{account,role,at:Date.now()}));
  let evaluated=false;
    const card=new Decision({bench,job,targets,reviewer:label,check:r=>bounded(stop=>check({...r,signal:stop}),timeout,signal?AbortSignal.any([r.signal,signal]):r.signal),owner,access,review:async({version,delta,signal:inner})=>{
      const sid=randomUUID(),stamp=job.inspect().version;
      log(sid,reviewer.id,"review");
      const result=await bounded(stop=>review({account:{...reviewer},session:sid,version,delta,signal:stop}),
        timeout,signal?AbortSignal.any([signal,inner]):inner);
      guard(job.inspect().version===stamp,"Bản nháp đã đổi trong lúc soát.");
      if(result?.version===version && (result.conclusion==="Cần sửa" ||
          (Array.isArray(result.issues)&&result.issues.some(i=>["Nặng","Vừa"].includes(i?.level)))))
        return {version,approved:false,reviewer:label,change:text(result.change)?result.change:"Cần sửa tiếp",
          summary:text(result.summary)?result.summary:"Chưa được người soát đồng ý.",
          uncertain:text(result.uncertain)?result.uncertain:"Còn lỗi cần xử lý.",
          issues:Array.isArray(result.issues)?result.issues.slice(0,100).map(i=>{
            const level=["Nặng","Vừa","Nhẹ"].includes(i?.level)?i.level:"Chưa rõ mức";
            return {level,message:level+" · "+(text(i?.message)?i.message:"Cần kiểm tra lại")};
          }):[]};
      return {...verdict(result,version),reviewer:label};
    }});
    card.start(receipt);
    let remaining="Chưa bắt đầu";
    for(const account of list){
      const changes=job.inspect();
      const context={goal:job.config.goal,scope:[...job.config.scope],delta:changes.delta,commands:activity(bench,job.id),remaining};
      const session=randomUUID();
      guard(decide({project:bench.project,machine:"local",ai:account.ai,action:"write"}).reason===locked,"Chỉ hỗ trợ tài khoản mô phỏng.");
      log(session,account.id,"write");
      audit.push({id:account.id,session});
      const result=await bounded(stop=>write({account:{...account},session,cwd:job.copies[slot],context,signal:stop}),timeout,signal);
      if(result?.status==="done"){evaluated=true;break;}
      guard(result?.status==="quota" && text(result.remaining),"Người viết chưa hoàn tất.");
      remaining=result.remaining;
    }
    guard(evaluated,"Hết hạn mức giả. Bản nháp được giữ lại.");
    const model=await card.evaluate();
    return {model,card,job,audit};
  }catch(e){job.release();throw Object.assign(Error(text(e?.message)?e.message:"Không thể hoàn tất lượt này."),{draftId:job.id});}
}
