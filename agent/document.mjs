import { Worker } from "node:worker_threads";
import { extname } from "node:path";
import { clean } from "./secrets.mjs";
import { textIssue,guard } from "../server/files.mjs";

export const formats=/\.(?:csv|docx|xlsx|pptx|pdf|png|jpe?g|webp|gif)$/i;
export const visionLocked="Chưa xác minh AI nào nhận ảnh an toàn trên máy này. Hãy mô tả ảnh bằng chữ.";
export async function convert(name,bytes,signal) {
  guard(formats.test(name) && clean(name)===name && !textIssue(name),"Tên hoặc loại tệp không dùng được.");
  guard(bytes?.length && bytes.length<=20000000,"Cần tệp từ 1 byte tới 20 MB.");
  guard(!signal?.aborted,"Đã dừng.");
  const worker=new Worker(new URL("./document-worker.mjs",import.meta.url),{
    workerData:{ext:extname(name).toLowerCase(),bytes},
    resourceLimits:{maxOldGenerationSizeMb:128,maxYoungGenerationSizeMb:16,stackSizeMb:4}
  });
  const task=Promise.withResolvers();
  const cancel=()=>task.reject(Error("Đã dừng."));
  const timer=setTimeout(()=>task.reject(Error("Tệp mất quá lâu để đọc.")),15000);
  signal?.addEventListener("abort",cancel,{once:true});
  try {
    worker.once("message",v=>v.error ? task.reject(Error(v.error)) : task.resolve(v));
    worker.once("error",()=>task.reject(Error("Không đọc được tệp trong giới hạn bộ nhớ.")));
    worker.once("exit",()=>task.reject(Error("Việc đọc tệp bị ngắt.")));
    return await task.promise;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort",cancel);
    await worker.terminate();
  }
}
// The transport must be supplied by a verified adapter. The desktop currently
// has no production vision transport. Never fall back to sending image bytes as text.
export async function visual(name,bytes,adapter,signal) {
  bytes=Buffer.from(bytes);
  const image=await convert(name,bytes,signal);
  guard(image.image && typeof adapter==="function",visionLocked);
  guard(image.format==="png","Chưa có bộ lọc thông tin riêng cho loại ảnh này.");
  const pieces=[bytes.subarray(0,8)];
  for(let p=8;p<bytes.length;) {
    const end=p+bytes.readUInt32BE(p)+12;
    if(["IHDR","IDAT","PLTE","tRNS","IEND"].includes(bytes.toString("latin1",p+4,p+8))) pieces.push(bytes.subarray(p,end));
    p=end;
  }
  return adapter({image,bytes:Buffer.concat(pieces)});
}
