import { useRef, useState } from "react";
import { ExternalLink } from "lucide-react";
import { remote } from "./transport";

export const tokenPage = "https://chatgpt.com/admin/access-tokens";
export function TokenFields({name, id, busy, save}:{
  name:string; id?:string; busy:boolean;
  save:(job:()=>Promise<void>,notice:string)=>Promise<void>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [consent,allow]=useState(false);
  const [filled,mark]=useState(false);
  const [waiting,wait]=useState(false);
  const disabled = busy || waiting;
  async function submit(){
    const token=input.current?.value.trim();
    if(!input.current || !consent || disabled || !token || !name.trim()) return;
    input.current.value="";
    mark(false);
    wait(true);
    try {
      await save(async()=>{
        await remote("codexToken",{id,name:id ? undefined : name,token,consent:true});
      },id ? "Đã thay token và giữ lựa chọn dự án. Hãy thu hồi token cũ trên ChatGPT."
        : "Đã kết nối. Gõ @ trong chat để chọn tài khoản này.");
    } finally { wait(false); }
  }
  return <div className="hyAuth hyBrowser">
    <p><a href={tokenPage} target="_blank" rel="noopener noreferrer">Tạo token trên ChatGPT <ExternalLink/></a> · Chọn workspace Business, chỉ cấp quyền <b>Codex</b> và đặt ngày hết hạn.</p>
    <label>{id ? "Codex Access Token mới" : "Codex Access Token"}
      <input type="password" ref={input} autoComplete="off" autoCapitalize="none" spellCheck={false}
        maxLength={16384} disabled={disabled} placeholder="Dán token cá nhân"
        onInput={e=>mark(!!e.currentTarget.value.trim())}
        onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();void submit();}}}/>
    </label>
    <label className="hyCheck"><input type="checkbox" disabled={disabled} checked={consent}
      onChange={e=>allow(e.target.checked)}/>Tôi được phép lưu token riêng đã mã hóa và chạy Codex trên VPS Finora.</label>
    <button type="button" className="btn primary" disabled={disabled || !consent || !filled || !name.trim()}
      onClick={submit}>{waiting ? "Đang xác minh với OpenAI…" : id ? "Xác minh và thay token" : "Xác minh và kết nối"}</button>
    <small>Không nhập mật khẩu, cookie, mã phiên hoặc khóa API. Token chỉ dùng trên VPS. {id && "Token cũ vẫn hoạt động nếu xác minh thất bại."}</small>
    <details>
      <summary>Không thấy nút tạo token?</summary>
      <p>Kiểm tra đúng workspace và quyền tạo Access Token, Codex Local. Nếu thiếu quyền, chủ workspace cần cấp quyền tương ứng. Không cần bật Device Code hay cài phần mềm.</p>
    </details>
  </div>;
}
