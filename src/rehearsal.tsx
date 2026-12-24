import { Button, Fold } from "./ui";
type Entry={id:string;actor:string;name:string;command:string;reason:string;status:string;code?:number|null;tail?:string;output?:string};
export function SimulationLog({entry,respond}:{entry:Entry;respond:(id:string,action:"allow"|"stop"|"decline")=>void}){
  return <section aria-label="Chi tiết mô phỏng" style={{overflowWrap:"anywhere"}}>
    <strong>{entry.name} · {entry.actor}</strong>
    <p>Chỉ mô phỏng. Máy chưa đủ điều kiện chạy lệnh thật.</p>
    <p>Lệnh Hub ghi nhận</p>
    <pre style={{whiteSpace:"pre-wrap"}}>{entry.command}</pre>
    <p>Lý do AI đề nghị · {entry.reason}</p>
    <p role="status">{entry.status}{entry.code!=null?" · Mã thoát "+entry.code:""}</p>
    {entry.tail && <pre style={{whiteSpace:"pre-wrap"}}>{entry.tail}</pre>}
    {entry.output && entry.output!==entry.tail && <Fold title="Xem đủ kết quả"><pre style={{whiteSpace:"pre-wrap"}}>{entry.output}</pre></Fold>}
    {entry.status==="Chờ duyệt" && <Button onClick={()=>respond(entry.id,"allow")}>Duyệt mô phỏng</Button>}
    {entry.status==="Chờ duyệt" && <Button onClick={()=>respond(entry.id,"decline")}>Từ chối</Button>}
    {entry.code===undefined && <Button onClick={()=>respond(entry.id,"stop")}>Dừng</Button>}
  </section>;
}
