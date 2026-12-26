// The engine of the website, at work on this PC. Accounts, rooms, plans and
// drafts are the same. The AI programs run here, their sign-ins stay here, and
// the files are those of the project folder, which the Mirror keeps equal with
// the VPS and the other machines.
import { documentFiles } from "./documents.mjs";
import { createHmac, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Engine, safeError, told } from "../server/engine.mjs";
import { TokenLogin } from "../server/codex-token.mjs";
import { digest, discard, guard, scan } from "../server/files.mjs";
import { signIns } from "../server/profile-routing.mjs";
import { drafts, saveReviewed, keepDraft, dropDraft } from "../server/saves.mjs";
import { execute, perform } from "../server/sandbox.mjs";
import { requireRight,localAccess,directAllowed,accessProblem,extensionAllowed } from "./permissions.mjs";
import { Worker } from "node:worker_threads";
import { deskBox,openInteractive } from "./desk-box.mjs";
import {commandSession} from "./box-session.mjs";
import {commandCard} from "./box-packages.mjs";
import {available} from "./isolated-run.mjs";
import { diskSave, diskUndo,diskDrop,restoreDirect } from "./disk-changes.mjs";
import { locate } from "./runner.mjs";
import { identity } from "./identity.mjs";

const key = (project) => "work-" + digest(project);
// The one other thing Antigravity may be asked: to delete talks by their names.
const forgets = ([a, b, c, ...ids]) => a === "conversations" && b === "clean" && c === "--yes" && ids.length > 0 && ids.every((id) => /^[0-9a-f-]{36}$/.test(id));
export const noFolder = "Dự án này chưa có thư mục trên máy. Chọn thư mục trong Cài đặt → Thư mục & máy rồi thử lại.";
const oneGoogle = "Bản Antigravity trên máy chỉ giữ được một tài khoản Google. Cập nhật Antigravity trong Công cụ AI trên máy rồi thử lại, hoặc đăng nhập tài khoản này ở máy khác.";

import {Workload,Duration,workOptions,workAction,assertReserve,remaining} from "./workload.mjs";
import {roomPictures} from "./attachments.mjs";
import {configure,extensions} from "./extensions.mjs";
import {Database} from "./database.mjs";
import {Storage, erase} from "./storage.mjs";
import { KEPT, Talks } from "../server/talks.mjs";
import { readerTools } from "./reader-tools.mjs";
import { notesOf } from "./memory.mjs";
import { AccountFolders, placesOf } from "./place.mjs";
import { commitOf } from "./trace.mjs";
import { windowTalk } from "./window-talk.mjs";

export class Desk extends Engine {
  alerts=new Map();
  notice(project,task,id,review=false){
    if(!this.actor || !this.live || !project || !task)return;
    const cfg=workOptions(this.scope(this.actor),key(project));
    if(!cfg.notify)return;
    const h=new Date().getHours(),{quietFrom:a,quietTo:b}=cfg;
    if(a>b?h>=a || h<b:h>=a && h<b)return;
    this.alerts.set(id,{actor:this.actor,project,task,id,review,until:Date.now()+60000});
    if(this.alerts.size>24)this.alerts.delete(this.alerts.keys().next().value);
    this.hub.ping();
  }
  notices(){
    return [...this.alerts.values()].filter(x=>x.actor===this.actor && x.until>Date.now()).map(({project,task,id,review})=>({project,task,id,review}));
  }
  webPlans=new Map();
  invite(project,task,id){
    const actor=this.actor,folder=this.hub.connector.binding(project);
    if(!actor || !folder || !this.live || this.level(project)!=="draft" ||
      !workOptions(this.scope(actor),key(project)).remote)return {};
    const deskTicket=randomUUID();
    this.webPlans.set(id,{actor,folder,task,project,deskTicket});
    if(this.webPlans.size>48)this.webPlans.delete(this.webPlans.keys().next().value);
    return {deskTicket};
  }
  acceptsWeb(item){
    const {task,project,id,deskTicket}=item,plan=this.webPlans.get(id);
    if(!(item.remaining>0 && item.remaining<=15000) || !plan || plan.inFlight || plan.actor!==this.actor || task!==plan.task || project!==plan.project ||
      deskTicket!==plan.deskTicket || !this.hub.connector.here(project) ||
      plan.folder!==this.hub.connector.binding(project) || this.level(project)!=="draft" ||
      !workOptions(this.scope(this.actor),key(project)).remote || this.closed || this.hub.suspended)return false;
    plan.inFlight=true;
    return true;
  }
  webResult(item,ok){
    const plan=this.webPlans.get(item.id);
    if(plan?.deskTicket!==item.deskTicket)return;
    if(ok)this.webPlans.delete(item.id);
    else plan.inFlight=false;
  }
  queue=new Workload();
  processes=new Set();
  get queued(){return this.localDraft;}
  async extensions(input,verify){
    const actor=this.actor,id=key(input.project);
    const enabling=input.action==="enable" || (["git","web"].includes(input.action) && input.on===true);
    const allowed=()=>!enabling || extensionAllowed(this.level(input.project));
    guard(allowed(),"Chọn Bản nháp trước khi bật công cụ.");
    const active=()=>this.actor===actor && directAllowed({...input,level:"draft"},this) && this.directAt(input.project)!=="here" && allowed();
    guard(active(),"Chọn đúng dự án trên máy.");
    this.names.set(id,input.project);
    return configure({id,s:this.scope(actor),folder:input.folder,active},input,verify)
      .then(data=>{this.warm.end(e=>e.project===id);return data;});
  }
  workload(input){
    guard(directAllowed({...input,level:"draft"},this) && this.directAt(input.project)!=="here","Hãy chọn đúng dự án trên máy.");
    return workAction(this,input,key(input.project));
  }
  workState(project){
    if(!this.actor || !this.live)return;
    const s=this.scope(this.actor),id=key(project),cfg=workOptions(s,id);
    const list=[...this.jobs.values()].filter(j=>j.actor===this.actor && j.project===id && j.status==="running");
    const profiles=this.accounts(s,id);
    return {device:this.hub.log.device,mode:cfg.mode,notify:cfg.notify,quietFrom:cfg.quietFrom,quietTo:cfg.quietTo,
      list:list.map(j=>({id:j.id,task:j.task,position:j.position,used:j.crew?.used || 0,limit:j.crew?.limit,
        since:j.started || j.at,remaining:profiles.filter(p=>j.people?.includes(p.id)).map(p=>remaining(p))}))};
  }
  async job(s,a,j){
    if(!this.localDraft)return super.job(s,a,j);
    const id=j.project,project=this.names.get(id),folder=this.place(id).folder;
    const approval=this.tickets.get(j.id);
    this.tickets.delete(j.id);
    const cfg=workOptions(s,id),q=this.queue,plan=a.teamBuild?.plan;
    q.slots=cfg.slots;
    const profiles=this.accounts(s,id).filter(p=>p.enabled && p.state==="ready");
    j.available=p=>!cfg.leave[p.id] || (remaining(p) ?? -1)>cfg.leave[p.id];
    const preferred=profiles.find(p=>p.id===a.crew?.lead && j.available(p)) || profiles.find(p=>p.method!=="api" && j.available(p));
    const people=j.people=plan?[...plan.parts,...plan.reviewers].map(p=>p.profileId)
      :a.crew?.members?.length?a.crew.members:[a.crew?preferred?.id:a.profileId].filter(Boolean);
    const cost=plan?Math.max(plan.parts.length,plan.reviewers.length):
      a.crew?q.slots?Math.max(1,Math.min(people.length,q.capacity())):Infinity:1;
    const fail=e=>{
      if(this.closed)return;
      if(plan && drafts(s,id).some(x=>x.id===j.id && x.queued))dropDraft(s,id,j.id);
      if(e.kind)Object.assign(j,told(e));
      j.status=j.cancelled?"cancelled":"error";j.error=j.cancelled?"Đã dừng.":safeError(e);
      j.ended=Date.now();
      this.record(s,j,this.view(j));
    };
    try{
      // Expiry limits intake. A grant then belongs to this job object, even in a long queue.
      if(a.teamBuild?.box){
        guard(approval && approval.until>Date.now() && approval.actor===j.actor && j.actor===this.actor &&
          approval.id===id && approval.folder===folder && folder && !j.cancelled && this.level(project)==="draft",
          "Chưa duyệt chạy lệnh cho việc này.");
        this.boxGrants.set(j,approval);
      }
      if(cfg.mode==="long" && plan?.hubTools && !a.teamBuild.draft){
        keepDraft(s,id,{id:j.id,plan,request:a.teamBuild.request,files:[],queued:true,ready:false,
          open:plan.parts.map((_,seat)=>({kind:"lost",seat,text:"Làm tiếp từ hàng chờ."})),problems:[]},undefined,true);
      }
      j.halt=()=>q.stop(j.id);
      const go=await q.add({id:j.id,actor:j.actor,project:id,cost,
        position:n=>{j.position=n;j.step="Hàng chờ · vị trí "+n;this.hub.ping();}},async width=>{
        delete j.position;
        j.step="Đang chuẩn bị";
        guard(!j.cancelled && !this.closed && !this.hub.suspended && this.actor===j.actor &&
          folder===this.place(id).folder && this.hub.connector.here(project),"Nơi chạy đã đổi.");
        guard(!accessProblem(this.level(project),{...a,op:"start"},this.directAt(project)),"Quyền của dự án đã đổi.");
        j.started=Date.now();
        if(cfg.mode==="long")this.warm.end(e=>e.project===id);
        if(cfg.mode!=="normal")j.budget=new Duration(cfg.mode);
        j.slots=width;
        j.space=()=>q.space();
        j.ready=async()=>{
          for(let i=0;i<100 && [...this.processes].some(p=>p.stopping);i++)
            await new Promise(resolve=>setTimeout(resolve,40));
          guard(!this.closed && !j.cancelled,"Đã dừng.");
        };
        await j.ready();
        j.verify=p=>assertReserve(cfg,p);
        if(!plan && !a.crew)for(const p of this.accounts(s,id))if(people.includes(p.id))j.verify(p);
        const lease=this.hub.log.lease(j.task);
        const verify=()=>{
          if(!lease || cfg.mode!=="long")return true;
          const current=this.hub.log.lease(j.task);
          const age=Math.max(0,Date.now()-this.hub.last);
          return current?.id===lease.id && this.hub.left(lease)>age;
        };
        guard(verify(),"Đã mất quyền giữ việc. Kiểm tra kết nối rồi làm tiếp.");
        const watch=lease && cfg.mode==="long" && setInterval(()=>{
          const cause=!verify()?"Đã mất quyền giữ việc. Hãy kiểm tra kết nối.":j.budget.issue();
          if(cause && !j.cancelled){j.interruption=cause;this.halt(j);}
        },3000).unref();
        try{await super.job(s,a,j);}finally{
          clearInterval(watch);
          if(!this.closed && (j.cancelled || j.status==="error") && drafts(s,id).some(x=>x.id===j.id && x.queued))dropDraft(s,id,j.id);
        }
        return true;
      });
      if(!go)fail(Error("Đã dừng chờ."));
    }catch(e){fail(e);}
    finally{this.boxGrants.delete(j);this.hub.ping();}
  }
  database=new Database(id=>this.level(this.names.get(id)),()=>this.hub.ping());
  sql(input){
    const {project,action}=input;
    guard(directAllowed({...input,level:"draft"},this) && this.directAt(input.project)!=="here","Hãy mở lại dự án trên máy đã chọn.");
    const id=key(project),s=this.scope(this.actor),db=this.database;
    this.names.set(id,project);
    if(action==="save" || action==="remove"){
      guard(input.confirmed===true,"Hãy xác nhận rồi lưu.");
      db.configure(s,id,action==="save"?{...input.connection,folder:input.folder}:null);
    }else if(action==="answer")db.answer(id,input.ticket,input.allow);
    else guard(action==="status","Chưa nhận ra yêu cầu.");
    return db.status(s,id);
  }
  where = "Hub Windows";
  launch = opts => {
    if (!["login","limits","cli","test"].includes(opts.operation)) throw Error("Không nhận ra thao tác.");
    const service = opts.operation==="login" || opts.operation==="limits";
    if (service && opts.id === "claudecode") {
      const valid = [["auth","login","--claudeai"], ["auth","status","--json"], ["auth","logout"]];
      guard(opts.operation === "login" && !opts.key && valid.some(args => JSON.stringify(args) === JSON.stringify(opts.params)),
        "Không nhận ra thao tác Claude Code.");
    } else if (service && !["app-server","usage","login"].includes(opts.params?.[0]) && !(opts.id==="antigravity" && forgets(opts.params))) throw Error("Không nhận ra thao tác.");
    requireRight({ ai:opts.id, action: service ? "account"
      : opts.draft !== undefined || opts.write ? "command"
      : opts.operation === "test" ? "deskTest" : "read",
      project:service ? "account" : opts.project, machine:this.hub.log.device });
    if(opts.operation!=="cli")return deskBox(opts);
    for(const p of this.processes)if(p.killed || p.exitCode!==null || p.signalCode!==null)this.processes.delete(p);
    const seats=this.queue.slots || Infinity;
    if(this.processes.size>=seats){
      const idle=new Set(this.warm.kept.map(e=>e.session.child));
      this.warm.end(()=>true);
      for(const p of idle)this.processes.delete(p);
    }
    guard(this.processes.size<seats,"Đã dùng hết chỗ cho AI trên máy.");
    const child=deskBox(opts),kill=child.kill;
    child.kill=(...args)=>{
      const stopped=kill(...args);
      if(stopped)child.stopping=true;
      return stopped;
    };
    this.processes.add(child);
    child.once("close",()=>this.processes.delete(child));
    return child;
  };
  live = true;
  get localDraft() { return this.live; }
  // The browser is on this PC too, so Codex hears by itself that somebody signed in.
  ways = ["device", "api", "browser", "subscription"];
  names = new Map();
  storage = new Storage(this);
  // The owner starts anew. Nothing of a run stays in memory either.
  forget() {
    this.warm.end(() => true);
    for (const [k, j] of this.jobs) if (j.status !== "running") this.jobs.delete(k);
    this.seen.clear();
  }
  // The sessions of the AIs of this account.
  folders = new Map();
  talks() {
    return this.actor && this.localDraft ? this.scope(this.actor).talks : undefined;
  }
  // Where a turn worked, for the row that ends it.
  trace({ project, task, since }) {
    try {
      const folder = this.hub.connector.binding(project), commit = commitOf(folder);
      const sessions = (this.talks()?.rows || []).filter((x) => x.task === task && x.at >= since).map(({ agent, id }) => ({ agent, id }));
      return { trace: { folder, ...(commit && { commit }), ...(sessions.length && { sessions }) } };
    } catch {} // The turn ends all the same.
  }
  // Takes away the sessions nobody goes on with, with the programs' own means and
  // then by hand. Not while an AI works.
  async erase() {
    const talks = this.talks();
    if (!talks || this.busy || this.erasing || this.hub.suspended || this.closed) return;
    // Nobody works, so a loose one is from a run that broke off.
    talks.end((x) => x.loose || Date.now() - x.at > KEPT);
    const { gone } = talks;
    if (!gone.length) return;
    this.erasing = true;
    try {
      const s = this.scope(this.actor), profiles = s.load("profiles", []);
      for (const [account, rows] of Map.groupBy(gone, (x) => x.account)) {
        const p = profiles.find((x) => x.id === account), ids = rows.map((x) => x.id), home = p && this.homeOf(s, p);
        if (p && existsSync(home)) {
          await this.unlist(this.options(s, p, this.dir), ids).catch(() => {});
          if (this.closed) return;
          erase(home, ids);
        }
        talks.erased(rows);
      }
    } finally {
      this.erasing = false;
    }
  }
  async unlist(opts, ids) {
    if (opts.id === "antigravity")
      for (let i = 0; i < ids.length; i += 100)
        await execute(this.launch({ ...opts, operation: "limits", params: ["conversations", "clean", "--yes", ...ids.slice(i, i + 100)], timeout: 30000 }));
    if (opts.id !== "codex") return;
    const child = this.launch({ ...opts, operation: "limits", params: ["app-server"], timeout: 30000 });
    const send = (x) => child.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...x }) + "\n");
    let left = ids.length;
    const over = execute(child, { interactive: true, onLine: (e) => {
      if (e.id === 0) {
        send({ method: "initialized" });
        ids.forEach((threadId, i) => send({ id: i + 1, method: "thread/delete", params: { threadId } }));
      } else if (e.id > 0 && !--left) child.stdin.end();
    } });
    send({ id: 0, method: "initialize", params: { clientInfo: { name: "memory_hub", version: "2.0.0" } } });
    await over;
  }
  // The files as they were read last, by project.
  seen = new Map();
  constructor(hub) {
    const { ai: dir, accounts, temp, apart } = placesOf(hub.dir);
    for (const x of [dir, accounts, temp]) mkdirSync(x, { recursive: true });
    super(dir, createHmac("sha256", hub.log.key).update("desk/v1").digest("hex"), (opts, job, prompt) => perform(opts, job, prompt, this.launch));
    this.hub = hub;
    this.temp = temp;
    this.folderNames = apart ? new AccountFolders(accounts) : null;
    this.homes = accounts;
    this.signedAs = new Map();
    this.tokenLogin = new TokenLogin((_, token) => this.accepts(token));
    this.sweep();
    this.timer = setInterval(() => {
      for (const [k, j] of this.jobs)
        if (j.status !== "running" && Date.now() - (j.ended || j.at) > 900000) this.jobs.delete(k);
      void this.storage.sweep().catch(() => {});
      void this.erase().catch(() => {});
    }, 60000);
    this.timer.unref();
  }
  get actor() {
    return this.hub.member;
  }
  get busy() {
    return !!this.direct || this.pendingSaves.size > 0 || this.logins.size > 0 || [...this.jobs.values()].some((j) => j.status === "running");
  }
  // Windows has a limit for the length of a path, and the projects need it.
  folder() {
    return this.dir;
  }
  // With a name that says whose it is, once the owner chose a place for the Hub.
  homeOf(s, p) {
    // The tests of a project are no account. They have no name and get no folder.
    return this.folderNames && p.agent !== "test" ? this.folderNames.of(p) : super.homeOf(s, p);
  }
  // Before anybody works: folders under the names the accounts have now. What a
  // session knows of its folder is wrong after that, so it does not go on.
  settle(moved) {
    const talks = this.talks();
    if (!talks) return;
    const s = this.scope(this.actor), renamed = this.folderNames ? s.load("profiles", []).filter((p) => this.folderNames.rename(p)).map((p) => p.id) : [];
    talks.end((x) => moved || renamed.includes(x.account));
  }
  sweep() {
    for (const name of readdirSync(this.temp)) if (/^(?:session|auth|check)-/.test(name)) discard(join(this.temp, name));
  }
  // Files are read from the folder and written into it. Everything else is
  // sealed, as on the VPS.
  scope(actor) {
    const s = Object.assign(super.scope(actor), { temp: this.temp }), { load, save } = s;
    s.load = (id, fallback) => {
      if (id.startsWith("work-")) {
        const { files } = this.read(id);
        this.seen.set(id, files);
        return files;
      }
      if (id.startsWith("withheld-")) return this.read("work-" + id.slice(9)).withheld;
      return load(id, fallback);
    };
    s.save = (id, data) => {
      if (id.startsWith("withheld-")) return;
      if (!id.startsWith("work-")) return save(id, data);
      this.write(id, data);
      this.warm.stored(actor, id, data);
    };
    s.documents=id=>{
      const {project}=this.place(id);
      return project && this.actor===actor && this.hub.log && this.hub.connector.here(project)?documentFiles(this.hub.log,project):[];
    };
    if(this.localDraft){
      s.talks=new Talks(s,this.folders);
      s.reader=readerTools;
      // What an AI may have been told and must not go on with once it is gone.
      s.standing=id=>{
        const {project}=this.place(id),{log}=this.hub;
        if(!project || this.actor!==actor || !log)return [];
        return [...notesOf(log,project).map(n=>["note",n.id,n.tag,n.text].join(" ")),...s.documents(id).map(d=>"document "+d.file)];
      };
      s.disk=async(id,plan,job)=>{
        const {folder}=this.place(id);
        guard(folder,noFolder);
        const cache=join(s.root,"copy-"+digest(JSON.stringify([actor,id,folder])));
        const result=await this.readCopy(id,folder,cache,plan?.disk?.bytes,job);
        if(plan)result.assetCache=cache;
        if(!plan && await available().catch(()=>false))result.disk.commands=commandCard(result.files);
        return result;
      };
      s.long=id=>workOptions(s,id).mode==="long";
      s.pictures=(id,job)=>{
        const {folder,project}=this.place(id),log=this.hub.log;
        if(!project || !log?.events?.has(job.id))return;
        const active=()=>!job.cancelled && !this.closed && !this.hub.suspended && this.actor===actor && log===this.hub.log &&
          this.hub.connector.here(project) && this.place(id).folder===folder;
        let event=log.events.get(job.id);
        for(let i=0;i<8 && event && event.type!=="user";i++)event=log.events.get(event.run || event.ref);
        if(active() && event?.type==="user" && event.task===job.task && event.project===project)
          return roomPictures(log,project,job.task,event.id,active,event.id===job.id);
      };
      s.extensions=(id,job)=>{
        const {folder,project}=this.place(id);
        if(!folder)return;
        const active=()=>extensionAllowed(this.level(project)) && !job.cancelled && !this.closed && !this.hub.suspended && this.actor===actor &&
          this.hub.connector.here(project) && this.place(id).folder===folder;
        // Read only is the owner's own choice, and it closes the web as well.
        if(!active())return {web:false,brief:""};
        job.extensionStop??=new AbortController();
        return extensions({s,id,folder,active,signal:job.extensionStop.signal,save:(data,signal)=>{
          const media=s.pictures(id,job);
          guard(media,"Không có nơi lưu ảnh.");
          return media.save(data,signal);
        }});
      };
      s.sql=(id,job)=>{
        const {folder,project}=this.place(id);
        if(!folder)return;
        return this.database.tools(s,id,job.id,()=>!job.cancelled && !this.closed && !this.hub.suspended &&
          this.actor===actor && this.hub.connector.here(project) && this.place(id).folder===folder,folder,ticket=>this.notice(project,job.task,ticket,true));
      };
      s.stopSql=job=>this.database.stop(job);
      s.box=(id,job,files,root)=>{
        const ticket=this.boxGrants.get(job),{folder,project}=this.place(id);
        this.boxGrants.delete(job);
        guard(ticket && actor===this.actor && ticket.actor===actor && ticket.id===id && ticket.folder===folder &&
          !job.cancelled && !this.closed && !this.hub.suspended && this.hub.connector.here(project) &&
          this.level(project)==="draft","Chưa duyệt chạy lệnh cho việc này.");
        return commandSession(ticket,files,root);
      };
      s.undoDisk=(id,save,list)=>diskUndo(this,s,id,save,list);
      s.dropDisk=(id,job)=>diskDrop(this,s,id,job);
    }
    return s;
  }
  // Names only. The sign-ins stay on this PC.
  roster() {
    return this.actor ? signIns(this.scope(this.actor).load("profiles", [])) : [];
  }
  places() {
    return this.others || [];
  }
  place(id) {
    const project = this.names.get(id), folder = project && this.hub.connector.binding(project);
    return { project, folder: folder && existsSync(folder) ? folder : "" };
  }
  copies = new Map();
  async readCopy(id,root,cache,approvedBytes,job){
    const actor=this.actor,signal=(job.copyStop??=new AbortController()).signal;
    const active=()=>guard(!signal.aborted && !job.cancelled && !this.closed && this.actor===actor &&
      root===this.place(id).folder,"Dự án đã đổi hoặc đã dừng.");
    while(this.copies.has(id)){
      active();
      const stop=Promise.withResolvers();
      const abort=()=>stop.reject(Error("Đã dừng chờ tạo bản sao."));
      signal.addEventListener("abort",abort,{once:true});
      try{await Promise.race([this.copies.get(id).done.catch(()=>{}),stop.promise]);}
      finally{signal.removeEventListener("abort",abort);}
    }
    active();
    const worker=new Worker(new URL("./disk-job.mjs",import.meta.url),{workerData:{root,cache,approvedBytes}});
    const done=new Promise((resolve,reject)=>{
      worker.once("message",m=>m.error?reject(Error(m.error)):resolve(m.value));
      worker.once("error",()=>reject(Error("Không tạo được bản sao trên máy.")));
      worker.once("exit",()=>reject(Error("Đã dừng tạo bản sao.")));
    });
    const abort=()=>void worker.terminate();
    signal.addEventListener("abort",abort,{once:true});
    this.copies.set(id,{worker,done});
    try{const value=await done;active();return value;}
    finally{this.copies.delete(id);signal.removeEventListener("abort",abort);}
  }
  scans = new Map();
  async catalog(id,known,question,job={},offset=0) {
    const { folder }=this.place(id), actor=this.actor;
    guard(folder,noFolder);
    const db=join(this.dir,"index-"+digest(JSON.stringify([actor,id,folder]))+".db");
    if (this.scans.has(id)) {
      const stop=Promise.withResolvers();
      job.halt=()=>stop.reject(Error("Đã dừng."));
      try {
        while(this.scans.has(id)) await Promise.race([this.scans.get(id).done.catch(()=>{}),stop.promise]);
      } finally {delete job.halt;}
    }
    guard(actor===this.actor && !this.closed && !this.hub.suspended && folder===this.place(id).folder,"Dự án đã đổi.");
    guard(!job.cancelled,"Đã dừng.");
    const worker=new Worker(new URL("./catalog-job.mjs",import.meta.url),{
      workerData:{folder,db,key:this.hub.log.key,known,question,offset},
      resourceLimits:{maxOldGenerationSizeMb:384}
    });
    const done=new Promise((resolve,reject)=>{
      worker.once("message",({answer,error})=>error ? reject(Error(error)) : resolve(answer));
      worker.once("error",()=>reject(Error("Không lập được danh mục.")));
      worker.once("exit",()=>reject(Error("Đã dừng đọc thư mục.")));
    });
    job.halt=()=>void worker.terminate();
    this.scans.set(id,{worker,done});
    try {
      const result=await done;
      guard(!this.closed && !this.hub.suspended && actor===this.actor && folder===this.place(id).folder,"Dự án đã đổi.");
      return result;
    } finally { this.scans.delete(id); delete job.halt; }
  }
  inventory(project,offset=0) {
    guard(Number.isSafeInteger(offset) && offset>=0 && offset<=100000);
    const id=key(project);
    this.names.set(id,project);
    const sync=this.hub.connector.mirror.paths(project,true);
    return this.catalog(id,sync,undefined,{},offset);
  }
  localContext(id,question,job) {
    if (!this.place(id).folder) return;
    return this.catalog(id,null,question || "",job);
  }
  read(id) {
    const { folder } = this.place(id);
    return folder ? scan(folder) : { files: [], withheld: [] };
  }
  // All of it or nothing. Only a file that was read can go away: one that came
  // since then is not known to whoever saves. The Mirror keeps a copy of what is replaced.
  write(id, next) {
    const { project, folder } = this.place(id), { mirror } = this.hub.connector;
    guard(folder, noFolder);
    const old = new Map((this.seen.get(id) ?? scan(folder).files).map((f) => [f.path, f.text])), after = new Map(next.map((f) => [f.path, f.text]));
    const list = [...new Set([...after.keys(), ...old.keys()])]
      .filter((path) => old.get(path) !== after.get(path))
      .map((path) => ({ path, text: after.get(path) ?? null, now: mirror.read(folder, path) }));
    for (const { path, now } of list) {
      guard(!now.error, "Chưa ghi được " + path + ". " + now.error + ".");
      guard((now.text ?? null) === (old.get(path) ?? null), old.has(path)
        ? "Tệp " + path + " vừa đổi. Thử lại."
        : "Thư mục đã có tệp " + path + " mà AI không được xem. Chưa tệp nào thay đổi.");
    }
    const failed = mirror.swap(project, folder, list, "Trước khi Hub ghi thay đổi của AI");
    if (failed.size) {
      const done = list.filter((f) => !failed.has(f));
      mirror.swap(project, folder, done.map((f) => ({ path: f.path, text: f.now.text ?? null, now: mirror.read(folder, f.path) })), "Trước khi Hub trả lại bản cũ");
      const [[f, why]] = failed;
      throw Error("Chưa ghi được " + f.path + ". " + (why || "Tệp vừa đổi") + ". Hub đã giữ nguyên các tệp như trước.");
    }
    mirror.approved(project, list);
    // The other machines get it as soon as the Mirror takes a new file for finished.
    if (mirror.enabled(project)) setTimeout(() => void (this.closed || mirror.tick().catch(() => {})), 2500).unref();
  }
  // The page of ChatGPT opens in the browser of this PC and answers to Codex,
  // which keeps the sign-in in the home of this account.
  byBrowser(s, p) {
    const work = mkdtempSync(join(s.temp, "auth-")), child = this.launch({ ...this.options(s, p, work), operation:"login", params: ["app-server"], timeout: 600000 });
    const session = { child, actor: s.actor, at: Date.now(), url: "", code: "" };
    this.logins.get(p.id)?.child.kill("SIGKILL");
    this.logins.set(p.id, session);
    const send = (x) => child.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...x }) + "\n");
    let done, issue = "Đăng nhập chưa xong hoặc đã hết giờ.";
    const over = execute(child, {
      interactive: true,
      onLine: (e) => {
        if (e.id === 1) {
          send({ method: "initialized" });
          send({ id: 2, method: "account/login/start", params: { type: "chatgpt" } });
        }
        if (e.id === 2) {
          const url = URL.parse(e.result?.authUrl);
          if (url?.origin === "https://auth.openai.com") return void (session.url = url.href);
          issue = "Codex chưa mở được trang đăng nhập. Cập nhật Codex trong Công cụ AI trên máy, hoặc dùng mã đăng nhập.";
          child.kill("SIGKILL");
        }
        if (e.method === "account/login/completed") {
          done = e.params?.success === true;
          child.kill("SIGKILL");
        }
      },
    });
    send({ id: 1, method: "initialize", params: { clientInfo: { name: "memory_hub", version: "2.0.0" } } });
    void over.catch(() => (issue = "Không mở được chương trình đăng nhập.")).then(() => {
      discard(work);
      if (this.logins.get(p.id) === session) {
        this.logins.delete(p.id);
        if (!this.closed) this.update(s, p.id, done ? { state: "ready", issue: "", version: randomUUID(), limits: [], blocked: 0, checked: 0 } : { state: "failed", issue });
      }
    }).catch((e) => console.warn("sign-in", e.code));
  }
  // Tries a token in an empty home, which is gone afterwards.
  async accepts(token) {
    const home = mkdtempSync(join(this.temp, "check-"));
    try {
      return (await execute(this.launch({ id: "codex", home, work: home, operation:"login", params: ["login", "--with-access-token"], timeout: 23000 }), { input: token + "\n" })).code === 0;
    } finally {
      discard(home);
    }
  }
  async addToken({ id, name, token, consent }) {
    guard(!this.closed, "Hub đang đóng.");
    guard(consent === true, "Đánh dấu ô đồng ý để tiếp tục.");
    const s = this.scope(this.actor), sid = randomUUID();
    try {
      const { ticket } = await this.tokenLogin.handle(this, s, { sid, action: "verify", id, name, token });
      return await this.tokenLogin.handle(this, s, { sid, action: "commit", ticket });
    } catch (e) {
      throw Error(safeError(e));
    }
  }
  options(s, p, work) {
    return { ...super.options(s, p, work), machine:this.hub.log.device, apart: p.apart };
  }
  // For the page of this PC alone. It asks every few seconds, the files change seldom.
  who(s, p) {
    if (!["ready", "login"].includes(p.state)) return {};
    const mark = [p.state, p.version, p.checked].join(), known = this.signedAs.get(p.id);
    if (known?.mark === mark && Date.now() - known.at < 15000) return { who: known.who };
    const who = identity(p, this.homeOf(s, p));
    this.signedAs.set(p.id, { mark, who, at: Date.now() });
    return { who };
  }
  // Google's sign-in lies in a store of Windows, one for the whole PC. The first
  // account uses the one that is there, and asks for a new one only without it.
  // Every further one is kept `apart`, in a file of its own home.
  // The unmodified program owns the browser hand-off and its credentials.
  // Login output, including any URL, is never used as an account record.
  claudeAuth(s, p, logout = false) {
    guard(!this.closed && !this.logins.has(p.id) && this.logins.size < 12, "Đang chờ thao tác đăng nhập.");
    const work = mkdtempSync(join(s.temp,"auth-"));
    const run = (params,timeout = 20000) => this.launch({...this.options(s,p,work), operation:"login", params, timeout});
    const session = { actor:s.actor, logout };
    try {
      session.child = logout ? run(["auth","logout"]) : run(["auth","login","--claudeai"],600000);
    } catch (e) {
      discard(work);
      throw e;
    }
    this.logins.set(p.id, session);
    const current = () => !this.closed && this.logins.get(p.id) === session;
    const change = (state,issue = "") => {
      if (current()) this.update(s,p.id,{state,issue,version:randomUUID(),limits:[],blocked:0,checked:Date.now()});
    };
    session.done = (async () => {
      try {
        const {code} = await execute(session.child);
        if (!current()) return false;
        if (code !== 0) throw Error();
        if (logout) {
          change("login");
          return true;
        }
        session.child = run(["auth","status","--json"]);
        const status = await execute(session.child);
        const result = JSON.parse(status.out);
        guard(status.code === 0 && result.loggedIn === true && result.authMethod === "claude.ai");
        change("ready");
        return true;
      } catch {
        change(logout ? "login" : "failed", logout ? "Chưa xác nhận được đăng xuất." : "Claude Code chưa xác nhận đăng nhập.");
        return false;
      } finally {
        if (this.logins.get(p.id) === session) this.logins.delete(p.id);
        discard(work);
      }
    })();
    return session.done;
  }
  async claudeLogout(s,p) {
    const done = this.claudeAuth(s,p,true);
    this.update(s,p.id,{state:"pending",version:randomUUID()});
    guard(await done,"Claude Code chưa xác nhận đăng xuất.");
    return {ok:true};
  }
  login(s, p) {
    if (p.agent === "claudecode" && p.method === "subscription") return this.claudeAuth(s,p);
    if (p.method === "browser") return this.byBrowser(s, p);
    if (p.agent !== "antigravity" || p.method === "api") return super.login(s, p);
    if (s.load("profiles", []).some((x) => x.agent === p.agent && x.method !== "api" && x.id !== p.id && !x.apart)) p.apart = true;
    locate(p.agent);
    const wait = { child: { kill() {} }, actor: s.actor, at: Date.now(), url: "", code: "" };
    this.logins.set(p.id, wait);
    void (p.apart ? this.shared() : this.signedIn(s, p)).then((yes) => {
      if (this.logins.get(p.id) !== wait || this.closed) return;
      this.logins.delete(p.id);
      // A new sign-in would take the place of the one in Windows.
      if (yes && p.apart) return this.update(s, p.id, { state: "failed", issue: oneGoogle });
      if (yes) return this.update(s, p.id, { state: "ready", issue: "", limits: [], blocked: 0, checked: 0 });
      try {
        super.login(s, p);
      } catch (e) {
        this.update(s, p.id, { state: "failed", issue: safeError(e) });
      }
    });
  }
  // An Antigravity that does not know how to keep a sign-in apart is signed in
  // even in an empty home.
  async shared() {
    const home = mkdtempSync(join(this.temp, "check-"));
    try {
      return await this.signedIn(undefined, undefined, { id: "antigravity", home, work: home, apart: true });
    } finally {
      discard(home);
    }
  }
  async unkept(p) {
    return p.apart && (await this.shared()) ? oneGoogle : "";
  }
  async signedIn(s, p, opts = this.options(s, p, this.dir)) {
    try {
      const { code, out } = await execute(this.launch({ ...opts, operation:"limits", params: ["usage", "--json"], timeout: 20000 }));
      return code === 0 && !!JSON.parse(out);
    } catch {
      return false;
    }
  }
  // What this PC did itself: a run, a save or a draft of this project.
  knows(project, id) {
    if (!this.actor) return false;
    const s = this.scope(this.actor), k = key(project);
    return this.jobs.get(this.actor + id)?.project === k || !!this.past(s, k, id) ||
      s.load("saves" + k.slice(4), []).some((x) => x.id === id) || drafts(s, k).some((x) => x.id === id);
  }
  // Where the window with full rights is open, seen from this project. The same
  // folder, or one inside the other, under a second name counts as the same.
  directAt(project){
    if(!this.direct)return false;
    if(typeof project!=="string")return "here";
    project=project.trim();
    const real=x=>(x||"").replaceAll("/","\\").replace(/\\+$/,"").toLowerCase()+"\\";
    const mine=real(this.hub.connector.binding(project)),open=real(this.direct.folder);
    return project===this.direct.project || (mine!=="\\" && (mine.startsWith(open) || open.startsWith(mine))) ? "here" : "other";
  }
  level(project){
    if(!this.actor || typeof project!=="string")return "read";
    project=project.trim();
    try{
      const saved=this.scope(this.actor).load("access-"+key(project));
      return localAccess(saved,this.direct?.project===project);
    }catch{return "read";}
  }
  // The owner chose that the Hub presses for them in this project.
  auto(project){
    if(!this.actor || !this.live || typeof project!=="string" || this.level(project)!=="draft")return false;
    try{return this.scope(this.actor).load("access-"+key(project.trim()))==="auto";}catch{return false;}
  }
  // Not `working`: the engine asks that about one account.
  occupied(project){
    return [...this.jobs.values()].some(j=>j.project===key(project) && j.status==="running");
  }
  // An AI is at work with this account.
  holds(id){
    const p=this.actor && this.live && this.scope(this.actor).load("profiles",[]).find(p=>p.id===id);
    return !!p && this.working(this.actor,p);
  }
  accessStatus(project){
    const s=this.scope(this.actor),folder=this.hub.connector.binding(project);
    try{
      const marker=s.load("direct-marker-"+key(project.trim()),null);
      return {level:this.level(project),...(this.auto(project) && {auto:true}),...(this.database.queue.size && this.database.status(s,key(project)).pending?{sql:this.hub.log.device}:{}),undo:marker===digest(folder),recover:marker==="pending-"+digest(folder)};
    }catch{return {level:"read",undo:false};}
  }
  async directCopy(project,phase,job={},approvedBytes=0){
    const actor=this.actor,id=key(project),folder=this.hub.connector.binding(project),dir=this.dir;
    const cache=join(dir,"copy-"+digest(JSON.stringify([actor,id,folder])));
    const worker=new Worker(new URL("./direct-copy.mjs",import.meta.url),{workerData:{folder,cache,id,actor,dir,key:this.key,phase,approvedBytes}});
    job.halt=()=>void worker.terminate();
    try{
      return await new Promise((resolve,reject)=>{
        worker.once("message",m=>m.error?reject(Error(m.error)):resolve(m));
        worker.once("error",()=>reject(Error("Không lập được mốc tệp.")));
        worker.once("exit",()=>reject(Error("Đã dừng lập mốc.")));
      });
    }finally{delete job.halt;}
  }
  async selectAccess(request,verify,launch){
    const {project,folder,level,profile}=request,actor=this.actor,id=key(project);
    const idle=()=>guard(actor===this.actor && directAllowed(request,this) && !this.busy && !this.hub.runs.size,
      "AI đang làm việc. Đợi xong hoặc bấm Dừng rồi mở cửa sổ toàn quyền.");
    // Stored at once, also while AIs work. They work in a copy, so with "read" the
    // folder stays as it is from now on and what they made waits as a draft.
    if(level!=="full"){
      guard(actor===this.actor && directAllowed(request,this) && this.directAt(project)!=="here","Mở lại dự án rồi chọn mức quyền.");
      const s=this.scope(actor);
      // Nobody is there to press again after half an hour. The page shows the time and it can be changed.
      if(level==="auto" && !this.auto(project)){
        const kept=s.load("workload",{});
        s.save("workload",{...kept,[id]:{...kept[id],mode:"long"}});
      }
      if(level==="read" || this.level(project)==="read")this.warm.end(e=>e.project===id);
      s.save("access-"+id,level);
      this.hub.ping();
      return {level};
    }
    idle();
    const s=this.scope(actor);
    guard(typeof verify==="function" && await verify()===true,"Cần nhập lại mật khẩu trên máy này.");
    idle();
    const p=this.accounts(s,id).find(p=>p.id===profile && p.enabled && p.state==="ready" && !(p.blocked>Date.now()));
    guard(p && ["codex","claudecode","antigravity"].includes(p.agent) && !["api","token"].includes(p.method),
      "Chọn một tài khoản đăng nhập sẵn trên máy.");
    this.names.set(id,project);
    const job=this.direct={project,folder};
    this.hub.ping();
    try{
      const check=()=>guard(actor===this.actor && directAllowed(request,this),"Dự án hoặc phiên đăng nhập đã đổi.");
      guard(!this.accessStatus(project).recover,"Cần kiểm tra mốc dở trước khi mở phiên mới.");
      await this.directCopy(project,"before",job,Number.isSafeInteger(request.approvedBytes)?request.approvedBytes:0);
      let count,paths=[];
      const since=Date.now(),opts=this.options(s,p,folder);
      try{
        check();
        if(launch)await launch(p,folder);
        else await openInteractive(opts,job);
      }finally{
        guard(this.hub.connector.binding(project)===folder && actor===this.actor,"Đã đổi thư mục hoặc tài khoản.");
        ({count,paths}=await this.directCopy(project,"after",job));
        // The work is done and safe. That it is not written down does not undo it.
        try{windowTalk(this.hub.log,{project,source:p.agent,alias:p.name,home:opts.home,since,paths,trace:{folder,...(commitOf(folder) && {commit:commitOf(folder)})}});}
        catch{this.hub.issue="Chưa ghi được việc trong cửa sổ toàn quyền vào bộ nhớ.";}
      }
      return {count};
    }finally{delete this.direct;this.hub.ping();}
  }
  undoDirect(request){
    const {project,folder}=request,id=key(project);
    guard(directAllowed({...request,level:"draft"},this) && !this.busy && !this.hub.runs.size,"Không thể hoàn tác lúc này.");
    this.names.set(id,project);
    const count=restoreDirect(this,this.scope(this.actor),id,folder,request.rest);
    this.hub.ping();
    return {count};
  }
  tickets=new Map();
  boxGrants=new WeakMap();
  allowBox(project,job,card,download,shareQA=false){
    guard(this.actor && card?.families?.length && !this.closed,"Không có thẻ lệnh trên máy.");
    this.tickets.set(job,{actor:this.actor,id:key(project),folder:this.hub.connector.binding(project),card:digest(JSON.stringify(card)),download,shareQA,until:Date.now()+300000});
  }
  pendingSaves=new Map();
  saveDraft(project,id,confirmed,anyway) {
    guard(this.directAt(project)!=="here" && this.level(project)!=="read","Chỉ đọc hoặc dự án đang bận.");
    guard(!this.closed && this.actor && !this.occupied(project),"Dự án đang bận.");
    this.names.set(key(project),project);
    const s=this.scope(this.actor), k=key(project);
    const d=drafts(s,k).find(x=>x.id===id);
    if(d?.plan.disk || s.load("saves"+k.slice(4),[]).some(v=>v.id===id && v.disk)){
      const pending=this.pendingSaves.get(k);
      if(pending){
        guard(pending.actor===this.actor && pending.id===id,"Đang lưu một bản nháp khác.");
        return pending.promise;
      }
      const seat={steps:[]};
      const promise=diskSave(this,s,k,id,d,confirmed,seat,anyway).finally(()=>this.pendingSaves.delete(k));
      this.pendingSaves.set(k,{actor:this.actor,id,promise,seat});
      return promise;
    }
    return saveReviewed(s,k,id,anyway);
  }
  async ask(op, args) {
    guard(!this.closed, "Hub đang đóng.");
    if(typeof args.project==="string")args={...args,project:args.project.trim()};
    if(op==="start" || op==="undo"){
      const level=this.level(args.project || "Cá nhân"), why=accessProblem(level,{...args,op},this.directAt(args.project || "Cá nhân"));
      guard(!why,why);
      if(level==="read" && args.crew)args={...args,crew:{...args.crew,plans:0}};
    }
    this.names.set(key(args.project || "Cá nhân"), args.project || "Cá nhân");
    try {
      return JSON.parse(JSON.stringify(await this.handle(this.actor, { ...args, op })));
    } catch (e) {
      throw Object.assign(Error(safeError(e)), told(e));
    }
  }
  // A result that comes while the Hub closes is not one. The next start says so.
  record(...args) {
    if (!this.closed) super.record(...args);
  }
  halt(j){
    j.extensionStop?.abort();
    j.copyStop?.abort();
    super.halt(j);
  }
  close() {
    if (this.closed) return;
    for (const j of this.jobs.values()) if (j.status === "running") this.halt(j);
    this.direct?.halt?.();
    this.database?.stop();
    for(const p of this.processes || [])p.kill();
    for(const item of [...(this.queue?.waiting || [])])this.queue.stop(item.id);
    this.closed = true;
    this.tickets?.clear();
    for(const {seat} of this.pendingSaves.values())seat.child?.kill?.("SIGKILL");
    for(const {worker} of [...this.scans.values(),...this.copies.values()]) void worker.terminate();
    clearInterval(this.timer);
    this.storage?.close();
    for (const { child } of this.logins.values()) child.kill("SIGKILL");
    this.warm.end(() => true);
  }
}
