// A closed simulation for the Windows workbench while S2 is unproven.
// The only instructions are data events. No shell, networking, spawn or IPC.
import { randomUUID } from "node:crypto";
import { clean } from "./secrets.mjs";
import { locked } from "./permissions.mjs";
import { guard,textIssue } from "../server/files.mjs";

const allowed=s=>typeof s==="string" && s.trim() && s.length<=4096 &&
  !/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(s) && !textIssue(s) && clean(s)===s;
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
  stop(id){
    const item=this.#running.get(id);
    if(item)item.stop();
  }
  close(){this.#closed=true;for(const item of this.#running.values())item.stop();}
  answer(id,receipt){
    const item=this.#running.get(id);
    if(!item?.waiting || this.clock()>=item.deadline || this.owner(receipt,item.card)!==true)return false;
    item.waiting=false;item.resume(true);return true;
  }
  async run({actor,name,command,reason,ask=false,events,limit=600000}){
    guard(!this.#closed && this.active<8 && this.#log.length+this.active<100 &&
      [actor,name,command,reason].every(allowed) && Number.isInteger(limit)&&limit>0&&limit<=600000 &&
      Array.isArray(events)&&events.length<=4096,"Lệnh giả không hợp lệ hoặc chứa thông tin riêng.");
    const id=randomUUID(),at=this.clock();
    const card=Object.freeze({actor,id,name,command,reason,at,simulation:true,blocked:locked});
    let resume,stopped=false,cause="Đã dừng",handle;
    const wait=new Promise(done=>{resume=done;});
    const item={card,deadline:at+limit,waiting:!!ask,resume,stop:()=>{stopped=true;resume(false);item.end?.();}};
    this.#running.set(id,item);
    const emit=(status,more={})=>this.notify({...card,status,...more});
    const finish=(status,code,output="")=>{
      const row={...card,status,code,output,tail:output.split("\n").slice(-5).join("\n"),ended:this.clock()};
      this.#log.push(row);this.notify(structuredClone(row));
      return structuredClone(row);
    };
    try{
      handle=this.timer(()=>{cause="Hết thời gian";item.stop();},limit);
      if(ask){
        emit("Chờ duyệt");
        if(!await wait || stopped)return finish(cause,null);
      }
      if(stopped)return finish(cause,null);
      emit("Đang mô phỏng");
      // Keep the untrusted stream private until its final boundary. Never
      // send a prefix which a later fragment can turn into a credential.
      const chunks=[];
      let size=0,code=null;
      for(const e of events){
        if(stopped || this.clock()>=item.deadline)return finish(stopped?cause:"Hết thời gian",null);
        if(denied.has(e.type))return finish("Bị chặn",null);
        if(e.type==="server"||e.type==="forever"){
          await new Promise(done=>{item.end=done;});
          return finish(cause,null);
        }
        if(e.type==="exit" && Number.isInteger(e.code)){code=e.code;break;}
        if(e.type!=="output"||typeof e.text!=="string")return finish("Sai kịch bản",null);
        size+=Buffer.byteLength(e.text);
        if(size>1000000)return finish("Đầu ra quá lớn, đã dừng",null);
        chunks.push(e.text);
      }
      const text=clean(chunks.join(""));
      const output=textIssue(text,1000000)?"[đã ẩn]":text;
      return finish(code===null?"Thiếu mã thoát":"Đã kết thúc",code,output);
    }finally{this.cancel(handle);this.#running.delete(id);}
  }
}
