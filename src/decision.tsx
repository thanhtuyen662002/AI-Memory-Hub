import { useState } from "react";

type Plan={goal:string;scope:string[];writers:string[];reviewer:string;permission:string};
type Result=Plan & {
  ready:boolean; id:string; tests:string; review:string; summary:string; uncertain:string;
  files:{path:string;before:string|null;after:string|null;binary?:boolean}[];
  confirm:string[];devices:string[];sync:boolean;over:boolean;deleted:string[];counts:number[];
  moves:{from:string;to:string}[];
};
type Send=(action:"start"|"save"|"continue"|"discard"|"omit",path?:string,approval?:{id:string;confirmed:string[]})=>Promise<void>;

export function DecisionCard({data,send}:{data:Plan|Result;send:Send}){
  const [busy,wait]=useState(false),[failed,error]=useState(false);
  const start=async(action:"start"|"discard")=>{
    if(busy)return;
    wait(true);error(false);
    try{await send(action);}catch{error(true);}finally{wait(false);}
  };
  const result="id" in data?data:null;
  return <section aria-label="Duyệt thay đổi" style={{maxWidth:680,margin:"auto",overflowWrap:"anywhere",font:"1rem/1.55 system-ui"}}>
    <h2>{result?result.summary:data.goal}</h2>
    <p>{data.writers.join(", ")} viết · {data.reviewer} soát</p>
    {result?<Outcome key={result.id} r={result} send={send}/>:<>
      <p>Vùng được sửa · {data.scope.join(", ")}</p><p>{data.permission}</p>
      {failed&&<p role="alert">Chưa bắt đầu được. Hãy kiểm tra quyền của dự án.</p>}<button disabled={busy} onClick={()=>start("start")}>Duyệt mục tiêu và bắt đầu</button> <button disabled={busy} onClick={()=>start("discard")}>Từ chối</button>
    </>}
  </section>;
}

function Outcome({r,send}:{r:Result;send:Send}){
  const [ok,set]=useState<string[]>([]),[busy,wait]=useState(false),[error,show]=useState("");
  const labels=[...r.confirm.map(p=>"Cho phép sửa riêng "+p)];
  if(r.deleted.length>10)labels.push("Xác nhận xóa "+r.deleted.length+" đường dẫn cũ");
  if(r.sync)labels.push("Đồng bộ danh sách này tới "+r.devices.join(", "));
  if(r.over)labels.push("Cho phép lưu hơn 500 tệp");
  const safe=r.ready && !r.files.some(f=>f.binary);
  const can=safe && labels.every(x=>ok.includes(x));
  const act=async(action:Parameters<Send>[0],path?:string)=>{
    wait(true);show("");
    try{
      if(action==="save")await send(action,path,{id:r.id,confirmed:[...ok]});
      else await send(action,path,{id:r.id,confirmed:[]});
    }
    catch{show("Chưa thực hiện được. Hãy mở lại bản nháp để kiểm tra.");}
    finally{wait(false);}
  };
  return <>
    <strong role="status">{can?"Đã kiểm tra và soát. Có thể lưu.":safe?"Cần xác nhận trước khi lưu.":"Chưa thể lưu. Cần kiểm tra lại."}</strong>
    <p>{["Thêm","Sửa","Xóa","Đổi tên hoặc chuyển"].map((s,i)=>s+" "+r.counts[i]).join(" · ")}</p>
    <p>Kiểm tra · {r.tests}<br/>Người soát · {r.review}<br/>Điều chưa chắc · {r.uncertain}</p>
    {r.deleted.length>0 && <details><summary>Đường dẫn sẽ xóa ({r.deleted.length})</summary>{r.deleted.map(p=><div key={p}>{p}</div>)}</details>}
    {r.moves.length>0&&<details><summary>Đổi tên hoặc chuyển ({r.moves.length})</summary>{r.moves.map(m=><div key={m.from}>{m.from} → {m.to}</div>)}</details>}
    {labels.map(x=><label key={x} style={{display:"block",paddingBlock:6}}>
      <input type="checkbox" disabled={busy} checked={ok.includes(x)} onChange={e=>set(e.target.checked?[...ok,x]:ok.filter(y=>y!==x))}/>{x}
    </label>)}
    {error && <p role="alert">{error}</p>}
    <div style={{display:"flex",flexWrap:"wrap",gap:8,paddingBlock:12}}>
      <button disabled={!can||busy} onClick={()=>act("save")}>Lưu</button>
      <button disabled={busy} onClick={()=>act("continue")}>Sửa tiếp</button>
      <button disabled={busy} onClick={()=>act("discard")}>Bỏ</button>
    </div>
    {r.files.map(f=><details key={f.path} style={{paddingBlock:6}}>
      <summary>{f.path}</summary>
      {f.binary?<p>Tệp nhị phân chưa được hỗ trợ.</p>:<>
        <b>Trước</b><pre style={{whiteSpace:"pre-wrap"}}>{f.before??"Chưa có tệp"}</pre>
        <b>Sau</b><pre style={{whiteSpace:"pre-wrap"}}>{f.after??"Xóa tệp"}</pre>
      </>}
      <button disabled={busy} onClick={()=>act("omit",f.path)}>Bỏ riêng tệp này và kiểm tra lại</button>
    </details>)}
  </>;
}
