import {availableParallelism,freemem} from "node:os";
import {guard} from "../server/files.mjs";
const hour=3600000;
export const defaults={mode:"normal",slots:Math.min(8,Math.max(1,Math.floor(availableParallelism()/2))),quietFrom:22,quietTo:7,notify:false,remote:false,leave:{}};
export function workSettings(a){
  guard(["quick","normal","long"].includes(a.mode) && Number.isInteger(a.slots) && a.slots>0 && a.slots<=8 &&
    [a.quietFrom,a.quietTo].every(x=>Number.isInteger(x) && x>=0 && x<24),"Kiểm tra mức làm việc, số chỗ và giờ yên lặng.");
  const leave={};
  for(const [id,n] of Object.entries(a.leave || {})){
    guard(/^[\w-]{1,80}$/.test(id) && Number.isInteger(n) && n>=0 && n<=100,"Phần chừa lại phải từ 0 tới 100%.");
    if(n)leave[id]=n;
  }
  return {mode:a.mode,slots:a.slots,quietFrom:a.quietFrom,quietTo:a.quietTo,notify:a.notify===true,remote:a.remote===true,leave};
}
export function remaining(p){
  return (p.limits || []).filter(l=>!l.extra && !(p.agent==="antigravity" && /^Claude/i.test(l.name)) && Number.isFinite(l.remaining) && (!l.reset || l.reset>Date.now()))
    .toSorted((a,b)=>a.remaining-b.remaining)[0]?.remaining ?? null;
}
export class Duration{
  constructor(mode,clock=Date.now,monotonic=()=>performance.now()){
    this.mode=mode;
    this.turns=mode==="long"?200:mode==="quick"?8:16;
    this.duration=mode==="long"?8*hour:mode==="quick"?480000:1800000;
    const born=clock(),start=monotonic();
    let used=0;
    this.left=()=>Math.max(0,this.duration-(used=Math.max(used,monotonic()-start,clock()-born)));
    let recent=0;
    this.touch=()=>{recent=this.duration-this.left();};
    this.issue=()=>!this.left()?"Đã hết thời gian của việc.":
      this.duration-this.left()-recent>1800000?"AI không phản hồi trong 30 phút.":"";
    this.repeats=0;
  }
  progress(signature){
    this.repeats=this.last===signature?this.repeats+1:0;
    this.last=signature;
    return this.repeats<3;
  }
}

// Reserve the seats of an entire job together. Never leave two writers
// each waiting to acquire a second seat for review.
export class Workload{
  active=new Map();
  waiting=[];
  constructor(slots=defaults.slots,memory=freemem){this.slots=slots;this.memory=memory;}
  capacity(){return this.memory()<2*1024**3?1:Math.min(this.slots,8,Math.max(1,availableParallelism()));}
  add(entry,run){
    return new Promise((resolve,reject)=>{
      this.waiting.push({...entry,run,resolve,reject});
      this.pump();
    });
  }
  pump(){
    clearTimeout(this.timer);
    const max=this.capacity();
    let used=[...this.active.values()].reduce((n,e)=>n+e.cost,0);
    for(const item of [...this.waiting]){
      const width=Math.min(item.cost,max);
      if(used+width>max || [...this.active.values()].some(x=>x.keys?.some(k=>item.keys?.includes(k))))continue;
      this.waiting.splice(this.waiting.indexOf(item),1);
      this.active.set(item.id,{...item,cost:width});
      used+=width;
      Promise.resolve().then(()=>item.run(width)).then(item.resolve,item.reject).finally(()=>{this.active.delete(item.id);this.pump();});
    }
    this.waiting.forEach((e,i)=>e.position?.(i+1));
    if(this.waiting.length)this.timer=setTimeout(()=>this.pump(),3000).unref();
  }
  first(id){
    const i=this.waiting.findIndex(e=>e.id===id);
    guard(i>=0,"Việc này không còn trong hàng chờ.");
    this.waiting.unshift(...this.waiting.splice(i,1));
    this.pump();
  }
  stop(id){
    const i=this.waiting.findIndex(e=>e.id===id);
    if(i<0)return;
    this.waiting.splice(i,1)[0].resolve(false);
    this.pump();
  }
}

export function workOptions(s,id){
  const cfg=s.load("workload",{}),entry=cfg[id];
  return {...defaults,...entry,slots:cfg.slots || defaults.slots};
}
export function workAction(desk,input,id){
  const s=desk.scope(desk.actor),q=desk.queue;
  if(input.action==="save"){
    guard(!desk.busy && input.confirmed===true,"Đợi việc đang chạy kết thúc.");
    const cfg=workSettings(input.config);
    s.save("workload",{...s.load("workload",{}),[id]:cfg,slots:cfg.slots});
    desk.webPlans.clear();
    q.slots=cfg.slots;
  }else if(input.action==="first"){
    guard(q.waiting.some(x=>x.id===input.id && x.project===id && x.actor===desk.actor),"Không có việc này.");
    q.first(input.id);
  }else guard(input.action==="status","Thao tác không hợp lệ.");
  desk.hub.ping();
  return workOptions(s,id);
}

export function assertReserve(cfg,p){
  const min=cfg.leave[p.id];
  if(min && (remaining(p) ?? -1)<=min)throw Object.assign(Error("Chưa rõ hạn mức hoặc đã tới mức chừa lại. Hãy chọn tài khoản khác."),{kind:"quota",account:p.id});
}
