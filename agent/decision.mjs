// Trusted host callbacks only. Neither the model nor a UI message supplies a
// check result, permission level, chosen version, reviewer or write target.
import { guard,textIssue } from "../server/files.mjs";
import { fingerprint,scopeCheck,foldPath } from "./workbench.mjs";
import { History } from "./history.mjs";
import { decide } from "./permissions.mjs";
import { clean } from "./secrets.mjs";
const testPath=/(?:^|\/)(?:__tests__|tests?|specs?)(?:\/|$)|(?:^|[./_-])(?:spec|test)(?:[./_-]|$)/i;
const runs=/(?:^|\/)(?:\.github|\.circleci|\.gitlab|\.husky|scripts|hooks|package\.json|.*config.*|.*rc|dockerfile.*|makefile|agents\.md|claude\.md|gemini\.md|.*instructions.*|.*lock.*|pyproject\.toml|cargo\.toml|go\.mod|.*\.(?:cmd|bat|ps1|sh|ya?ml|csproj|toml))(?:\/|$)/i;
export const sensitive=p=>testPath.test(p)||runs.test(p);
const safe=s=>typeof s==="string" && s.trim() && !textIssue(s) && clean(s)===s?s:"[đã ẩn]";
export class Decision {
  #revision=0;
  #removed=new Set();
  #current;
  #grant;
  #state="plan";
  constructor({bench,targets,job,reviewer,repair=false,check,review,owner,access}){
    Object.assign(this,{job,reviewer,repair,check,review,owner,access});
    this.history=new History(bench,targets,{authorize:(t,p)=>this.#grant===p && this.#current?.ticket===t});
    this.plan={goal:safe(job.config.goal),scope:job.config.scope.map(safe),writers:job.config.writers.map(safe),
      reviewer:safe(reviewer),permission:"Chỉ sửa trong bản nháp. Cần duyệt trước khi lưu."};
  }
  start(receipt){
    guard(this.#state==="plan" && this.owner(receipt,"start",this.plan)===true,"Cần chủ dự án duyệt mục tiêu.");
    this.#state="working";
  }
  #read(){
    const r=this.job.inspect();
    guard(!r.conflicts.length,"Chưa gộp xong.");
    const delta=r.delta.filter(f=>!this.#removed.has(foldPath(f.path)));
    return {...r,delta,version:fingerprint(delta),...scopeCheck(delta,this.job.config.scope)};
  }
  async evaluate(){
    guard(this.#state==="working","Bản nháp đã đóng.");
    const rev=++this.#revision;
    this.#current=undefined;
    const job={config:this.job.config,inspect:()=>this.#read(),checkSource:this.job.checkSource};
    const ticket=this.history.preview(job),{delta}=this.#read();
    const sensitivePaths=delta.filter(f=>sensitive(f.path)).map(f=>f.path);
    const locked=this.repair && delta.some(f=>f.before!==null && testPath.test(f.path));
    const ask={version:ticket.version,delta};
    const tests=await this.check(structuredClone(ask));
    const review=await this.review(structuredClone(ask));
    guard(this.#revision===rev && this.#read().version===ticket.version,"Bản nháp đã đổi.");
    const passed=tests?.passed===true && tests.version===ticket.version &&
      review?.version===ticket.version && review.reviewer===this.reviewer && review.approved===true &&
      Array.isArray(review.issues) && review.issues.every(x=>x?.level==="Nhẹ" && safe(x.message)!=="[đã ẩn]");
    const ready=passed && !locked;
    const model={...this.plan,id:ticket.id,ready,tests:safe(tests?.summary),review:safe(review?.summary),
      summary:safe(review?.change),uncertain:locked?"Không được sửa bài thử cũ khi sửa lỗi.":safe(review?.uncertain),
      files:delta.map(({path,before,after})=>({path,before,after})),
      confirm:[...new Set([...sensitivePaths,...ticket.outside])],devices:ticket.devices.map(safe),
      sync:ticket.sync,over:ticket.over,deleted:delta.filter(f=>f.after===null).map(f=>f.path),
      counts:[ticket.added.length,ticket.edited.length,ticket.deletes.length,ticket.moves.length],moves:ticket.moves};
    this.#current={ticket,ready,model};
    return structuredClone(model);
  }
  async act(id,action,receipt,path){
    const current=this.#current;
    guard(current && id===current.ticket.id && this.#state==="working","Thẻ đã cũ.");
    const {ticket,ready,model}=current;
    guard(this.owner(receipt,action,structuredClone(model),path)===true,"Cần chủ dự án xác nhận.");
    if(action==="omit"){
      guard(model.files.some(f=>f.path===path),"Không có tệp này.");
      this.#removed.add(foldPath(path));
      this.#current=undefined;
      return this.evaluate();
    }
    if(action==="discard"||action==="continue"){
      this.#current=undefined;this.#revision++;
      if(action==="discard"){this.job.release();this.#state="closed";}
      return;
    }
    guard(action==="save" && ready && this.access?.()===true &&
      decide({project:this.history.bench.project,machine:"local",ai:"codex",action:"saveProposal"}).decision==="ask","Chưa đủ điều kiện lưu.");
    for(const f of model.confirm)guard(this.owner(receipt,"sensitive",id,f)===true,"Cần xác nhận tệp riêng.");
    if(model.deleted.length>10)guard(this.owner(receipt,"delete",id,model.deleted)===true,"Cần xác nhận xóa.");
    if(model.over)guard(this.owner(receipt,"bulk",id)===true,"Cần xác nhận số lượng.");
    if(model.sync)guard(this.owner(receipt,"sync",id,ticket.devices)===true,"Cần xác nhận đồng bộ.");
    const p=this.#grant={review:ticket.version,checks:ticket.version,owner:ticket.token};
    try{
      const result=this.history.apply(ticket,p);
      this.#state="saved";this.job.release();
      return result;
    }finally{this.#current=undefined;this.#grant=undefined;}
  }
}
