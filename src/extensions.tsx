import {useEffect,useState} from "react";
import {FileCode,GitBranch,Globe2,Puzzle} from "lucide-react";
import {derive} from "../enterprise/crypto.mjs";
import {account} from "./this-pc";
import {Group,Line,Lines} from "./settings-parts";
import {Badge,Button,Dialog,Input,Notice,Secret,Waiting,toast} from "./ui";
import {said} from "./vps";

type Card={path:string;hash:string;text:string;command:string};
type Settings={git?:boolean;result?:string;items:{path:string;valid:boolean}[];web?:boolean};
export function ExtensionSettings({project,folder,device,locked}:{project:string;folder:string;device:string;locked:boolean}){
  const [config,set]=useState<Settings>(),[msg,show]=useState(""),[path,choose]=useState("");
  const [card,preview]=useState<Card>(),[busy,wait]=useState(false);
  const [password,type]=useState(""),[code,enter]=useState("");
  // What is being switched on. Only that needs the password.
  const [asking,open]=useState<"git"|"web"|"file"|"">("");
  useEffect(()=>{
    let here=true;
    void account("extensions",{project,folder,device,action:"status"}).then(x=>{if(here && Array.isArray(x.items))set(x);},e=>{if(here)show(said(e));});
    return ()=>{here=false;};
  },[project,folder,device]);
  async function change(action:string,file=path,on=false){
    wait(true);
    show("");
    try{
      const input={project,folder,device,action,path:file,on,card:card && {path:card.path,hash:card.hash}};
      if(action==="enable" || on){
        type("");enter("");
        const auth=await account("projectChallenge",{});
        if(auth.device!==device)throw Error("Máy đã đổi.");
        if(auth.otp && !/^\d{6}$/.test(code))throw Error("Cần mã xác minh.");
        const {proof}=await derive(password,auth.salt,auth.email);
        Object.assign(input,{proof,code});
      }
      const result=await account("extensions",input);
      if(action==="inspect")preview(result);
      else {preview(undefined);choose("");open("");set(result);toast("Đã lưu. AI dùng từ việc tiếp theo.");}
    }catch(e){show(said(e));}
    finally{wait(false);}
  }
  const start=(what:"git"|"web"|"file")=>{type("");enter("");show("");preview(undefined);choose("");open(what);};
  const stop=()=>{open("");show("");};
  const state=(on?:boolean)=><Badge tone={on?"good":undefined}>{on?"Đang bật":"Đang tắt"}</Badge>;
  const names={git:"Bật Git cho "+project,web:"Bật tìm web cho "+project,file:"Thêm kỹ năng hoặc công cụ"};
  return <Group title="Kỹ năng và công cụ" hint={"Cho AI thêm khả năng khi làm "+project+" trên máy này."}>
    {locked && <Notice quiet>Đang ở mức Chỉ đọc nên các mục dưới đây tạm ngừng. Chọn Bản nháp hoặc Tự làm để dùng.</Notice>}
    {!config?msg?<Notice tone="warn">{msg}</Notice>:<Waiting lines={3}/>:<Lines label="Kỹ năng và công cụ">
      <Line icon={<GitBranch/>} title="Git" badge={state(config.git)} hint="AI xem được nhánh, commit và tệp đã đổi. Mỗi lần Lưu, Hub tạo một nhánh hub/ riêng, không gộp và không đẩy lên mạng."
        below={config.result && <small className="faint" style={{overflowWrap:"anywhere"}}>{config.result}</small>}>
        {config.git?<Button size="s" aria-label="Tắt Git" disabled={busy} onClick={()=>void change("git","",false)}>Tắt</Button>:
          <Button size="s" aria-label="Bật Git" disabled={busy || locked} onClick={()=>start("git")}>Bật</Button>}
      </Line>
      <Line icon={<Globe2/>} title="Tìm trên web" badge={config.web===undefined?<Badge>Mặc định</Badge>:state(config.web)} hint={config.web===undefined?"Codex đang tìm được, Claude Code thì không. Antigravity có cách tìm riêng, không theo mục này.":"Áp dụng cho Codex và Claude Code. Antigravity có cách tìm riêng, không theo mục này."}>
        {config.web!==true && <Button size="s" aria-label="Bật tìm web" disabled={busy || locked} onClick={()=>start("web")}>Bật</Button>}
        {config.web!==false && <Button size="s" aria-label="Tắt tìm web" disabled={busy} onClick={()=>void change("web","",false)}>Tắt</Button>}
      </Line>
      {config.items.map(item=><Line key={item.path} icon={<FileCode/>} title={item.path} badge={item.valid?<Badge tone="good">Đang bật</Badge>:undefined}
        hint={item.valid?"Bạn đã duyệt tệp này.":"Tệp đã đổi hoặc không còn. Thêm lại để duyệt."} tone={item.valid?undefined:"warn"}>
        <Button size="s" aria-label={"Tắt "+item.path} disabled={busy} onClick={()=>void change("disable",item.path)}>Tắt</Button>
      </Line>)}
      <Line icon={<Puzzle/>} title="Kỹ năng và công cụ riêng" hint="Hướng dẫn SKILL.md, công cụ MCP hoặc trang .html có sẵn trong thư mục dự án.">
        <Button size="s" aria-label="Thêm kỹ năng hoặc công cụ" disabled={busy || locked} onClick={()=>start("file")}>Thêm</Button>
      </Line>
    </Lines>}
    {config && msg && !asking && <Notice tone="warn">{msg}</Notice>}
    {asking && <Dialog title={names[asking]} close={stop} locked={busy} foot={<>
      <Button disabled={busy} onClick={stop}>Hủy</Button>
      {asking==="file" && !card?<Button kind="primary" busy={busy} disabled={!path} onClick={()=>void change("inspect")}>Kiểm tra tệp</Button>:
        <Button kind="primary" busy={busy} disabled={locked || !password} onClick={()=>void change(asking==="file"?"enable":asking,"",true)}>{asking==="file"?"Duyệt và bật":"Bật"}</Button>}
    </>}>
      <div className="formStack">
        {asking==="git" && <>
          <p>AI được xem tên nhánh, mã commit gần đây và danh sách tệp đã đổi. Mỗi lần bạn Lưu, Hub ghi thay đổi vào một nhánh hub/ riêng. Hub không chuyển nhánh, không gộp và không đẩy.</p>
          <Notice quiet>Cần dự án Git thông thường và tệp gốc giống bản trong Git. Nếu không ghi được nhánh, tệp đã lưu vẫn giữ nguyên.</Notice>
        </>}
        {asking==="web" && <>
          <p>Codex và Claude Code được tìm web bằng công cụ của hãng khi làm việc trong dự án này.</p>
          <Notice tone="warn" quiet>Câu tìm kiếm có thể chứa dữ liệu của dự án.</Notice>
        </>}
        {asking==="file" && <>
          <Input label="Đường dẫn trong dự án" hint="Tối đa 32 KB. Ví dụ tips/SKILL.md, tools/demo.mjs hoặc index.html." value={path} onChange={v=>{choose(v);preview(undefined);show("");}} spellCheck={false} data-focus/>
          {!card && <ul className="plainList">
            <li><b>SKILL.md</b>: hướng dẫn cách làm cho AI. Hub chỉ đọc tệp này.</li>
            <li><b>.mjs</b>: công cụ MCP, chạy trong Docker Desktop, không có mạng, khóa hay thư mục thật.</li>
            <li><b>.html</b>: trang tĩnh để AI xem và chụp ảnh, không chạy mã của trang.</li>
          </ul>}
          {card && <>
            <p style={{overflowWrap:"anywhere"}}><b>{card.path}</b> · {card.command} · Không tên miền</p>
            <pre className="fileText short" tabIndex={0}>{card.text}</pre>
          </>}
        </>}
        {(asking!=="file" || card) && <>
          <Secret label="Mật khẩu Hub" autoComplete="current-password" value={password} onChange={type} maxLength={256}/>
          <Secret label="Mã xác minh nếu đã bật" autoComplete="one-time-code" value={code} onChange={enter} maxLength={6}/>
        </>}
        {msg && <Notice tone="bad">{msg}</Notice>}
      </div>
    </Dialog>}
  </Group>;
}
