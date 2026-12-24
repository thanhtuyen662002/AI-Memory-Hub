// Test-only provider interface. It carries no credentials or CLI entry point.
import { randomUUID } from "node:crypto";
import { guard,textIssue } from "../server/files.mjs";
import { clean } from "./secrets.mjs";
import { simulateChecks } from "./project-checks.mjs";
import { activity,simulate } from "./rehearsal.mjs";
import { foldPath,tree } from "./workbench.mjs";
import { seal,open } from "./log.mjs";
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
const meta=(id,job,scope)=>({id,base:job,task:scope,kind:"team-session"});
export function teamAudit(bench,job){
  const {db,scope,key}=bench;
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='team_audit'").get())return [];
  return db.prepare("SELECT id,body FROM team_audit WHERE job=? AND project=? ORDER BY rowid").all(job,scope)
    .map(row=>open(key,{...meta(row.id,job,scope),blob:row.body}));
}
export async function trialTeam({bench,accounts,plan,preferred,write,review,check,owner,access,receipt,targets,
  timeout=600000,signal,draftId,testing}){
  guard(Number.isInteger(timeout)&&timeout>0&&timeout<=600000,"Thời gian không hợp lệ.");
  signal?.throwIfAborted();
  guard(text(plan.goal)&&plan.scope.every(text),"Mục tiêu hoặc phạm vi không hợp lệ.");
  accounts=accounts.filter(a=>a.paid===false);
  guard(accounts.every(a=>text(a.id)&&provider.has(a.ai)&&a.paid===false&&Number.isFinite(a.remaining)&&a.remaining>=0)
    && new Set(accounts.map(a=>foldPath(a.id.trim()))).size===accounts.length,"Chỉ dùng tài khoản giả riêng biệt, không tính phí.");
  const list=accounts.map(({ai,id,remaining,paid})=>({ai,id,remaining,paid})).filter(a=>a.remaining>0).sort((a,b)=>
    Number(b.id===preferred)-Number(a.id===preferred)||b.remaining-a.remaining);
  guard(list.length,"Không còn người viết.");
  const solo=accounts.length===1;
  guard(solo||list.length>=2,"Chưa có tài khoản khác để soát.");
  // Reserve one account for review before authorizing the work.
  const reviewer=solo?list[0]:list.pop();
  const label=solo?reviewer.id+" (cùng tài khoản, phiên khác)":reviewer.id;
  for(const {ai} of accounts)guard(decide({project:bench.project,machine:"local",ai,action:"write"}).reason===locked,
    "Chỉ hỗ trợ tài khoản mô phỏng.");
  const writers=list.map(a=>a.id);
  const job=draftId?bench.resume(draftId):bench.create({...plan,writers,handoff:true});
  const audit=[];
  try{
    guard(job.config.handoff && job.config.goal===plan.goal && JSON.stringify([job.config.writers,job.config.scope])===JSON.stringify([writers,plan.scope]),
      "Người viết hoặc mục tiêu đã đổi.");
    const {db,key,scope}=bench;
    db.exec("CREATE TABLE IF NOT EXISTS team_audit(id TEXT PRIMARY KEY,job TEXT,project TEXT,body TEXT)");
    const log=(id,account,role,result="started",remaining="")=>{
      const body=seal(key,meta(id,job.id,scope),{account:account.id,ai:account.ai,role,result,remaining,at:Date.now()});
      db.prepare("INSERT OR REPLACE INTO team_audit VALUES(?,?,?,?)").run(id,job.id,scope,body);
    };
    const prior=teamAudit(bench,job.id);
    const actual=new Set(prior.filter(x=>x.role==="write").map(x=>x.account));
    let evaluated=false;
    const perform=testing?request=>{
      job.checkSource();
      return simulateChecks({...testing,...request,rows:tree(bench.root,true).rows,checkSource:job.checkSource});
    }:check;
    const card=new Decision({bench,job,targets,reviewer:label,writerIds:()=>[...actual],provider:list[0].ai,
      check:r=>bounded(stop=>perform({...r,signal:stop}),timeout,signal?AbortSignal.any([r.signal,signal]):r.signal),owner,access,review:async({version,delta,signal:inner})=>{
      const sid=randomUUID(),stamp=job.inspect().version;
      log(sid,reviewer,"review");
      const result=await bounded(stop=>review({account:{...reviewer},session:sid,version,delta,signal:stop}),
        timeout,signal?AbortSignal.any([signal,inner]):inner);
      log(sid,reviewer,"review","received");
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
    let remaining=prior.filter(x=>x.role==="write").at(-1)?.remaining||"Chưa bắt đầu";
    for(const account of list){
      const changes=job.inspect();
      const context={goal:job.config.goal,scope:[...job.config.scope],delta:changes.delta,commands:activity(bench,job.id),remaining};
      const session=randomUUID();
      guard(decide({project:bench.project,machine:"local",ai:account.ai,action:"write"}).reason===locked,"Chỉ hỗ trợ tài khoản mô phỏng.");
      log(session,account,"write");
      actual.add(account.id);
      audit.push({id:account.id,session});
      const result=await simulate(bench,job,({run,cwd})=>bounded(stop=>write({
        account:{...account},session,cwd,context,signal:stop,run:spec=>run({...spec,actor:account.id})
      }),timeout,signal),{assignee:account.id,provider:account.ai});
      log(session,account,"write",result?.status==="done"?"done":result?.status==="quota"?"quota":"failed",
        text(result?.remaining)?result.remaining:"");
      if(result?.status==="done"){evaluated=true;break;}
      guard(result?.status==="quota" && text(result.remaining),"Người viết chưa hoàn tất.");
      remaining=result.remaining;
    }
    guard(evaluated,"Hết hạn mức giả. Bản nháp được giữ lại.");
    const model=await card.evaluate();
    return {model,card,job,audit};
  }catch(e){job.release();throw Object.assign(Error(text(e?.message)?e.message:"Không thể hoàn tất lượt này."),{draftId:job.id});}
}
