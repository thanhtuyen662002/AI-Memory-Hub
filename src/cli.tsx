import { useEffect, useRef, useState } from "react";
import {
  RefreshCw,
  Download,
  LogIn,
  SlidersHorizontal,
  ChevronDown,
  Check,
} from "lucide-react";
import { logo, type Id } from "./catalog";

const names: Record<string, string> = {
  gemini: "Gemini",
  codex: "Codex",
  antigravity: "Antigravity",
  claudecode: "Claude Code",
};
type Request = (action: string, args?: Record<string, unknown>) => Promise<any>;
type Limit = {
  name: string;
  remaining: number | null;
  reset: number;
  at?: number;
};
type Snapshot = {
  at: number;
  refreshing?:boolean;
  agents: { id: string; profileId?:string; name?:string; tag?:string; model?:string; checked?:number; limits: Limit[]; message: string }[];
};
type Version = {
  id: string;
  current: string;
  latest: string;
  managed: boolean;
};
const time = (at: number, day = false) =>
  new Date(at).toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    ...(day ? { day: "2-digit", month: "2-digit" } : {}),
  });
function Agent({ id }: { id: string }) {
  return (
    <strong className="cliAgent">
      <img src={logo(id as Id)} alt="" />
      {names[id]}
    </strong>
  );
}
export type Usage = {
  input: number;
  output: number;
  cache?: number;
  total?: number;
};
const n = (x: number) => x.toLocaleString("vi-VN");
export function TokenCount({ usage }: { usage?: Usage }) {
  if (!usage || !(usage.total || usage.input || usage.output))
    return <span className="noUsage">CLI chưa báo số token</span>;
  const total = usage.total || usage.input + usage.output;
  return (
    <details className="tokenCount">
      <summary>
        {n(total)} token <ChevronDown />
      </summary>
      <div>
        {n(usage.input)} đầu vào · {n(usage.output)} đầu ra
        {usage.cache ? " · " + n(usage.cache) + " qua bộ nhớ đệm" : ""}
        {total > usage.input + usage.output
          ? " · " + n(total - usage.input - usage.output) + " token khác"
          : ""}
      </div>
    </details>
  );
}
const level=(n:number|null)=>n===null?"unknown":n<=20?"low":n<=50?"mid":"good";
function AccountQuota({agents}:{agents:Snapshot["agents"]}) {
  const [hover,point]=useState(""), [pinned,pin]=useState("");
  const chosen=agents.find(a=>a.profileId===(hover||pinned));
  return <div className="quotaCompact" onPointerLeave={()=>point("")}
    onKeyDown={e=>{if(e.key==="Escape"){point("");pin("");}}}>
    <div className="quotaGrid">
      {agents.map(a=>{
        const id=a.profileId || a.id;
        const values=a.limits.flatMap(v=>v.remaining===null?[]:[v.remaining]);
        const low=values.length ? Math.min(...values) : null;
        const sector=100/Math.max(1,a.limits.length), arc=sector-Math.min(2,sector*.2);
        return <button key={id} type="button" aria-label={"Hạn mức "+a.name+" · "+names[a.id]+(low===null?"":" · thấp nhất "+low+"%")}
          aria-expanded={chosen===a} aria-pressed={pinned===id}
          onPointerEnter={e=>{if(e.pointerType!=="touch")point(id);}}
          onFocus={e=>{if(e.currentTarget.matches(":focus-visible"))point(id);}}
          onBlur={()=>point("")}
          onClick={()=>{point("");pin(pinned===id?"":id);}}>
          <span className="quotaRing">
            <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" strokeWidth="6">
              {(a.limits.length?a.limits:[{remaining:null}]).map(({remaining},i)=>
                <g key={i} transform={"rotate("+(-90+i*sector*3.6)+" 32 32)"}>
                  <circle cx="32" cy="32" r="28" pathLength="100" stroke={remaining!==null && remaining<=20 ? "#f6b8bf" : "#e2e5f0"} strokeDasharray={arc+" 100"}/>
                  {remaining!==null && <circle className={level(remaining)} stroke="currentColor" cx="32" cy="32" r="28" pathLength="100"
                    strokeDasharray={Math.max(Math.min(2.4,arc),arc*remaining/100)+" 100"}/>}
                </g>)}
            </svg>
            <img src={logo(a.id as Id)} alt=""/>
            <b className={level(low)}>{low===null?"—":low+"%"}</b>
          </span>
          <span>{a.name}</span>
        </button>;
      })}
    </div>
    {chosen ? <div className="quotaDetails" aria-live="polite">
      <strong>{chosen.name}</strong>
      <small>{names[chosen.id]}{chosen.model && " · "+chosen.model}{chosen.checked ? " · "+time(chosen.checked) : ""}</small>
      {chosen.message && <small>{chosen.message}</small>}
      {chosen.limits.map((v,i)=><div className="limit" key={i}>
        <div>{v.name}<b className={level(v.remaining)}>{v.remaining===null?"Chưa rõ":v.remaining+"%"}</b></div>
        {v.reset>0 && <small>Đặt lại {time(v.reset,true)}</small>}
      </div>)}
    </div> : <p>Vòng hiển thị mức còn lại thấp nhất. Di chuột để xem chi tiết. Chạm để ghim.</p>}
  </div>;
}
export function Quota({
  request,
  manage,
  cloud = false,
}: {
  cloud?: boolean;
  request: Request;
  manage: () => void;
}) {
  const [data, set] = useState<Snapshot>(),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const lock = useRef(false);
  async function load(force = false) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      set(await request("quotas", { force }));
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, data?.refreshing ? 2200 : 90000);
    return () => clearInterval(timer);
  }, [data?.refreshing]);
  return (
    <div className="quota">
      <div className="quotaHead">
        <div>
          <strong>{cloud ? "Hạn mức VPS" : "Hạn mức còn lại"}</strong>
          <small>
            {data
              ? data.refreshing ? "Đang cập nhật…" : "Cập nhật lúc " + time(data.at)
              : busy
                ? "Đang kiểm tra…"
                : "Chưa có dữ liệu"}
          </small>
        </div>
        <button
          className="btn"
          aria-label="Làm mới hạn mức"
          disabled={busy || data?.refreshing}
          onClick={() => load(true)}
        >
          <RefreshCw className={busy ? "spin" : ""} />
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {data && !data.agents.length && <p>Chưa chọn tài khoản cho dự án này.</p>}
      {cloud && data?.agents.length ? <AccountQuota agents={data.agents}/> : data?.agents.map((a) => (
        <section key={a.id}>
          <Agent id={a.id} />
          {a.message && <p>{a.message}</p>}
          {a.limits.map((v, i) => (
            <div className="limit" key={i}>
              <div>
                {v.name}
                <b>{v.remaining === null ? "Chưa rõ" : v.remaining + "%"}</b>
              </div>
              {v.remaining !== null && (
                <progress
                  className={v.remaining < 15 ? "low" : ""}
                  max="100"
                  value={v.remaining}
                  aria-label={names[a.id] + " · " + v.name}
                />
              )}
              {v.reset > 0 && (
                <small>
                  {v.at ? "Ghi nhận " + time(v.at) + " · " : ""}Đặt lại{" "}
                  {time(v.reset, true)}
                </small>
              )}
            </div>
          ))}
        </section>
      ))}
      <button className="btn" onClick={manage}>
        <SlidersHorizontal />
        {cloud ? "Quản lý tài khoản VPS" : "Quản lý CLI"}
      </button>
      <p>
        {cloud
          ? "Chỉ hiện tài khoản đang bật trong dự án."
          : "Theo tài khoản CLI trên máy này. Các lượt dùng ngoài Hub cũng có thể ảnh hưởng hạn mức."}
      </p>
    </div>
  );
}
export function CliManager({
  request,
  status,
  installing,
}: {
  request: Request;
  status?: { id: string; text: string };
  installing?: boolean;
}) {
  const [versions, set] = useState<Version[]>([]),
    [busy, wait] = useState(""),
    [error, fail] = useState(""),
    [success, note] = useState(""),
    [confirm, ask] = useState("");
  async function load() {
    wait("check");
    fail("");
    try {
      set(await request("versions"));
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait("");
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function action(v: Version, install: boolean) {
    wait(v.id);
    fail("");
    note("");
    ask("");
    try {
      await request(install ? "installCli" : "loginCli", {
        id: v.id,
        version: v.latest,
      });
      if (install) {
        note(
          "Đã xác minh và chọn " + names[v.id] + " " + v.latest + " cho Hub.",
        );
        await load();
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait("");
    }
  }
  return (
    <div className="cliManage">
      <div className="quotaHead">
        <b>CLI trên Windows</b>
        <button
          className="btn"
          aria-label="Kiểm tra phiên bản"
          onClick={load}
          disabled={!!busy || installing}
        >
          <RefreshCw className={busy === "check" ? "spin" : ""} />
        </button>
      </div>
      {busy === "check" && <p role="status">Đang kiểm tra phiên bản…</p>}
      {versions.map((v) => {
        const latest = v.current === v.latest && v.latest;
        const newer =
          !!v.current &&
          !!v.latest &&
          v.current
            .split("-")[0]
            .localeCompare(v.latest, undefined, { numeric: true }) > 0;
        const disabled = !!busy || installing;
        return (
          <section key={v.id}>
            <Agent id={v.id} />
            <p>
              {v.current
                ? "v" + v.current + (v.managed ? " · Bản Hub quản lý" : "")
                : "Chưa cài"}
              {!v.latest
                ? " · Chưa đọc được bản mới"
                : latest || newer
                  ? " · Đã cập nhật"
                  : " · Có bản " + v.latest}
            </p>
            <div className="cliActions">
              {!latest &&
                !newer &&
                v.latest &&
                (confirm === v.id ? (
                  <>
                    <button
                      className="btn primary"
                      disabled={disabled}
                      onClick={() => action(v, true)}
                    >
                      <Check />
                      Cài {v.latest}
                    </button>
                    <button className="btn" onClick={() => ask("")}>
                      Hủy
                    </button>
                  </>
                ) : (
                  <button
                    className="btn primary"
                    disabled={disabled}
                    onClick={() => ask(v.id)}
                  >
                    <Download />
                    {v.current ? "Cập nhật" : "Tải và cài"}
                  </button>
                ))}
              {v.current && confirm !== v.id && (
                <button
                  className="btn"
                  disabled={disabled}
                  onClick={() => action(v, false)}
                >
                  <LogIn />
                  Đăng nhập {names[v.id]}
                </button>
              )}
            </div>
            {confirm === v.id && (
              <p>
                Hub tải bản riêng, kiểm tra phiên bản rồi chuyển sang dùng cho
                các lượt mới. Ứng dụng gốc vẫn được giữ.
              </p>
            )}
            {busy === v.id && <p role="status">Đang xử lý…</p>}
            {status?.id === v.id && <p role="status">{status.text}</p>}
          </section>
        );
      })}
      {error && (
        <p className="libErr" role="alert">
          {error}
        </p>
      )}
      {success && <p role="status">{success}</p>}
    </div>
  );
}
