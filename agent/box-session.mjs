import {prepareGame,gameResult,copyAssets} from "./game-session.mjs";
import {mkdtempSync} from "node:fs";
import {join} from "node:path";
import {guard,discard,fill,digest} from "../server/files.mjs";
import {clean} from "./secrets.mjs";
import {renderActions} from "./disk-ops.mjs";
import {acquire,installCommand,commandCard} from "./box-packages.mjs";
import {available,ensureImage,runBox} from "./isolated-run.mjs";

export function commandSession(ticket,files,root){
  const card=commandCard(files);
  guard(ticket.card===digest(JSON.stringify(card)),"Danh sách gói đã đổi. Hãy lập lại kế hoạch.");
  const controller=new AbortController(),{signal}=controller;
  const caches=new Map(),active=new Set();
  let total=0;
  async function run({family,command},current,actions,media,disk,allowed){
    guard(!signal.aborted && ++total<=40,"Đã dừng hoặc quá 40 lệnh.");
    const platform=card.families.find(f=>f.name===family);
    guard(platform && command.length<=12000,"Cần duyệt môi trường chạy.");
    let args;
    try{args=JSON.parse(command);}catch{}
    guard(Array.isArray(args) && args.length>0 && args.length<=100 && args.every(a=>typeof a==="string" && !a.includes("\0")),"Lệnh phải là danh sách đối số JSON.");
    guard(await available(),"Chưa có vùng chạy Docker Desktop. Không chạy lệnh.");
    const game=family==="node" && args[0]==="hub-game";
    const image=game?"browser":family;
    await ensureImage(image,ticket.download,signal);
    if(!caches.has(family)){
      const cache=ticket.download && !platform.problem && platform.packages.length ?
        await acquire(join(mkdtempSync(join(root,"downloads-")),family),files,family,signal):null;
      caches.set(family,cache);
    }
    const dir=mkdtempSync(join(root,"command-"));
    try{
      await fill(dir,current,true);
      copyAssets(dir,disk,allowed,actions);
      renderActions(dir,actions);
      const cache=caches.get(family);
      if(game){
        const commandArgs=installCommand(dir,files,family,cache,prepareGame(dir,args,current),true);
        const result=await runBox(dir,image,commandArgs,{signal,timeout:240000,raw:true,stdoutOnly:true,limit:34000000});
        return gameResult(result,media,signal,ticket.shareQA && {disk,allowed,config:JSON.parse(args[1]||"{}")});
      }
      const product=args[0]==="hub-export" && media;
      if(product)guard(args.length>=3 && /^[\p{L}\d_-][\p{L}\d _-]{0,75}\.(?:docx|xlsx|pptx|pdf|zip)$/iu.test(args[1]),"Kiểm tra tên sản phẩm.");
      const commandArgs=installCommand(dir,files,family,cache,product?
        ["/bin/sh","-ec",'file=$1; shift; "$@" >/dev/null; test -f "$file"; test ! -L "$file"; base64 -w0 -- "$file"',"export",...args.slice(1)]:args,!!product);
      const result=await runBox(dir,family,commandArgs,product?{signal,raw:true,stdoutOnly:true,limit:9000000}:{signal});
      if(product){
        guard(result.ok,"Không tạo được sản phẩm trong vùng chạy. "+(result.problem||""));
        result.text="Đã tạo "+await media.product(args[1],result.text,signal);
      }
      return {...result,label:clean(args.join(" ")).slice(0,400)};
    }finally{discard(dir);}
  }
  return {
    async run(...args){
      const task=run(...args);active.add(task);
      try{return await task;}finally{active.delete(task);}
    },
    stop(){controller.abort();},
    async close(){controller.abort();await Promise.allSettled([...active]);},
  };
}
