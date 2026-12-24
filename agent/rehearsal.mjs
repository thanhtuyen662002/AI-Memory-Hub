// A closed simulation for the Windows workbench while S2 is unproven.
// The only instructions are data events. No shell, networking, spawn or IPC.
import { randomUUID } from "node:crypto";
import { clean } from "./secrets.mjs";
import { seal,open } from "./log.mjs";
import { locked,decide,modeFor } from "./permissions.mjs";
import { guard,textIssue } from "../server/files.mjs";

const allowed=s=>typeof s==="string" && s.trim() && s.length<=4096 &&
  !/[\x00-\x1f\x7f-\x9f\p{Cf}]/u.test(s) && !textIssue(s) && clean(s)===s;
const denied=new Set(["network","dns","stdin","escape","kill","writeHost","spawn"]);
export class Rehearsal {
  #running=new Map();
  #closed=false;
  #log=[];
  constructor({notify=()=>{},owner=()=>false,clock=Date.now,timer=setTimeout,cancel=clearTimeout}={}){
    Object.assign(this,{notify,owner,clock,timer,cancel});
  }
  get log(){return structuredClone(this.#log);}
  get active(){return this.#running.size;}
  decline(id,receipt){
    const item=this.#running.get(id);
    if(!item?.waiting || this.owner(receipt,item.card)!==true)return false;
    item.stop("Đã từ chối");return true;
  }
  stop(id){
    const item=this.#running.get(id);
    if(item)item.stop();
  }
  close(){this.#closed=true;for(const item of this.#running.values())item.stop();}
  answer(id,receipt){
    const item=this.#running.get(id);
    if(!item?.waiting || this.clock()>=item.deadline || this.owner(receipt,item.card)!==true)return false;
    item.waiting=false;item.invalidate();item.resume(true);return true;
  }
  async run({actor,name,command,reason,ask=false,events,limit=600000}){
    guard(!this.#closed && this.active<8 &&
      [actor,name,command,reason].every(allowed) && Number.isInteger(limit)&&limit>0&&limit<=600000 &&
      Array.isArray(events)&&events.length<=4096,"Lệnh giả không hợp lệ hoặc chứa thông tin riêng.");
    const id=randomUUID(),at=this.clock();
    const card=Object.freeze({actor,id,name,command,reason,at,simulation:true,blocked:locked});
    let resume,stopped=false,cause="Đã dừng",handle;
    const wait=new Promise(done=>{resume=done;});
    const item={card,deadline:at+(ask?600000:limit),waiting:!!ask,resume,invalidate:()=>{epoch++;this.cancel(handle);},stop:reason=>{if(stopped)return;item.invalidate();if(reason)cause=reason;stopped=true;item.waiting=false;resume(false);item.end?.();}};
    this.#running.set(id,item);
    const emit=(status,more={})=>this.notify({...card,status,...more});
    const finish=(status,code,output="")=>{
      const row={...card,status,code,output,tail:output.slice(-800).split("\n").slice(-5).join("\n"),ended:this.clock()};
      if(this.#log.length>=100)this.#log.shift();
      this.#log.push(row);this.notify(structuredClone(row));
      return structuredClone(row);
    };
    let epoch=0;
    const expire=n=>()=>{if(n===epoch)item.stop("Hết thời gian");};
    try{
      handle=this.timer(expire(epoch),ask?600000:limit);
      if(ask){
        emit("Chờ duyệt");
        if(!await wait || stopped)return finish(cause,null);
        this.cancel(handle);item.deadline=this.clock()+limit;handle=this.timer(expire(epoch),limit);
      }
      if(stopped)return finish(cause,null);
      emit("Đang mô phỏng");
      // Keep the untrusted stream private until its final boundary. Never
      // send a prefix which a later fragment can turn into a credential.
      const chunks=[];
      const filtered=()=>{
        const raw=chunks.join("").replaceAll("\r\n","\n");
        if(/[\x00-\x08\x0b-\x1f\x7f-\x9f\p{Cf}]/u.test(raw))return "[đã ẩn]";
        const text=clean(raw);
        return textIssue(text,2000000)?"[đã ẩn]":text;
      };
      let size=0,code=null;
      for(const e of events){
        if(stopped || this.clock()>=item.deadline)return finish(stopped?cause:"Hết thời gian",null);
        if(!e || typeof e!=="object")return finish("Sai kịch bản",null);
        if(denied.has(e.type))return finish("Bị chặn",null);
        if(e.type==="server"||e.type==="forever"){
          await new Promise(done=>{item.end=done;});
          return finish(cause,null,filtered());
        }
        if(e.type==="exit" && Number.isInteger(e.code)){code=e.code;break;}
        if(e.type!=="output"||typeof e.text!=="string")return finish("Sai kịch bản",null);
        size+=Buffer.byteLength(e.text);
        if(size>1000000)return finish("Đầu ra quá lớn, đã dừng",null);
        chunks.push(e.text);
      }
      const output=filtered();
      if(stopped)return finish(cause,null,output);
      return finish(code===null?"Thiếu mã thoát":"Đã kết thúc",code,output);
    }finally{this.cancel(handle);this.#running.delete(id);}
  }
}

const audit=(id,base)=>({id,base,kind:"simulation"});
export function activity(bench,id){
  if(!bench.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='simulation'").get())return [];
  return bench.db.prepare("SELECT id,body FROM simulation WHERE job=? ORDER BY rowid").all(id)
    .map(row=>open(bench.key,{...audit(row.id,id),blob:row.body}));
}
export async function simulate(bench,job,work,options={}){
  const slot=options.slot??0;
  guard(bench.opened.has(job.id) && Number.isInteger(slot) && job.copies[slot],"Cần một bản nháp đang mở.");
  bench.db.exec("CREATE TABLE IF NOT EXISTS simulation(id TEXT PRIMARY KEY,job TEXT REFERENCES jobs(id) ON DELETE CASCADE,body TEXT)");
  const actor=job.config.handoff?options.assignee:job.config.writers[slot];
  guard(job.config.writers.includes(actor),"Chưa chọn người viết.");
  const pending=new Set();
  const host=new Rehearsal({...options,notify:row=>{
    if(row.ended!=null)bench.db.prepare("INSERT INTO simulation VALUES(?,?,?)")
      .run(row.id,job.id,seal(bench.key,audit(row.id,job.id),row));
    options.notify?.(row);
  }});
  const run=spec=>{
    const ai=job.config.handoff?options.provider:spec.actor;
    modeFor(ai);
    guard(actor===spec.actor &&
      decide({project:bench.project,machine:"local",ai,action:"command"}).reason===locked,
      "Chỉ hỗ trợ mô phỏng khi khóa lệnh.");
    const result=host.run(spec);
    pending.add(result);
    result.then(()=>pending.delete(result),()=>pending.delete(result));
    return result;
  };
  try{return await work({run,cwd:job.copies[slot],env:Object.freeze({}),stop:id=>host.stop(id),
    answer:(id,receipt)=>host.answer(id,receipt),decline:(id,receipt)=>host.decline(id,receipt)});}
  finally{host.close();await Promise.allSettled(pending);}
}
