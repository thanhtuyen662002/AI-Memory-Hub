import {useEffect,useState} from "react";
import {account} from "./this-pc";
import {Database,UserLock} from "lucide-react";
import {Button, Check, Dialog, Input, Notice, Secret, Select, Waiting, ask, toast} from "./ui";
import {Group,Line,Lines,Opens} from "./settings-parts";
import {said} from "./vps";

type Place={project:string;device:string;folder:string};
type Info={database:string;server:string;mask:string;label:string;auth:string;trust?:boolean;writable?:boolean;
  pending?:{id:string;query:string;statement:string;write:boolean;expected?:number;until:number}};
const send=(where:Place,action:string,values={})=>account("database",{...where,action,...values}) as Promise<Info>;
const choices=(names:string[])=>names.map(value=>({label:value,value}));
const warning="Khi bạn duyệt, Hub gửi kết quả cho hãng AI. Mỗi lần tối đa 200 dòng và 100 KB. Hạn dùng 2 phút không xóa bản đã gửi.";
export function SqlSettings(where:Place){
  const [state,set]=useState<Info>(),[error,fail]=useState(""),[busy,wait]=useState(false),[editing,edit]=useState(false);
  const [server,host]=useState(""),[database,base]=useState(""),[auth,mode]=useState("windows");
  const [user,name]=useState(""),[password,secret]=useState(""),[label,mark]=useState("Thật"),[mask,hide]=useState(""),[trust,accept]=useState(false);
  useEffect(()=>{let live=true;send(where,"status").then(v=>{if(live){fail("");set(v);}},e=>{if(live)fail(said(e));});return ()=>{live=false;};},[where.project,where.folder,where.device]);
  async function change(save:boolean){
    if(!await ask({title:save?"Dùng kết nối cho "+where.project+"?":"Gỡ kết nối SQL?",
      text:save?server+" · "+database+" · "+label+". "+warning:"Xóa thông tin đăng nhập đã lưu trên máy này.",action:save?"Lưu kết nối":"Gỡ"}))return;
    wait(true);fail("");
    try{
      const result=await send(where,save?"save":"remove",{confirmed:true,...(save && {connection:{server,database,auth,user,password,label,mask,trust}})});
      set(result);
      edit(false);
      toast(save?"Đã lưu kết nối. AI dùng từ việc tiếp theo.":"Đã gỡ kết nối.");
    }catch(e){fail(said(e));}finally{wait(false);secret("");}
  }
  const form=editing && <Dialog title={state?.database?"Thay kết nối SQL Server":"Thêm kết nối SQL Server"} close={()=>edit(false)} locked={busy} foot={<>
    <Button disabled={busy} onClick={()=>edit(false)}>Hủy</Button>
    <Button kind="primary" busy={busy} disabled={!database || !server || (auth==="sql" && (!user || !password))} onClick={()=>void change(true)}>Lưu kết nối SQL</Button>
  </>}>
    <div className="formStack">
      <Input label="Máy chủ SQL" value={server} onChange={host} maxLength={200} data-focus/>
      <Input label="Cơ sở dữ liệu" value={database} onChange={base} maxLength={128}/>
      <Select label="Loại dữ liệu" options={choices(["Thật","Thử"])} value={label} onChange={mark}/>
      <Select label="Xác thực" options={[{label:"Windows",value:"windows"},{label:"SQL",value:"sql"}]} value={auth} onChange={mode}/>
      {auth==="sql" && <>
        <Input label="Tên đăng nhập SQL" value={user} onChange={name} maxLength={128}/>
        <Secret label="Mật khẩu SQL" autoComplete="new-password" value={password} onChange={secret} maxLength={256}/>
      </>}
      <Input label="Cột cần che, cách nhau bằng dấu phẩy" hint="AI không thấy giá trị của các cột này." value={mask} onChange={hide} maxLength={500}/>
      <Check label="Tin chứng chỉ tự ký" hint="Chỉ chọn khi máy chủ ở trong mạng của bạn." checked={trust} onChange={accept}/>
      <Notice quiet>{warning}</Notice>
      {error && <Notice tone="bad">{error}</Notice>}
    </div>
  </Dialog>;
  return <Group title="SQL Server" hint="AI hỏi được cơ sở dữ liệu của dự án. Hub luôn hỏi bạn trước mỗi câu lệnh.">
    {!state && !error?<Waiting lines={2}/>:<Lines label="SQL Server">
      <Line icon={<Database/>} title={state?.database?state.database+" · "+state.server:"Chưa có kết nối"}
        hint={state?.database?[state.label,state.auth==="windows"?"đăng nhập Windows":"đăng nhập SQL",state.trust && "tin chứng chỉ tự ký",state.mask?"che "+state.mask:"chưa che cột nào"].filter(Boolean).join(" · "):"Mỗi dự án có một kết nối riêng, chỉ lưu trên máy này."}>
        <Button size="s" disabled={busy} onClick={()=>{fail("");edit(true);}}>{state?.database?"Thay kết nối":"Thêm kết nối"}</Button>
        {state?.database && <Button size="s" disabled={busy} onClick={()=>void change(false)}>Gỡ kết nối</Button>}
      </Line>
      <Line icon={<UserLock/>} title="Tài khoản chỉ đọc" hint="Nên dùng một tài khoản riêng chỉ có quyền đọc, để AI không sửa được dữ liệu.">
        <Opens label="Xem cách tạo" title="Tạo tài khoản chỉ đọc">
          <p>Tự chạy trong đúng cơ sở dữ liệu. Thay tên mẫu bằng một tài khoản Windows riêng chưa có quyền khác. Kiểm tra cả quyền thừa hưởng từ nhóm.</p>
          <pre className="fileText" tabIndex={0}>{String.raw`CREATE LOGIN [DOMAIN\HubReader] FROM WINDOWS;
CREATE USER [HubReader] FOR LOGIN [DOMAIN\HubReader];
ALTER ROLE db_datareader ADD MEMBER [HubReader];
ALTER ROLE db_denydatawriter ADD MEMBER [HubReader];
DENY EXECUTE TO [HubReader];`}</pre>
        </Opens>
      </Line>
    </Lines>}
    {state?.database && <Notice tone="warn" quiet>{state.writable?"Tài khoản này có quyền ghi.":"Chưa xác minh được quyền chỉ đọc."} Hãy dùng tài khoản riêng chỉ có quyền đọc.</Notice>}
    {error && !editing && <Notice tone="bad">{error}</Notice>}
    {form}
  </Group>;
}
export function SqlApproval(where:Place){
  const [state,set]=useState<Info>(),[error,fail]=useState(""),[busy,wait]=useState(false);
  useEffect(()=>{let live=true;
    const refresh=()=>send(where,"status").then(v=>{if(live){fail("");set(v);}},e=>{if(live)fail(said(e));});
    void refresh();const timer=setInterval(refresh,2500);
    return ()=>{live=false;clearInterval(timer);};
  },[where.project,where.folder,where.device]);
  const item=state?.pending;
  async function answer(allow:boolean){
    if(!item)return;
    wait(true);
    try{set(await send(where,"answer",{ticket:item.id,allow}));fail("");}catch(e){fail(said(e));}finally{wait(false);}
  }
  if(!item || item.until<=Date.now())return error?<Notice tone="bad">{error}</Notice>:null;
  return <section className="fileText" aria-label="Duyệt SQL" style={{maxHeight:"40vh",overflow:"auto",whiteSpace:"normal"}}>
    <h3>{item.write?"Thay đổi dữ liệu hoặc cấu trúc":item.query.startsWith("SCHEMA")?"Xem cấu trúc SQL Server":"Truy vấn đọc"}</h3>
    <strong style={{overflowWrap:"anywhere"}}>{state.label==="Thật"?"CƠ SỞ DỮ LIỆU THẬT":state.label} · {state.server} · {state.database}</strong>
    <p>{warning} {state.writable?"Tài khoản ghi được.":"Chưa xác minh quyền chỉ đọc."}</p>
    <pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{item.statement}</pre>
    {item.write && <Notice tone="warn">{item.expected===-1?"Thay đổi cấu trúc.":"Dự kiến "+item.expected+" dòng."} Sau khi ghi, Hoàn tác tệp không khôi phục dữ liệu SQL.</Notice>}
    <p>Hết hạn lúc {new Date(item.until).toLocaleTimeString("vi")}</p>
    <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
    <Button disabled={busy} onClick={()=>void answer(false)}>Từ chối</Button>
    <Button kind={item.write?"danger":"primary"} disabled={busy} onClick={()=>void answer(true)}>Duyệt một lần</Button>
    </div>
    {error && <Notice tone="bad">{error}</Notice>}
  </section>;
}
