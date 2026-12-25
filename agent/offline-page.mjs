// Owner-approved single HTML document. No HTTP listener and no debugging port.
// Every request is intercepted. HTML cannot run code or submit a form.
import {realpathSync,existsSync,mkdtempSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {spawn} from "node:child_process";
import {randomUUID} from "node:crypto";
import {guard} from "../server/files.mjs";
import {clean} from "./secrets.mjs";

function inspect(actions){
  const allowed=el=>el instanceof HTMLInputElement && !el.form && !el.closest("a,form,button,label") && !el.disabled && !el.readOnly &&
    !el.autocomplete && !/pass|pwd|token|secret|card|otp|captcha|code|bank|mật khẩu|xác minh/i.test([el.name,el.id,el.placeholder,el.ariaLabel].join(" "));
  for(const a of actions){
    const el=document.getElementById(a.click || a.fill);
    if(a.click && ((allowed(el) && /^(checkbox|radio)$/.test(el.type)) || el instanceof HTMLElement && el.localName==="summary" && el.parentElement?.localName==="details" && !el.closest("a,form,button,label"))){
      el.click();
    }else if(a.fill && allowed(el) && /^(text|search)$/.test(el.type)){
      el.value=a.text;
    }else return null;
  }
  return {width:innerWidth,page:document.documentElement.scrollWidth,
    controls:[...document.querySelectorAll("input[id],summary[id]")].slice(0,40).map(el=>({
      id:el.id,type:el.type || el.localName,checked:el.checked,
      value:allowed(el) && /^(text|search)$/.test(el.type)?el.value:undefined
    })),text:document.body?.innerText.slice(0,2000)};
}

export function pageEnv(root,from=process.env){
  return {SystemRoot:from.SystemRoot,windir:from.SystemRoot,HOME:root,APPDATA:root,LOCALAPPDATA:root,TEMP:root,TMP:root};
}
export function checkPage(source){
  guard(typeof source==="string" && Buffer.byteLength(source)<=32000 &&
    !/http-equiv|<\s*(base|iframe|object|embed|link|portal)\b/i.test(source),"Chỉ xem tệp HTML tĩnh độc lập.");
}
export async function previewPage(source,{width=390,actions=[]},signal,save,started){
  guard(!signal.aborted,"Đã dừng.");
  guard(Number.isInteger(width) && width>=320 && width<=1440 && Array.isArray(actions) && actions.length<=8 &&
    actions.every(a=>a && typeof a==="object" && /^[\w-]{1,80}$/.test(a.click || a.fill || "") &&
      (typeof a.click==="string" && Object.keys(a).length===1 ||
      typeof a.fill==="string" && typeof a.text==="string" && /^[\p{L} .-]{1,50}$/u.test(a.text) && Object.keys(a).length===2)),
    "Không hỗ trợ thao tác này.");
  checkPage(source);
  const edge=[process.env["ProgramFiles(x86)"],process.env.ProgramFiles].filter(Boolean)
    .map(p=>join(p,"Microsoft","Edge","Application","msedge.exe")).find(existsSync);
  guard(edge && process.platform==="win32","Chưa có Edge trên máy.");
  const root=realpathSync(mkdtempSync(join(tmpdir(),"hub-page-"))),url="https://hub-preview.invalid/"+randomUUID();
  // A fabricated USERPROFILE makes Edge refuse a non-default data directory.
  // Omit it entirely. The explicit profile and both AppData paths are disposable.
  const env=pageEnv(root);
  const child=spawn(edge,["--edge-skip-compat-layer-relaunch","--headless","--enable-automation","--no-service-autorun","--noerrdialogs","--disable-breakpad","--no-first-run","--no-default-browser-check","--disable-background-networking","--no-proxy-server","--disable-background-mode","--disable-domain-reliability",
    "--disable-extensions","--disable-sync","--disable-component-update","--disable-default-apps","--disable-gpu",
    "--disable-features=msEdgeFirstRunExperience,msEdgeSigninBofu,msEdgeShoppingAssistant",
    "--host-resolver-rules=MAP * ~NOTFOUND","--user-data-dir="+join(root,"profile"),"--remote-debugging-pipe","--no-startup-window"],
    {env,cwd:root,windowsHide:true,stdio:["pipe","pipe","pipe","pipe","pipe"]});
  child.stdout.resume();
  child.stderr.resume();
  const requests=new Map(),logs=[];
  let seq=0,sessionId,closed=false,input="",served=false;
  const controller=new AbortController();
  let killing;
  const terminate=()=>{
    if(!child.pid || child.exitCode!==null || child.signalCode!==null || killing)return;
    killing=spawn(join(process.env.SystemRoot,"System32","taskkill.exe"),["/PID",String(child.pid),"/T","/F"],{windowsHide:true,stdio:"ignore"});
    killing.on("error",()=>child.kill());
  };
  const stop=()=>{
    if(closed)return;
    closed=true;
    controller.abort();
    terminate();
    for(const {reject} of requests.values())reject(Error("Đã dừng trình duyệt thử."));
    requests.clear();
  };
  const ended=new Promise(resolve=>{
    const done=()=>{stop();resolve();};
    for(const event of ["error","exit","close"])child.once(event,done);
  });
  const timer=setTimeout(stop,15000).unref();
  signal.addEventListener("abort",stop,{once:true});
  started?.(child);
  const send=(method,params={},session=sessionId)=>new Promise((resolve,reject)=>{
    guard(!closed,"Đã dừng.");
    const id=++seq;
    requests.set(id,{resolve,reject});
    child.stdio[3].write(JSON.stringify({id,method,params,sessionId:session || undefined})+"\0");
  });
  for(const pipe of child.stdio.slice(3))pipe.on("error",stop);
  child.stdio[4].setEncoding("utf8").on("data",chunk=>{
    input+=chunk;
    if(input.length>9000000)return stop();
    let n;
    while((n=input.indexOf("\0"))>=0){
      const line=input.slice(0,n);
      input=input.slice(n+1);
      let event;
      try{event=JSON.parse(line);}catch{return stop();}
      const {id,method,params}=event,pending=requests.get(id);
      if(pending){
        requests.delete(id);
        if(event.error)pending.reject(Error("Edge từ chối thao tác thử."));
        else pending.resolve(event.result);
      }else if(method==="Fetch.requestPaused"){
        const {requestId,request}=params;
        const show=!served && request.url===url && request.method==="GET" && params.resourceType==="Document";
        if(show)served=true;
        const headers=[
          {name:"Content-Type",value:"text/html; charset=utf-8"},
          {name:"Content-Security-Policy",value:"sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'"},
          {name:"Cache-Control",value:"no-store"}];
        void (show?send("Fetch.fulfillRequest",{requestId,responseCode:200,responseHeaders:headers,body:Buffer.from(source).toString("base64")}):
          send("Fetch.failRequest",{requestId,errorReason:"BlockedByClient"})).catch(stop);
      }else if(method==="Page.javascriptDialogOpening")stop();
      else if(method==="Log.entryAdded" && logs.length<8)logs.push(params.entry.level+" · "+params.entry.source);
    }
  });
  try{
    await send("Browser.setDownloadBehavior",{behavior:"deny"});
    const {targetId}=await send("Target.createTarget",{url:"about:blank"});
    ({sessionId}=await send("Target.attachToTarget",{targetId,flatten:true}));
    await send("Fetch.enable",{patterns:[{urlPattern:"*"}]});
    await send("Page.enable");
    await send("Log.enable");
    await send("Emulation.setDeviceMetricsOverride",{width,height:800,deviceScaleFactor:1,mobile:false});
    const result=await send("Page.navigate",{url});
    guard(!result.errorText && served,"Không mở được trang thử.");
    let response;
    for(let i=0;i<50;i++){
      await new Promise(r=>setTimeout(r,40));
      response=await send("Runtime.evaluate",{expression:'location.href==='+JSON.stringify(url)+' && document.readyState==="complete" ? ('+
        inspect.toString()+')('+JSON.stringify(actions)+') : false',returnByValue:true});
      if(response.result.value!==false)break;
    }
    guard(response?.result.value && !response.exceptionDetails,"Không hỗ trợ thao tác này.");
    const {data}=await send("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});
    guard(!closed && !signal.aborted,"Đã dừng.");
    await save(data,controller.signal);
    guard(!closed,"Đã dừng.");
    return clean(JSON.stringify({...response.result.value,logs})).slice(0,8000);
  }finally{
    signal.removeEventListener("abort",stop);
    clearTimeout(timer);
    if(!closed)void send("Browser.close",{},null).catch(()=>{});
    const wait=ms=>Promise.race([ended,new Promise(r=>setTimeout(r,ms).unref())]);
    await wait(200);
    terminate();
    await wait(1500);
    for(const pipe of child.stdio)pipe?.destroy();
    try{rmSync(root,{recursive:true,force:true,maxRetries:5});}catch{
      setTimeout(()=>{try{rmSync(root,{recursive:true,force:true});}catch{}},2000).unref();
    }
  }
}
