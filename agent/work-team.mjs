// Test-only provider interface. It carries no credentials or CLI entry point.
import { randomUUID } from "node:crypto";
import { guard,textIssue } from "../server/files.mjs";
import { clean } from "./secrets.mjs";
import { activity } from "./rehearsal.mjs";
import { Decision } from "./decision.mjs";

const text=s=>typeof s==="string" && !!s.trim() && clean(s)===s && !textIssue(s);
const provider=new Set(["codex","antigravity","claudecode"]);
export function verdict(data,version){
  guard(data && data.version===version && data.conclusion==="Đồng ý" && text(data.summary) &&
    text(data.change) && (data.uncertain===""||text(data.uncertain)) &&
    Array.isArray(data.issues) && data.issues.every(i=>i?.level==="Nhẹ" && text(i.message)),
    "Chưa có kết luận hợp lệ hoặc còn lỗi cần sửa.");
  return {...data,approved:true};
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
  guard(accounts.every(a=>text(a.id)&&provider.has(a.ai)&&a.paid===false&&Number.isFinite(a.remaining)&&a.remaining>=0)
    && new Set(accounts.map(a=>a.id)).size===accounts.length,"Chỉ dùng tài khoản giả riêng biệt, không tính phí.");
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
  let evaluated=false;
  try{
    const card=new Decision({bench,job,targets,reviewer:label,check,owner,access,review:async({version,delta,signal:inner})=>{
      const sid=randomUUID();
      const result=await bounded(stop=>review({account:{...reviewer},session:sid,version,delta,signal:stop}),
        timeout,signal?AbortSignal.any([signal,inner]):inner);
      guard(job.inspect().version===version,"Bản nháp đã đổi trong lúc soát.");
      return {...verdict(result,version),reviewer:label};
    }});
    card.start(receipt);
    let remaining="Chưa bắt đầu";
    for(const account of list){
      const changes=job.inspect();
      const context={goal:job.config.goal,scope:[...job.config.scope],delta:changes.delta,commands:activity(bench,job.id),remaining};
      const session=randomUUID();
      audit.push({id:account.id,session});
      const result=await bounded(stop=>write({account:{...account},session,cwd:job.copies[slot],context,signal:stop}),timeout,signal);
      if(result?.status==="done"){evaluated=true;break;}
      guard(result?.status==="quota" && text(result.remaining),"Người viết chưa hoàn tất.");
      remaining=result.remaining;
    }
    guard(evaluated,"Hết hạn mức giả. Bản nháp được giữ lại.");
    const model=await card.evaluate();
    return {model,card,job,audit};
  }catch(e){job.release();throw e;}
}
