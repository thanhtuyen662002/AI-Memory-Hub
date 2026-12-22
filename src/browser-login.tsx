import { useEffect, useRef, useState } from "react";
import { Download, ExternalLink } from "lucide-react";
import { remote } from "./transport";

const local = "http://127.0.0.1:1455/";
const checksum = import.meta.env.VITE_CODEX_SHA256;
function hex(bytes: Uint8Array) {
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}
async function helper(path: string, body: object = {}) {
  const r = await fetch(local + path, {
    method: "POST", mode: "cors", credentials: "omit", redirect: "error",
    referrerPolicy: "no-referrer", cache: "no-store",
    headers: { "Content-Type":"application/json", "X-Finora":"1" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(path === "check" ? 18000 : 4000),
  }).catch(()=>null);
  if (!r?.ok) throw Error(r?.status === 409
    ? "Tiện ích đang phục vụ lượt đăng nhập khác. Hãy hoàn tất hoặc hủy lượt đó."
    : "Chưa kết nối được tiện ích. Mở Finora-Codex.exe và cho phép trình duyệt kết nối cục bộ nếu được hỏi.");
  return r.json();
}
export async function downloadWindows(exe = false) {
  const blob = await remote(exe ? "codexInstaller" : "windowsPackage");
  if (exe) {
    const digest = hex(new Uint8Array(await crypto.subtle.digest("SHA-256",await blob.arrayBuffer())));
    if (!checksum || digest !== checksum) throw Error("Tệp không khớp bản phát hành. Hãy tải lại trang rồi thử lại.");
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = exe ? "Finora-Codex.exe" : "Finora-Windows.zip";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 8000);
}

type Attempt = { channel: string; id?: string; timer?: number; finishing?: boolean };
function cancel(a?: Attempt) {
  if (!a) return;
  clearTimeout(a.timer);
  if (a.finishing) return;
  if (a.id) void remote("codexBrowser", {action:"cancel",id:a.id}).catch(()=>{});
  void helper("close",{channel:a.channel}).catch(()=>{});
}

export function BrowserLogin({name, saved, disabled, lock}:{
  name:string; saved:()=>void; disabled:boolean; lock:(v:boolean)=>void;
}) {
  const current = useRef<Attempt | undefined>(undefined);
  const [downloading,download] = useState(false);
  const [remaining,count]=useState(0);
  const [link, setLink] = useState(""), [stage, setStage] = useState(""),
    [error, fail] = useState(""), [consent, allow] = useState(false);
  useEffect(()=>()=>{cancel(current.current);current.current=undefined;lock(false);},[lock]);
  function stop() {
    cancel(current.current);
    current.current=undefined;
    setLink("");setStage("");lock(false);
  }
  async function begin() {
    if (current.current || !consent || disabled || !name.trim()) return;
    const attempt: Attempt = {channel:hex(crypto.getRandomValues(new Uint8Array(32)))};
    current.current = attempt;
    const alive = () => current.current === attempt;
    lock(true);setStage("Đang kiểm tra tiện ích…");fail("");
    function problem(e:unknown) {
      if (!alive()) return;
      stop();
      fail(e instanceof Error && !(e instanceof TypeError || e instanceof SyntaxError)
        ? e.message : "Không thể đăng nhập. Mở lại tiện ích rồi thử lại.");
    }
    try {
      const check=await helper("check");
      if (check.finora !== 1) throw Error("Cổng 1455 đang được ứng dụng khác sử dụng.");
      if (check.version !== 2) throw Error("Hãy đóng tiện ích cũ rồi mở bản Finora-Codex.exe mới.");
      if (!alive()) return;
      setStage("Tiện ích đã kết nối. Đang mở phiên Codex trên VPS…");
      const session = await remote("codexBrowser", {action:"begin",name});
      attempt.id = session.id;
      if (!alive()) return cancel(attempt);
      const u = new URL(session.url);
      const state = u.searchParams.get("state");
      if (u.origin !== "https://auth.openai.com" || u.pathname !== "/oauth/authorize" ||
          !state || u.searchParams.get("redirect_uri") !== local + "auth/callback")
        throw Error("Không xác minh được liên kết OpenAI.");
      const expected = hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(state))));
      const channel = attempt.channel;
      if (!(await helper("bind",{channel,expected})).ok) throw Error("Không thể ghép tiện ích.");
      if (!alive()) return cancel(attempt);
      setLink(u.href);
      setStage("Chỉ tiếp tục khi mã bên dưới trùng với mã trên tiện ích. Chọn workspace Business ở OpenAI rồi quay lại thẻ này.");
      const until = Date.now() + Math.min(session.ttl, 180000);
      async function read() {
        if (!alive()) return;
        try {
          if (Date.now() >= until) throw Error("Hết thời gian đăng nhập. Mở lại tiện ích rồi thử lại.");
          count(Math.ceil((until-Date.now())/1000));
          const result = await helper("read", {channel});
          if (!alive()) return;
          if (result.pending) {
            attempt.timer = window.setTimeout(read,1100);
            return;
          }
          if (result.denied || result.state !== state || !result.code)
            throw Error("Chưa cấp quyền trên OpenAI. Mở lại tiện ích để thử lại.");
          setLink("");
          setStage("Đang xác nhận tài khoản trên VPS…");
          attempt.finishing = true;
          await remote("codexBrowser", {action:"finish", id:attempt.id, code:result.code, state});
          if (!alive()) return;
          current.current = undefined;
          saved();
        } catch(e) { problem(e); }
      }
      void read();
    } catch(e) { problem(e); }
  }
  return <div className="hyAuth hyBrowser">
    {!stage && <>
      <p>Mở <b>Finora-Codex.exe</b> trên máy này rồi quay lại đây. Chọn <b>Cho phép</b> nếu trình duyệt hỏi quyền kết nối cục bộ.</p>
      <button className="btn" type="button" disabled={disabled || downloading}
        onClick={async()=>{
          download(true);fail("");
          try {await downloadWindows(true);}
          catch(e){fail((e as Error).message);}
          finally{download(false);}
        }}><Download/>{downloading ? "Đang tải và kiểm tra tệp…" : "Tải Finora-Codex.exe"}</button>
    </>}
    <label className="hyCheck"><input type="checkbox" disabled={!!stage} checked={consent}
      onChange={e=>allow(e.target.checked)}/>Tôi được phép kết nối workspace và lưu phiên Codex riêng trên VPS Finora.</label>
    {error && <p role="alert">{error}</p>}
    {stage && <p role="status">{stage}</p>}
    {link && <strong>Mã đối chiếu · {current.current?.channel.slice(0,6).toUpperCase()} · {Math.floor(remaining/60)}:{String(remaining%60).padStart(2,"0")}</strong>}
    {!stage && <button type="button" className="btn primary" onClick={begin}
      disabled={!consent || !name.trim() || disabled || downloading}>Bắt đầu đăng nhập</button>}
    {link && <a className="btn primary" href={link} target="_blank" rel="noreferrer noopener">Đăng nhập với OpenAI <ExternalLink/></a>}
    {stage && !current.current?.finishing && <button className="btn" type="button" onClick={stop}>Hủy đăng nhập</button>}
    <small>Windows 10/11 x64 · Không cần cài đặt. Tiện ích tự đóng. Chỉ nhập mật khẩu ChatGPT trên trang OpenAI.</small>
    {!stage && checksum && <details><summary>Kiểm tra tệp tải xuống</summary>
      <p>Trang tự kiểm tra SHA-256 trước khi lưu. Bản này chưa có chữ ký số. Nếu Windows chặn, không tắt tính năng bảo vệ.</p>
      <code>{checksum}</code>
    </details>}
  </div>;
}
