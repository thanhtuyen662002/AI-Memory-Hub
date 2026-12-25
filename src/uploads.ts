import type {Attachment,Room,Upload} from "./room-state";

export const isPicture=(file:File)=>/^image\/(?:png|jpeg|webp|gif)$/i.test(file.type)||/\.(?:png|jpe?g|webp|gif)$/i.test(file.name);
const hash=async(bytes:Uint8Array<ArrayBuffer>)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
export const combine=(refs:Attachment[]):Upload|undefined=>refs.length ? {
  refs,name:refs.map(x=>x.name).join(", "),size:refs.reduce((s,x)=>s+x.size,0),text:""
} : undefined;
export async function drop(room:Room,f:Attachment) {
  if (f.preview && !f.localPhoto) return;
  await room.call("attachment",{action:"drop",ref:f.id,task:""});
}
export async function upload(room:Room,files:File[]) {
  const previous=room.draft.file?.refs || [];
  if(files.length+previous.length>10 || files.reduce((n,f)=>n+f.size,previous.reduce((s,x)=>s+x.size,0))>50000000)
    throw Error("Mỗi tin tối đa 10 tệp và 50 MB.");
  if(files.some(f=>!f.size || f.size>20000000)) throw Error("Mỗi tệp từ 1 byte tới 20 MB.");
  const pending:Attachment[]=[];
  try {
    for(const source of files) {
      const localPhoto=!!(isPicture(source) && room.data?.here && room.data?.projectAccess);
      let f=source;
      if(localPhoto){
        const bitmap=await createImageBitmap(source);
        try{
          if(bitmap.width*bitmap.height>24000000)throw Error("Ảnh quá lớn.");
          const canvas=document.createElement("canvas");
          const scale=Math.min(1,2048/Math.max(bitmap.width,bitmap.height));
          canvas.width=Math.max(1,Math.round(bitmap.width*scale));
          canvas.height=Math.max(1,Math.round(bitmap.height*scale));
          canvas.getContext("2d")!.drawImage(bitmap,0,0,canvas.width,canvas.height);
          const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/png"));
          if(!blob || blob.size>6000000)throw Error("Ảnh PNG sau chuyển đổi vượt 6 MB. Hãy cắt ảnh trước.");
          f=new File([blob],source.name.replace(/\.(png|jpe?g|webp|gif)$/i,"")+".png",{type:"image/png"});
        }finally{bitmap.close();}
      }
      if([...previous,...pending].reduce((n,x)=>n+x.size,f.size)>50000000)throw Error("Sau chuyển đổi mỗi tin tối đa 50 MB.");
      const ref=crypto.randomUUID(), bytes=new Uint8Array(await f.arrayBuffer());
      const item:Attachment={id:ref,name:f.name,size:f.size};
      pending.push(item);
      const send=(action:string,data:object)=>room.call("attachment",{ref,action,task:"",...data});
      if(localPhoto)item.localPhoto=true;
      if (!isPicture(f) || localPhoto) {
      await send("begin",{name:f.name,size:f.size,hash:await hash(bytes)});
      for(let i=0,n=0;i<bytes.length;i+=960000,n++){
        const part=bytes.slice(i,i+960000);
        let binary="";
        for(let p=0;p<part.length;p+=8192) binary+=String.fromCharCode(...part.subarray(p,p+8192));
        const payload={n,hash:await hash(part),data:btoa(binary)};
        try {
          await send("part",payload);
        } catch (error) {
          // fetch rejects network failures with TypeError. HTTP refusals carry
          // the Hub's explanation and may already have removed the upload.
          if (!(error instanceof TypeError) && !(error as {network?: boolean})?.network) throw error;
          await send("part",payload);
        }
      }
      }
      if(isPicture(f)) {
        const bitmap=await createImageBitmap(f);
        const canvas=document.createElement("canvas"), scale=Math.min(1,128/Math.max(bitmap.width,bitmap.height));
        canvas.width=Math.max(1,Math.floor(bitmap.width*scale));
        canvas.height=Math.max(1,Math.floor(bitmap.height*scale));
        canvas.getContext("2d")!.drawImage(bitmap,0,0,canvas.width,canvas.height);
        bitmap.close();
        item.preview=canvas.toDataURL("image/png");
      }
    }
    return combine([...previous,...pending]);
  } catch(e) {
    await Promise.allSettled(pending.map(f=>drop(room,f)));
    throw e;
  }
}
