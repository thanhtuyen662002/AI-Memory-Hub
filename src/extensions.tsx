import {useEffect,useState} from "react";
import {derive} from "../enterprise/crypto.mjs";
import {account} from "./this-pc";
import {Group} from "./settings-parts";
import {Button,Fold,Input,Secret} from "./ui";
import {said} from "./vps";

type Card={path:string;hash:string;text:string;command:string};
type Settings={git?:boolean;result?:string;items:{path:string;valid:boolean}[];web?:boolean};
export function ExtensionSettings({project,folder,device,locked}:{project:string;folder:string;device:string;locked:boolean}){
  const [config,set]=useState<Settings>(),[msg,show]=useState(""),[path,choose]=useState("");
  const [card,preview]=useState<Card>(),[busy,wait]=useState(false);
  const [password,type]=useState(""),[code,enter]=useState("");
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
      else {preview(undefined);set(result);show("Đã lưu cho lượt tiếp theo trên máy này.");}
    }catch(e){show(said(e));}
    finally{wait(false);}
  }
  return <Group title="Kỹ năng và công cụ" hint={"Chỉ áp dụng cho "+project+" trên máy này."}>
    {locked && <p>Công cụ đã duyệt và quyền tìm web của Hub tạm ngừng. Chọn Bản nháp để dùng hoặc bật thêm.</p>}
    {config && <Fold title="Quản lý quyền công cụ">
      <p>Git · {config.git?"Đang bật":"Đang tắt"}. Khi bật, AI được xem nhánh, mã commit gần đây và danh sách tệp đã đổi. Mỗi lần Lưu bản nháp văn bản sẽ tạo một nhánh hub/ riêng. Không chuyển nhánh, gộp hay đẩy. Hoàn tác tệp vẫn giữ nhánh.</p>
      <p>Chỉ hỗ trợ dự án Git thông thường có lịch sử chưa nén thành gói. Tệp gốc cần giống bản trong Git, kể cả dấu xuống dòng. Nếu không thể commit, tệp đã lưu vẫn giữ nguyên.</p>
      {config.result && <p style={{overflowWrap:"anywhere"}}>{config.result}</p>}
      <p>Trong phòng, Codex và Claude Code có thể tìm web bằng công cụ của hãng. Câu tìm có thể chứa dữ liệu dự án. Antigravity chưa hỗ trợ công tắc này và vẫn có thể tìm web riêng.</p>
      <p>Tìm web · {config.web===undefined?"Theo mặc định của từng AI. Codex tìm được, Claude Code thì không":config.web?"Đang bật":"Đang tắt"}</p>
      {config.items.map(item=><div key={item.path} style={{overflowWrap:"anywhere"}}>
        <p>{item.path} · {item.valid?"Đã duyệt":"Tệp đã đổi hoặc thiếu, cần duyệt lại"}</p>
        <Button disabled={busy} onClick={()=>void change("disable",item.path)}>Tắt {item.path}</Button>
      </div>)}
      <p>Chọn một tệp trong dự án, tối đa 32 KB. MCP stdio cần Docker Desktop và ảnh Node của Hub. Không cấp khóa, mạng hay thư mục thật. Kỹ năng chỉ đọc tệp SKILL.md. Edge xem trang .html tĩnh đã duyệt, không chạy mã trang, chỉ thử ô nhập đơn giản và lưu ảnh trong phòng.</p>
      <Input label="Đường dẫn trong dự án" value={path} onChange={v=>{choose(v);preview(undefined);}} placeholder="tips/SKILL.md, tools/demo.mjs hoặc index.html" />
      <Button disabled={busy || !path} onClick={()=>void change("inspect")}>Kiểm tra tệp</Button>
      {card && <div style={{overflowWrap:"anywhere"}}>
        <p>{card.path} · {card.command} · Không tên miền</p>
        <pre tabIndex={0} style={{whiteSpace:"pre-wrap",maxHeight:240,overflow:"auto"}}>{card.text}</pre>
      </div>}
      <Secret label="Mật khẩu Hub để bật" autoComplete="current-password" value={password} onChange={type} maxLength={256}/>
      <Secret label="Mã xác minh nếu có" autoComplete="one-time-code" value={code} onChange={enter} maxLength={6}/>
      {card && <Button disabled={busy || locked || !password} onClick={()=>void change("enable")}>Duyệt và bật tệp này</Button>}
      <Button disabled={busy || (!config.git && (locked || !password))} onClick={()=>void change("git","",!config.git)}>{config.git?"Tắt Git":"Bật Git và commit khi Lưu"}</Button>
      {config.web!==true && <Button disabled={busy || locked || !password} onClick={()=>void change("web","",true)}>Bật tìm web</Button>}
      {config.web!==false && <Button disabled={busy} onClick={()=>void change("web","",false)}>Tắt tìm web</Button>}
    </Fold>}
    {msg && <p role="status">{msg}</p>}
  </Group>;
}
