import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Cloud,
  Monitor,
  FolderOpen,
  Users,
  RefreshCw,
  Activity,
  KeyRound,
  Download,
  Plus,
  ChevronRight,
  ShieldCheck,
  Trash2,
  Upload,
  Check,
  FolderSync,
  ExternalLink,
  ChevronDown,
  Server,
  Settings2,
  ArrowRight,
  ArrowDownToLine,
  Link2,
  ArrowUpFromLine,
  Unplug,
} from "lucide-react";
import { choices } from "../agent/models.mjs";
import { logo, type Id } from "./catalog";
import { request as account } from "./accounts";
import { hosted, remote } from "./transport";
import { BrowserLogin, downloadWindows } from "./browser-login";
import { TokenFields, tokenPage } from "./codex-token";
import {
  MirrorPanel,
  deviceSync,
  type DeviceMirror,
  type MirrorState,
} from "./mirror";
import { InfraPanel } from "./infra";
type Api = (action: string, args?: Record<string, unknown>) => Promise<any>;
type Profile = {
  tag?: string;
  enabled?: boolean;
  model?: string;
  name: string;
  id: string;
  agent: string;
  state: string;
  method: string;
  url?: string;
  issue?: string;
  code?: string;
  blocked?: number;
  checked?: number;
  changed?: number;
  limits?: { name: string; remaining: number; reset: number }[];
};
type Dev = {
  id: string;
  name: string;
  at: number;
  projects: string[];
  mirror?: DeviceMirror[];
};
type Job = {
  id: string;
  agent: string;
  at: number;
  status: string;
  step: string;
  used?: string;
  changed?: number;
  error?: string;
};
export type Snapshot = {
  offline?: boolean;
  noPeers?: boolean;
  profiles: Profile[];
  admin: boolean;
  cli: { id: string; current: string; latest?: string; message?: string }[];
  devices: Dev[];
  files: { path: string }[];
  jobs: Job[];
  routes: Record<string, { primary: string; backup: string }>;
  local: {
    id: string;
    name: string;
    device: string;
    target: string;
    folder: string;
    member: boolean;
    companion?: boolean;
    auto: string[];
    allow: boolean;
    mirror?: MirrorState | null;
  };
};
type Note = { id: string; status: string; text: string };
type Message = {
  id: string;
  email: string;
  sent: boolean;
  text: string;
  project: string;
  at: number;
};
type Run = (job: () => Promise<any>, notice?: string) => Promise<void>;
type Shared = { api: Api; data: Snapshot; run: Run; busy: boolean };
const titles: Record<string, string> = {
  codex: "Codex",
  claudecode: "Claude Code",
  antigravity: "Antigravity",
  gemini: "Gemini",
  test: "Node Test",
};
const names = Object.keys(titles).slice(0, 4);
const webCodexMethod = /Windows NT/i.test(navigator.userAgent) ? "browser" : "token";
const time = (at: number) =>
  new Date(at).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
const navigation = [
  ["project", "Dự án", Settings2],
  ["accounts", "Tài khoản AI", KeyRound],
  ["devices", "Thiết bị", Monitor],
  ["files", "Đồng bộ tệp", FolderSync],
  ["history", "Hoạt động VPS", Activity],
  ["team", "Chia sẻ", Users],
  ["infra", "Hạ tầng", Server],
] as const;
function BusinessLogin() {
  return <details>
    <summary>Không đăng nhập được ChatGPT Business?</summary>
    {hosted && <p>Chọn Access Token để kết nối trực tiếp trên web nếu workspace cho phép. Bạn cũng có thể chọn Tiện ích Windows.</p>}
    <p>Nếu màn hình chọn workspace yêu cầu bật Device code authentication, hãy nhờ quản trị viên bật đăng nhập bằng mã thiết bị trong phần quyền của workspace ChatGPT. Sau đó tạo mã mới và chọn đúng workspace.</p>
    <p>Nếu công ty không cho phép, hãy dùng Hub Windows đã đăng nhập Codex qua trình duyệt theo chính sách của công ty. Không chia sẻ mã thiết bị, mật khẩu hay phiên đăng nhập.</p>
    <a href="https://developers.openai.com/codex/auth/" target="_blank" rel="noreferrer">Hướng dẫn của OpenAI</a>
  </details>;
}
function Agent({ id }: { id: string }) {
  return (
    <b className="hyName">
      {id !== "test" && (
        <img width={22} height={22} src={logo(id as Id)} alt="" />
      )}
      {titles[id]}
    </b>
  );
}
function Switch({
  children,
  value,
  change,
}: {
  children: ReactNode;
  value: boolean;
  change: (b: boolean) => void;
}) {
  return (
    <label className="hyCheck">
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => change(e.target.checked)}
      />
      {children}
    </label>
  );
}
function AccountSettings({p,api,busy,run,projectOnly=false}:Pick<Shared,"api"|"run"|"busy"> & {p:Profile;projectOnly?:boolean}) {
  const [draft,edit]=useState<string|null>(null);
  const change=(args:Record<string,unknown>)=>api("account",{id:p.id,...args});
  if(!p.tag) return null;
  return <div className="accountSettings">
    <div className="hyLine">
      <strong>@{p.tag}</strong>
      {projectOnly ? <Agent id={p.agent}/> : draft===null &&
        <button className="hyLink" disabled={busy} onClick={()=>edit(p.name)}>Đổi tên</button>}
    </div>
    {draft!==null && <>
      <label>Tên dùng cho mọi dự án
        <input autoFocus value={draft} maxLength={45} onChange={e=>edit(e.target.value)} />
      </label>
      <small>Khoảng trắng trong tên sẽ thành dấu gạch dưới khi gõ @.</small>
      <div className="hyLine">
        <button className="btn primary" disabled={busy || !draft.trim()} onClick={()=>run(async()=>{
          await change({actionType:"rename",name:draft,previous:p.name});
          edit(null);
        },"Đã cập nhật tên trên mọi dự án.")}>Lưu tên</button>
        <button className="btn" disabled={busy} onClick={()=>edit(null)}>Hủy</button>
      </div>
    </>}
    <div className="accountOptions">
      <label><input type="checkbox" aria-label={"Dùng "+p.name+" trong dự án này"} checked={p.enabled!==false}
        disabled={busy} onChange={e=>{const enabled=e.target.checked;
          void run(()=>change({actionType:"toggle",enabled}));}}/> Dùng trong dự án này</label>
      <select aria-label={"Model của "+p.name} disabled={busy || p.enabled===false} value={p.model||""}
        onChange={e=>{const model=e.target.value;void run(()=>change({actionType:"model",model}));}}>
        <option value="">Model mặc định</option>
        {(choices[p.agent as keyof typeof choices]||[]).map(m=><option key={m}>{m}</option>)}
      </select>
    </div>
  </div>;
}
function AgentForm({
  data,
  api,
  run,
  busy,
  preferred,
}: Shared & { preferred?: string }) {
  const initialAgent =
    preferred && names.includes(preferred) ? preferred : "codex";
  const [adding, add] = useState(!!preferred || !data.profiles.length),
    [loggingIn, lockLogin] = useState(false),
    [replacing, replace] = useState(""),
    [agent, select] = useState(initialAgent),
    [method, auth] = useState(
      hosted && initialAgent === "codex" ? webCodexMethod :
      ["codex", "antigravity"].includes(initialAgent) ? "device" : "api",
    ),
    [name, label] = useState(""),
    [key, secret] = useState(""),
    [codes, enter] = useState<Record<string, string>>({}),
    [confirm, ask] = useState("");
  const support = ["codex", "antigravity"].includes(agent);
  const links: Record<string, string> = {
    codex: "https://platform.openai.com/api-keys",
    claudecode: "https://platform.claude.com/settings/keys",
    antigravity: "https://aistudio.google.com/apikey",
    gemini: "https://aistudio.google.com/apikey",
  };
  return (
    <>
      <div className="hyTitle">
        <h3>Tài khoản AI trên VPS</h3>
        <button
          className="btn"
          disabled={busy}
          onClick={() => {
            add(!adding);
            replace("");
            secret("");
          }}
        >
          {adding ? (
            "Thu gọn"
          ) : (
            <>
              <Plus />
              Thêm
            </>
          )}
        </button>
      </div>
      {(!adding || !["browser","token"].includes(method)) && <p>Đặt bí danh để phân biệt tài khoản. Chỉ bạn thấy các hồ sơ này.</p>}
      {adding && (
        <form
          className="hyBox"
          onSubmit={(e) => {
            e.preventDefault();
            if (busy || method === "browser" || method === "token") return;
            void run(async () => {
              await api("add", {
                name,
                agent,
                method,
                key: method === "api" ? key : "",
              });
              secret("");
              label("");
              add(false);
            }, "Đã tạo hồ sơ. Xem trạng thái đăng nhập bên dưới.");
          }}
        >
          <div className="hyPairs">
            <label>
              Trợ lý
              <select
                value={agent}
                disabled={loggingIn || busy}
                onChange={(e) => {
                  select(e.target.value);
                  auth(
                    hosted && e.target.value === "codex" ? webCodexMethod :
                    ["codex", "antigravity"].includes(e.target.value)
                      ? "device"
                      : "api",
                  );
                  secret("");
                }}
              >
                {names.map((k) => (
                  <option key={k} value={k}>
                    {titles[k]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Bí danh
              <input
                value={name}
                disabled={loggingIn || busy}
                onChange={(e) => label(e.target.value)}
                required
                maxLength={45}
                placeholder="Công việc"
              />
            </label>
          </div>
          {support && (
            <div className="hySeg">
              {[
                ...(hosted && agent === "codex" ? [["token","Access Token"],["browser", "Tiện ích Windows"]] : []),
                ["device", agent === "codex" ? "Mã thiết bị" : "Trình duyệt"],
                ["api", "Khóa API"],
              ].map(([k, t]) => (
                <button
                  type="button"
                  aria-pressed={k === method}
                  disabled={loggingIn || busy}
                  key={k}
                  onClick={() => {
                    auth(k);
                    secret("");
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
          {method === "token" ? (
            <TokenFields name={name} busy={busy} save={(job,notice)=>run(async()=>{
              await job(); label(""); add(false);
            },notice)}/>
          ) : method === "browser" ? (
            <BrowserLogin name={name} disabled={busy} lock={lockLogin} saved={() => {
              label("");
              add(false);
              void run(async () => {}, "Đã kết nối Codex. Gõ @ trong chat để chọn tài khoản này.");
            }}/>
          ) : method === "api" ? (
            <>
              <label>
                Khóa API cá nhân
                <input
                  type="password"
                  autoComplete="off"
                  value={key}
                  onChange={(e) => secret(e.target.value)}
                  required
                  minLength={15}
                  maxLength={512}
                  placeholder="Chỉ nhập khóa của bạn"
                />
              </label>
              <p>
                <a href={links[agent]} target="_blank" rel="noreferrer">
                  Quản lý khóa tại nhà cung cấp <ExternalLink />
                </a>{" "}
                · API có thể tính phí riêng. Khóa lưu mã hóa trên VPS, được mở
                khi dùng.
              </p>
            </>
          ) : (
            <p>
              VPS giữ phiên sau khi xác nhận. Chỉ nhập mật khẩu trên trang của
              nhà cung cấp.
            </p>
          )}
          {method === "device" && agent === "codex" && <BusinessLogin />}
          {!["browser","token"].includes(method) && <button className="btn primary" disabled={busy || !name.trim()}>
            {method === "device" ? "Bắt đầu đăng nhập" : "Xác minh và lưu"}
            <ArrowRight />
          </button>}
        </form>
      )}
      {data.profiles.map((p) => (
        <div className="hyProfile" key={p.id}>
          <div className="hyTitle">
            <Agent id={p.agent} />
            <span className={"hyPill " + (p.method === "token" && p.issue ? "error" : p.state)}>
              {p.method === "token" && p.issue ? "Kiểm tra quyền" : p.state === "ready"
                ? "Sẵn sàng"
                : p.state === "pending"
                  ? "Đang xác nhận"
                  : "Lỗi đăng nhập"}
            </span>
          </div>
          <b>{p.name}</b> ·{" "}
          {p.method === "token" ? "Codex Access Token" : p.method === "browser" ? "ChatGPT · Trình duyệt" : p.method === "device" ? "Trình duyệt" : "API cá nhân"}
          {p.state==="ready" && <AccountSettings {...{p,api,busy,run}}/>}
          {hosted && p.method === "token" && <>
            {p.changed && <small>Cập nhật {time(p.changed)}</small>}
            <div className="hyLine">
              <button className="btn" disabled={busy} onClick={()=>{
                replace(replacing === p.id ? "" : p.id); add(false); secret(""); ask("");
              }}>{replacing === p.id ? "Hủy thay token" : "Thay token"}</button>
              <a href={tokenPage} target="_blank" rel="noreferrer">Quản lý và thu hồi trên ChatGPT <ExternalLink/></a>
            </div>
            {replacing === p.id && <TokenFields id={p.id} name={p.name} busy={busy}
              save={(job,notice)=>run(async()=>{ await job(); replace(""); },notice)}/>}
            {confirm === p.id && <p>Gỡ sẽ xóa token khỏi hồ sơ VPS và bỏ lựa chọn ở các dự án. Hãy thu hồi token trên ChatGPT để vô hiệu hóa hoàn toàn.</p>}
          </>}
          {p.issue && <p>{p.issue}</p>}
          {p.method === "device" && p.agent === "codex" && p.state !== "ready" && <BusinessLogin />}
          {p.url && (
            <div className="hyAuth">
              <a
                className="btn primary"
                href={p.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Xác nhận với {titles[p.agent]}
                <ExternalLink />
              </a>
              {p.code && (
                <p>
                  Mã thiết bị <code>{p.code}</code>
                </p>
              )}
              {p.agent === "antigravity" && (
                <>
                  <label>
                    Mã xác nhận Google
                    <input
                      autoComplete="off"
                      type="password"
                      value={codes[p.id] || ""}
                      onChange={(e) =>
                        enter({ ...codes, [p.id]: e.target.value })
                      }
                    />
                  </label>
                  <button
                    className="btn"
                    disabled={!codes[p.id]?.trim() || busy}
                    onClick={() =>
                      run(async () => {
                        await api("finishLogin", {
                          id: p.id,
                          code: codes[p.id],
                        });
                        enter((current) => ({ ...current, [p.id]: "" }));
                      })
                    }
                  >
                    Hoàn tất đăng nhập
                  </button>
                </>
              )}
            </div>
          )}
          {p.state === "ready" && p.enabled!==false && p.method !== "api" && (
            <div className="hyLine">
              <button
                className="btn"
                disabled={busy}
                onClick={() => run(() => api("limits", { id: p.id }))}
              >
                <RefreshCw />
                Hạn mức
              </button>
              {p.limits?.map((l) => (
                <small key={l.name}>
                  {l.name} còn {l.remaining}%{" "}
                  {l.reset ? "· " + time(l.reset) : ""}
                </small>
              ))}
              {p.limits?.length === 0 && "Chưa có số liệu"}
            </div>
          )}
          {p.blocked && p.blocked > Date.now() ? (
            <p>Chờ đến {time(p.blocked)}</p>
          ) : null}
          {confirm === p.id ? (
            <div className="hyLine">
              <button className="btn" onClick={() => ask("")}>
                Giữ lại
              </button>
              <button
                className="btn destructive"
                disabled={busy}
                onClick={() =>
                  run(
                    () => api("drop", { id: p.id }),
                    p.method === "token" ? "Đã gỡ khỏi VPS. Hãy thu hồi token trên ChatGPT." : "Đã gỡ hồ sơ và lựa chọn liên quan trên VPS.",
                  )
                }
              >
                Xác nhận gỡ
              </button>
            </div>
          ) : (
            <button
              className="hyLink"
              disabled={busy}
              onClick={() => ask(p.id)}
            >
              <Unplug />
              Gỡ khỏi VPS
            </button>
          )}
        </div>
      ))}
      <div className="hyTitle">
        <h4>CLI trên Oracle ARM64</h4>
        <button
          className="btn"
          disabled={busy}
          onClick={() => run(() => api("versions"))}
        >
          <RefreshCw />
          Kiểm tra
        </button>
      </div>
      {data.cli.map((c) => (
        <div className="hyLine hyVersion" key={c.id}>
          <Agent id={c.id} />
          <span>{c.current || "Chưa cài"}</span>
          <small>
            {c.message || (c.latest && c.latest === c.current && "Mới nhất")}
          </small>
          {c.latest && c.current !== c.latest && data.admin && (
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                run(() => api("upgrade", { agent: c.id, version: c.latest }))
              }
            >
              <Download />
              Cài {c.latest}
            </button>
          )}
        </div>
      ))}
    </>
  );
}
function Project({
  api,
  data,
  busy,
  run,
  nav,
  open,
}: {
  nav: (t: string, agent?: string) => void;
  open: (t: string) => void;
} & Shared) {
  const d = data.local;
  const devices = data.devices.filter(
    (x) =>
      x.id !== d.device &&
      x.projects.includes(d.id) &&
      Date.now() - x.at < 35000,
  );
  const all = data.profiles.filter((p) => p.state === "ready");
  const ready = all.filter(p=>p.enabled!==false);
  function activate(target: string) {
    void run(
      () => api("configure", { target }),
      "Đã đổi nơi chạy cho dự án này.",
    );
  }
  const buttons = [
    ...(!hosted ? [["local", "Máy này", d.name]] : []),
    [
      "cloud",
      "Oracle VPS",
      data.offline ? "Chưa kết nối" : data.files.length + " tệp",
    ],
    ...devices.map((x) => [x.id, x.name, "Đang kết nối · " + x.id.slice(0, 8)]),
  ];
  return (
    <>
      <h3>Nơi thực hiện</h3>
      <p>
        {hosted
          ? "Áp dụng từ lượt tiếp theo của dự án trên web."
          : "Áp dụng từ lượt tiếp theo của dự án trên máy này."}
      </p>
      <div className="hyTargets">
        {buttons.map(([id, title, sub]) => (
          <button
            key={id}
            disabled={busy || (id === "cloud" && data.offline)}
            aria-pressed={d.target === id}
            onClick={() => activate(id)}
          >
            {id === "cloud" ? <Cloud /> : <Monitor />}
            <span>
              <b>{title}</b>
              <small>{sub}</small>
            </span>
            {d.target === id && <Check />}
          </button>
        ))}
      </div>
      {!buttons.some(([id]) => id === d.target) && (
        <p role="alert">
          Máy đã chọn hiện ngoại tuyến. Hãy chọn nơi chạy khác.
        </p>
      )}
      <div className="hyBox">
        <div className="hyTitle">
          <h4>
            <FolderOpen />
            {hosted ? "Tệp dự án" : "Thư mục trên máy này"}
          </h4>
          <button
            className="btn"
            onClick={() => (hosted ? nav("files") : open("bind"))}
          >
            {hosted ? "Chọn tệp" : d.folder ? "Đổi quyền" : "Gắn thư mục"}
          </button>
        </div>
        <p>
          {hosted
            ? "Chỉ những tệp được xác nhận đẩy lên VPS mới có trong môi trường chạy AI."
            : d.folder ||
              "Chưa cấp quyền tệp. Bạn vẫn có thể chat và đính kèm tài liệu."}
        </p>
        <div className="hyLine">
          <button className="hyLink" onClick={() => nav("files")}>
            So sánh với VPS <ChevronRight />
          </button>
          <button className="hyLink" onClick={() => nav("devices")}>
            Kết nối máy <ChevronRight />
          </button>
        </div>
      </div>
      {!data.offline && (
        <>
          <div className="hyTitle">
            <h3>AI cho bản VPS</h3>
            <button className="btn" onClick={() => nav("accounts")}>
              <Plus />
              Tài khoản
            </button>
          </div>
          {!!all.length && <>
            <p>Mỗi tài khoản mới được bật cho mọi dự án. Bạn có thể tắt hoặc chọn model riêng ở dự án này. Gõ @ trong chat để gọi từng tài khoản.</p>
            {all.map(p=><AccountSettings key={p.id} {...{p,api,busy,run}} projectOnly/>)}
            <h3>Tài khoản mặc định</h3>
          </>}
          <p>
            Khi gọi bằng tên AI thay vì tên tài khoản, Hub dùng hồ sơ chính. Khi hết hạn mức, bước chỉ đọc có thể
            tự chuyển yêu cầu và ngữ cảnh sang API khác đã chọn. API có thể phát
            sinh phí. Bước ghi tệp luôn dừng để tránh thực hiện hai lần.
          </p>
          {names.map((id) => {
            const list = ready.filter((p) => p.agent === id),
              r = data.routes[id],
              primary = r?.primary || "";
            const alt = ready.filter(
              (p) =>
                p.method === "api" &&
                p.agent !== id &&
                !(
                  ["antigravity", "gemini"].includes(id) &&
                  ["antigravity", "gemini"].includes(p.agent)
                ),
            );
            return (
              <div key={id} className="hyRoute">
                <Agent id={id} />
                {list.length ? (
                  <div className="hyPairs">
                    <label>
                      Tài khoản chính
                      <select
                        disabled={busy}
                        value={primary}
                        onChange={(e) =>
                          run(() =>
                            api("route", {
                              agent: id,
                              primary: e.target.value,
                            }),
                          )
                        }
                      >
                        <option value="">Chưa chọn</option>
                        {list.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Dự phòng khi hết hạn mức
                      <select
                        disabled={busy || !primary || !alt.length}
                        value={alt.some(p=>p.id===r?.backup) ? r?.backup : ""}
                        onChange={(e) =>
                          run(() =>
                            api("route", {
                              agent: id,
                              primary,
                              backup: e.target.value,
                            }),
                          )
                        }
                      >
                        <option value="">Dừng và thông báo</option>
                        {alt.map((p) => (
                          <option key={p.id} value={p.id}>
                            {titles[p.agent]} · {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                ) : (
                  <button
                    className="hyLink"
                    onClick={() => nav("accounts", id)}
                  >
                    Thêm hồ sơ <ChevronRight />
                  </button>
                )}
              </div>
            );
          })}
        </>
      )}
    </>
  );
}
function Devices({
  data,
  api,
  run,
  busy,
  open,
}: Shared & { open: (k: string) => void }) {
  const d = data.local;
  const [name, set] = useState(d.name),
    [prepared, showPrepared] = useState(""),
    [allow, permit] = useState<boolean>(),
    [password, pass] = useState(""),
    [repeat, again] = useState("");
  async function pair() {
    const { file } = await account(d.member ? "deviceFile" : "companion", {
      password,
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([file]));
    a.download = "Hub-may-ca-nhan.aimember";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 8000);
    pass("");
    again("");
  }
  return (
    <>
      <h3>Thiết bị của tôi</h3>
      <p>
        Chỉ máy cùng tài khoản mới có thể nhận việc. Giữ Hub mở và đăng nhập
        trên máy đích. Máy này chỉ nhận việc trong dự án được cấp. Ghi tệp và
        kiểm thử cần bạn xác nhận tại máy đích.
      </p>
      <div className="hyBox">
        <label>
          Tên máy hiện tại
          <input
            maxLength={48}
            value={name}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        {d.folder ? (
          <>
            <Switch value={allow ?? d.allow} change={permit}>
              Cho phép các máy của tôi giao việc vào dự án này
            </Switch>
            <p>{d.folder}</p>
          </>
        ) : (
          <button className="btn" onClick={() => open("bind")}>
            <FolderOpen />
            Chọn thư mục để nhận việc
          </button>
        )}
        <button
          className="btn primary"
          disabled={busy || !name.trim()}
          onClick={() =>
            run(async () => {
              await api("configure", { name, folder: d.folder, allow });
              permit(undefined);
            }, "Đã lưu quyền máy.")
          }
        >
          Lưu thiết bị
        </button>
      </div>
      {data.devices
        .filter((v) => v.id !== d.device)
        .map((v) => (
          <div className="hyLine hyVersion" key={v.id}>
            <Monitor />
            <b>
              {v.name} · {v.id.slice(0, 8)}
            </b>
            <small>
              {Date.now() - v.at > 35000
                ? "Ngoại tuyến"
                : v.projects.includes(d.id)
                  ? "Nhận việc từ dự án này"
                  : "Chưa cấp dự án này"}
              {deviceSync(v.mirror, d.id) && (
                <> · {deviceSync(v.mirror, d.id)}</>
              )}
            </small>
          </div>
        ))}
      {d.companion ? (
        <p>
          Để ghép máy khác, hãy tạo mã trong Trung tâm Hybrid trên web Finora.
        </p>
      ) : (
        <>
          <h4>Ghép máy Windows khác</h4>
          <p>
            Mở Open-Hub.vbs trên máy mới. Dùng tệp kết nối hoặc ghép trực tiếp
            nếu máy có khóa quản trị VPS. Chỉ dùng cho máy cá nhân. Để mời đồng
            nghiệp, mở Tài khoản và thành viên.
          </p>
          {!d.member ? (
            <>
              <p>
                Đăng ký quản trị viên trước. Đặt mật khẩu riêng cho máy mới. Có
                thể khóa máy trong danh sách thành viên qua mã máy.
              </p>
              <div className="hyPairs">
                <label>
                  Mật khẩu từ 10 ký tự
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => pass(e.target.value)}
                  />
                </label>
                <label>
                  Nhập lại mật khẩu
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={repeat}
                    onChange={(e) => again(e.target.value)}
                  />
                </label>
              </div>
              <button
                className="btn primary"
                disabled={
                  busy ||
                  password.length < 10 ||
                  password.length > 256 ||
                  password !== repeat
                }
                onClick={() =>
                  run(async () => {
                    const r = await account("prepareDirect", { password });
                    showPrepared(r.device);
                    pass("");
                    again("");
                  }, "Đã cấp quyền ghép trực tiếp trong 24 giờ.")
                }
              >
                Cho phép ghép qua VPS
              </button>
              {prepared && (
                <p role="status">
                  Trên laptop, chọn Trực tiếp với VPS → Kiểm tra VPS → Kho chính
                  · {prepared}. Nhập mật khẩu máy vừa đặt. Quyền ghép dùng một
                  lần trong 24 giờ. Có thể khóa mã may-{prepared} trong Tài
                  khoản.
                </p>
              )}
            </>
          ) : (
            <p>Dùng mật khẩu tài khoản của bạn khi mở tệp trên máy mới.</p>
          )}
          <button
            className="btn"
            disabled={
              busy ||
              (!d.member && (password.length < 10 || password !== repeat))
            }
            onClick={() =>
              run(
                pair,
                "Đã tải tệp kết nối. Giữ tệp và mật khẩu ở hai nơi riêng.",
              )
            }
          >
            <Download />
            Tạo tệp kết nối
          </button>
        </>
      )}
    </>
  );
}
type Row = { path: string; status: string; bytes: number; shared?: boolean };
type TextFile = { path: string; text: string };
function WebDevices({ data }: Shared) {
  const [code, set] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    if (!code) return;
    const t = setTimeout(() => set(""), 120000);
    return () => clearTimeout(t);
  }, [code]);
  return (
    <>
      <h3>Thiết bị Windows</h3>
      <p>
        Dùng trực tiếp trên web với Oracle VPS. Khi cần giao việc cho CLI hoặc
        đọc tệp trên Windows, tải gói dưới đây, giải nén rồi mở
        Finora-Windows.cmd trên máy tin cậy có Node.js 24.
      </p>
      <button
        className="btn"
        disabled={busy}
        onClick={async () => {
          wait(true);
          try {
            await downloadWindows();
          } catch (e) {
            fail((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <Download />
        Tải gói Windows
      </button>
      <p>
        Chọn Giữ kết nối trên máy này khi ghép để chỉ ghép một lần. Hub sẽ tự mở
        cùng Windows và đồng bộ liên tục. Mở Hub trên máy đích để cấp quyền thư mục riêng cho từng dự án. Thu
        hồi trong Tài khoản và thành viên → Bảo mật.
      </p>
      <button
        disabled={busy}
        className="btn"
        onClick={async () => {
          wait(true);
          fail("");
          try {
            const v = await remote("pairWindows");
            set(v.code);
          } catch (e) {
            fail((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        {code ? "Tạo mã khác" : "Tạo mã ghép Windows"}
      </button>
      {code && (
        <div className="hyBox">
          <b>{code}</b>
          <button
            className="btn"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(code);
                fail("Đã sao chép mã.");
              } catch {
                fail("Chọn mã và nhấn Ctrl+C để sao chép.");
              }
            }}
          >
            Sao chép
          </button>
          <p>
            Mã dùng một lần trong 2 phút. Chỉ nhập mã vào ứng dụng trên máy của
            bạn.
          </p>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {data.devices
        .filter((x) => x.id !== data.local.device)
        .map((d) => (
          <div className="hyBox" key={d.id}>
            <b>{d.name}</b> ·{" "}
            {Date.now() - d.at < 35000 ? "Đang kết nối" : "Ngoại tuyến"} ·{" "}
            {d.projects.length} dự án
            {deviceSync(d.mirror, data.local.id) && (
              <small>{deviceSync(d.mirror, data.local.id)}</small>
            )}
          </div>
        ))}
    </>
  );
}
type Diff = { rows: Row[]; ticket: string; skipped: number; clipped: boolean };
const tags: Record<string, string> = {
  same: "Giống nhau",
  diff: "Khác nhau",
  local: "Chỉ trên máy",
  cloud: "Chỉ trên VPS",
};
function Files({
  api,
  data,
  busy,
  run,
  open,
  nav,
}: Shared & { open: (k: string) => void; nav: (id: string) => void }) {
  const [view, set] = useState<Diff>(),
    [selected, pick] = useState<string[]>([]),
    [filter, query] = useState(""),
    [auto, toggle] = useState(false),
    [fresh, include] = useState(false),
    [confirm, ask] = useState(""),
    [preview, show] = useState<{
      path: string;
      local?: string;
      cloud?: string;
    }>();
  const d = data.local;
  const localFiles = useRef(new Map<string, string>()),
    cloudFiles = useRef(new Map<string, string>());
  async function compare() {
    let v: Diff;
    if (hosted) {
      const snap = await api("download");
      const cloud = new Map<string, string>(
        snap.files.map((f: TextFile) => [f.path, f.text]),
      );
      cloudFiles.current = cloud;
      const local = localFiles.current;
      v = {
        ticket: snap.revision,
        skipped: 0,
        clipped: false,
        rows: [...new Set([...local.keys(), ...cloud.keys()])]
          .sort()
          .map((path) => ({
            path,
            bytes: new Blob([local.get(path) ?? cloud.get(path) ?? ""]).size,
            status: !local.has(path)
              ? "cloud"
              : !cloud.has(path)
                ? "local"
                : local.get(path) === cloud.get(path)
                  ? "same"
                  : "diff",
          })),
      };
    } else v = await api("compare");
    set(v);
    pick([]);
    ask("");
    show(undefined);
    toggle(false);
    return v;
  }
  // Start from the files already shared, or from everything on first use.
  async function setup() {
    const v = await compare();
    const on = !!d.mirror;
    pick(v.rows.filter((f) => !on || f.shared).map((f) => f.path));
    include(!!d.mirror?.fresh);
    ask("mirrorOn");
  }
  async function selectFiles(files: File[]) {
    if (!files.length) return;
    if (
      files.length > 600 ||
      files.some((f) => f.size > 400000) ||
      files.reduce((n, f) => n + f.size, 0) > 3000000
    )
      throw Error("Chọn tối đa 600 tệp, 400 KB mỗi tệp và 3 MB tổng cộng.");
    const next = new Map<string, string>();
    for (const file of files) {
      const path =
        file.webkitRelativePath?.split("/").slice(1).join("/") || file.name;
      if (next.has(path)) throw Error("Có tệp trùng tên.");
      next.set(path, await file.text());
    }
    localFiles.current = next;
    set(undefined);
    pick([]);
    ask("");
    await compare();
  }
  async function applyWeb() {
    if (!view) return;
    if (confirm === "pullFiles") {
      const path = selected[0],
        a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([cloudFiles.current.get(path)!], { type: "text/plain" }),
      );
      a.download = path.split("/").at(-1)!;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } else {
      await api("upload", {
        base: view.ticket,
        confirm: true,
        files:
          confirm === "pushFiles"
            ? selected.map((path) => ({
                path,
                text: localFiles.current.get(path),
              }))
            : [],
        remove: confirm === "removeFiles" ? selected : [],
      });
    }
    await compare();
  }
  const list =
    view?.rows.filter((f) =>
      f.path.toLowerCase().includes(filter.toLowerCase()),
    ) || [];
  const subset = view?.rows.filter((f) => selected.includes(f.path)) || [];
  const differ = subset.filter((f) => f.status === "diff").length;
  const operations = [
    ...(hosted
      ? []
      : ([["mirrorOn", "Đồng bộ hai chiều", FolderSync]] as const)),
    ["pushFiles", "Đẩy lên VPS", ArrowUpFromLine],
    ["pullFiles", hosted ? "Tải về máy" : "Áp dụng về máy", ArrowDownToLine],
    ["removeFiles", "Gỡ khỏi VPS", Trash2],
  ] as const;
  return (
    <>
      <div className="hyTitle">
        <h3>Tệp dự án</h3>
        <button
          disabled={busy || data.offline}
          className="btn"
          onClick={() => run(compare)}
        >
          <RefreshCw />
          {view ? "So sánh lại" : "So sánh tệp"}
        </button>
      </div>
      <p>
        {hosted
          ? localFiles.current.size + " tệp đã chọn"
          : d.folder || "Chưa gắn thư mục."}{" "}
        ·{" "}
        {data.offline
          ? "Chưa tải được tệp VPS"
          : data.files.length + " tệp trên VPS"}
      </p>
      {hosted ? (
        <div className="hyPairs">
          {[false, true].map((folder) => (
            <label key={String(folder)} className="hyFileChoice">
              {folder ? <FolderOpen /> : <Upload />}
              {folder ? "Chọn thư mục" : "Chọn tệp trên máy"}
              <input
                disabled={busy}
                type="file"
                multiple
                {...(folder ? { webkitdirectory: "" } : {})}
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  e.target.value = "";
                  void run(() => selectFiles(files));
                }}
              />
            </label>
          ))}
        </div>
      ) : (
        !d.folder && (
          <button className="btn" onClick={() => open("bind")}>
            <FolderOpen />
            Gắn thư mục
          </button>
        )
      )}
      {(hosted || view || !d.mirror) && (
        <p>
          Chỉ chọn mã nguồn và văn bản được phép gửi cho AI. Tệp ẩn, liên kết và
          một số mẫu khóa bị loại. Tối đa 400 KB mỗi tệp và 3 MB tổng cộng. Kiểm
          tra bí mật trước khi gửi.
        </p>
      )}
      {!hosted && d.mirror && (
        <MirrorPanel
          mirror={d.mirror}
          busy={busy}
          offline={data.offline}
          api={api}
          run={run}
          edit={() => void run(setup)}
        />
      )}
      {!hosted && d.folder && !d.mirror && !view && (
        <section className="hyBox mirror" aria-label="Đồng bộ hai chiều">
          <h4>
            <FolderSync />
            Đồng bộ hai chiều
          </h4>
          <p>
            Giữ thư mục này khớp với VPS và các máy khác. Hub không ghi đè khi
            hai bên cùng sửa và không xóa tệp trên máy.
          </p>
          <button
            className="btn primary"
            disabled={busy || data.offline}
            onClick={() => run(setup)}
          >
            Thiết lập đồng bộ
          </button>
        </section>
      )}
      {hosted && (
        <section className="hyBox mirror" aria-label="Đồng bộ hai chiều">
          <h4>
            <FolderSync />
            Đồng bộ với máy Windows
          </h4>
          {data.devices
            .filter((x) => deviceSync(x.mirror, d.id))
            .map((x) => (
              <p key={x.id}>
                <b>{x.name}</b> · {deviceSync(x.mirror, d.id)}
                {Date.now() - x.at < 35000 ? "" : " · Ngoại tuyến"}
              </p>
            ))}
          {!data.devices.some((x) => deviceSync(x.mirror, d.id)) && (
            <p>
              Trình duyệt không tự đọc được thư mục trên máy. Mở Hub Windows
              trên máy đó, vào Đồng bộ tệp rồi chọn Thiết lập đồng bộ.
            </p>
          )}
          <button className="btn" onClick={() => nav("devices")}>
            <Monitor />
            Mở Thiết bị
          </button>
        </section>
      )}
      {d.auto.length > 0 && (
        <div className="hyBox">
          <b>Tự đẩy {d.auto.length} tệp trước mỗi lượt VPS</b>
          <p>
            {d.auto.slice(0, 4).join(" · ")}
            {d.auto.length > 4 ? "…" : ""}
          </p>
          <button
            className="btn"
            onClick={() =>
              run(() => api("configure", { auto: false }), "Đã tắt tự đẩy.")
            }
          >
            Tắt tự đẩy
          </button>
        </div>
      )}
      {!data.offline && view && (
        <>
          <input
            aria-label="Lọc tệp"
            placeholder="Lọc theo đường dẫn"
            value={filter}
            onChange={(e) => query(e.target.value)}
          />
          <small>
            {list.length} kết quả · Bỏ qua {view.skipped} tệp
            {view.clipped
              ? " · Danh sách đã giới hạn, nên chọn thư mục nhỏ hơn"
              : ""}
          </small>
          <div className="hyFiles">
            {list.map((f) => (
              <div key={f.path}>
                <input
                  type="checkbox"
                  aria-label={"Chọn " + f.path}
                  checked={selected.includes(f.path)}
                  onChange={(e) => {
                    ask("");
                    pick(
                      e.target.checked
                        ? [...selected, f.path]
                        : selected.filter((p) => p !== f.path),
                    );
                  }}
                />
                <button
                  className="hyFile"
                  onClick={() =>
                    run(async () =>
                      show({
                        path: f.path,
                        ...(hosted
                          ? {
                              local: localFiles.current.get(f.path),
                              cloud: cloudFiles.current.get(f.path),
                            }
                          : await api("previewFile", {
                              ticket: view.ticket,
                              path: f.path,
                            })),
                      }),
                    )
                  }
                >
                  {f.path}
                  <small>{(f.bytes / 1024).toFixed(1)} KB</small>
                </button>
                <small>{tags[f.status]}</small>
              </div>
            ))}
            {!list.length && <p>Không có tệp phù hợp.</p>}
          </div>
          {preview && (
            <div className="hyBox">
              <div className="hyTitle">
                <b>{preview.path}</b>
                <button className="hyLink" onClick={() => show(undefined)}>
                  Đóng bản xem
                </button>
              </div>
              <div className="hyPairs">
                {[
                  ["Máy này", preview.local],
                  ["Oracle VPS", preview.cloud],
                ].map(([label, v]) => (
                  <div key={label}>
                    <small>{label}</small>
                    <pre>{v ?? "Chưa có tệp"}</pre>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="hyLine">
            <b>{selected.length} đã chọn</b>
            <button
              className="hyLink"
              onClick={() => {
                pick([]);
                ask("");
              }}
            >
              Bỏ chọn
            </button>
          </div>
          <div className="hyLine">
            {operations.map(([key, label, I]) => (
              <button
                key={key}
                className="btn"
                disabled={
                  busy ||
                  !selected.length ||
                  (key === "mirrorOn" && !d.folder) ||
                  (key === "pushFiles" &&
                    subset.some((f) => f.status === "cloud")) ||
                  (["pullFiles", "removeFiles"].includes(key) &&
                    subset.some((f) => f.status === "local")) ||
                  (key === "pullFiles" &&
                    (hosted ? selected.length !== 1 : !d.folder))
                }
                onClick={() => ask(key)}
              >
                <I />
                {label}
              </button>
            ))}
          </div>
          {confirm && (
            <div className="hyBox">
              <b>
                {operations.find((o) => o[0] === confirm)?.[1]} ·{" "}
                {selected.length} tệp
              </b>
              <p className="mirrorPaths">{selected.join(" · ")}</p>
              {confirm === "mirrorOn" && (
                <Switch value={fresh} change={include}>
                  Gồm cả tệp mới tạo sau này trên máy hoặc VPS
                </Switch>
              )}
              {!hosted && confirm === "pushFiles" && !d.mirror && (
                <Switch value={auto} change={toggle}>
                  Tự đẩy đúng các tệp này trước mỗi lượt chạy trên VPS
                </Switch>
              )}
              <p>
                {confirm === "mirrorOn"
                  ? "Khi chỉ một bên đổi, Hub tự chép sang bên kia và lưu bản cũ trên máy này. Khi hai bên cùng đổi hoặc có tệp bị xóa, Hub chờ bạn chọn. Nội dung trên VPS có thể được gửi đến các AI đã chọn." +
                    (differ
                      ? " " + differ + " tệp đang khác nhau sẽ chờ bạn chọn bản."
                      : "")
                  : confirm === "removeFiles"
                  ? "Xóa bản VPS đã chọn. Tệp trên máy giữ nguyên."
                  : confirm === "pullFiles"
                    ? hosted
                      ? "Trình duyệt sẽ tải xuống một bản sao."
                      : "Tạo bản sao cục bộ rồi ghi vào thư mục đã gắn. Tệp đã đổi từ lúc so sánh sẽ bị chặn."
                    : "Nội dung đã chọn sẽ thay thế bản trên VPS và có thể được gửi đến các AI đã chọn."}
              </p>
              <div className="hyLine">
                <button
                  className="btn primary"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      if (hosted) return applyWeb();
                      await api(confirm, {
                        paths: selected,
                        ticket: view.ticket,
                        confirm: true,
                        auto,
                        fresh,
                      });
                      if (confirm === "mirrorOn") set(undefined);
                      else await compare();
                    }, confirm === "mirrorOn" ? "Đã bật đồng bộ hai chiều." : "Đã cập nhật các tệp đã chọn.")
                  }
                >
                  Xác nhận
                </button>
                <button className="btn" onClick={() => ask("")}>
                  Hủy
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
function Team({ notes, busy, run, api }: Shared & { notes: Note[] }) {
  const [items, set] = useState<Message[]>([]),
    [email, type] = useState(""),
    [ref, select] = useState(""),
    [confirm, ask] = useState(false);
  const load = async () => set((await api("teamList")).items);
  useEffect(() => {
    void run(load);
  }, []);
  const approved = notes.filter((n) => n.status === "accepted");
  return (
    <>
      <h3>Chia sẻ kiến thức</h3>
      <p>
        Chỉ gửi nội dung ghi chú đã duyệt và tên dự án. Người nhận có thể đưa
        bản sao vào hàng chờ duyệt. Gỡ chia sẻ không xóa bản đã nhập.
      </p>
      <label>
        Ghi chú của dự án
        <select
          value={ref}
          onChange={(e) => {
            select(e.target.value);
            ask(false);
          }}
        >
          <option value="">Chọn ghi chú đã duyệt</option>
          {approved.map((n) => (
            <option key={n.id} value={n.id}>
              {n.text.slice(0, 70)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Email thành viên
        <input
          type="email"
          value={email}
          onChange={(e) => {
            type(e.target.value);
            ask(false);
          }}
          placeholder="ten@congty.vn"
        />
      </label>
      {confirm && <p>{approved.find((n) => n.id === ref)?.text}</p>}
      <button
        disabled={!ref || !email || busy}
        className="btn primary"
        onClick={() =>
          confirm
            ? run(async () => {
                await api("teamSend", { ref, email });
                ask(false);
                type("");
                await load();
              }, "Đã gửi ghi chú.")
            : ask(true)
        }
      >
        {confirm ? "Xác nhận gửi" : "Xem trước"}
      </button>
      <div className="hyTitle">
        <h4>Đã nhận và đã gửi</h4>
        <button className="btn" disabled={busy} onClick={() => run(load)}>
          <RefreshCw />
          Làm mới
        </button>
      </div>
      {items.map((m) => (
        <div key={m.id} className="hyBox">
          <small>
            {m.sent ? "Đến" : "Từ"} {m.email} · {time(m.at)} · {m.project}
          </small>
          <p>{m.text}</p>
          <div className="hyLine">
            {!m.sent && (
              <button
                className="btn"
                disabled={busy}
                onClick={() =>
                  run(
                    () => api("teamImport", { id: m.id }),
                    "Đã thêm vào hàng chờ duyệt của dự án này.",
                  )
                }
              >
                Đưa vào dự án
              </button>
            )}
            <button
              disabled={busy}
              className="hyLink"
              onClick={() =>
                run(async () => {
                  await api("teamDelete", { id: m.id });
                  await load();
                })
              }
            >
              Gỡ chia sẻ
            </button>
          </div>
        </div>
      ))}
    </>
  );
}
export function Hybrid({
  project,
  api,
  notes,
  initial,
  open,
  done,
}: {
  project: string;
  api: Api;
  notes: Note[];
  initial: string;
  open: (k: string) => void;
  done: () => void;
}) {
  const [data, set] = useState<Snapshot>(),
    [tab, select] = useState(initial.split("/")[0] || "project"),
    [preferred, prefer] = useState<string | undefined>(initial.split("/")[1]),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [message, say] = useState(""),
    [result, show] = useState<{ id: string; text: string }>(),
    revision = useRef(0);
  const load = async () => {
    const n = ++revision.current;
    const snapshot = await api("state");
    if (n === revision.current) set(snapshot);
  };
  const nav = (id: string, agent?: string) => {
    prefer(agent);
    fail("");
    say("");
    show(undefined);
    select(id);
  };
  const run: Run = async (job, notice = "") => {
    revision.current++;
    wait(true);
    fail("");
    say("");
    try {
      await job();
      say(notice);
      await load();
      done();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  };
  useEffect(() => {
    void run(async () => {});
  }, [project]);
  useEffect(() => {
    if (!data || busy) return;
    const poll =
      data.profiles.some((x) => x.state === "pending") ||
      data.cli.some((x) => x.message === "Đang cài…") ||
      tab === "history" ||
      tab === "devices" ||
      (tab === "files" && !!data.local.mirror) ||
      data.offline ||
      data.noPeers;
    if (!poll) return;
    let pending = false;
    const t = setInterval(
      async () => {
        if (document.hidden || pending) return;
        pending = true;
        try {
          await load();
        } catch (e) {
          fail((e as Error).message);
        } finally {
          pending = false;
        }
      },
      data.offline || data.noPeers || ["devices", "files"].includes(tab)
        ? 8000
        : 2400,
    );
    return () => clearInterval(t);
  }, [tab, data, busy]);
  const shared = data ? { api, data, run, busy } : null;
  return (
    <div className="hyRoot">
      <select
        className="hyMobileNav"
        aria-label="Mục Hybrid"
        disabled={busy}
        value={tab}
        onChange={(e) =>
          e.target.value === "new" ? open("project") : nav(e.target.value)
        }
      >
        {navigation.map(([k, t]) => (
          <option
            key={k}
            value={k}
            disabled={
              data?.offline && ["accounts", "team", "history"].includes(k)
            }
          >
            {t}
          </option>
        ))}
        <option value="new">＋ Tạo dự án</option>
      </select>
      <div className="hyNav">
        <div className="hyProject">
          <FolderOpen />
          <strong>{project}</strong>
        </div>
        {navigation.map(([id, title, I]) => (
          <button
            key={id}
            disabled={
              busy ||
              (data?.offline && ["accounts", "team", "history"].includes(id))
            }
            aria-pressed={tab === id}
            onClick={() => nav(id)}
          >
            <I />
            {title}
          </button>
        ))}
        <button onClick={() => open("project")}>
          <Plus />
          Tạo dự án
        </button>
      </div>
      <div className="hyMain">
        <div className="hyTop">
          <b>
            <ShieldCheck />
            Kho riêng · {project}
          </b>
          <button
            className="hyLink"
            aria-label="Làm mới Hybrid"
            disabled={busy}
            onClick={() => run(async () => {})}
          >
            <RefreshCw className={busy ? "spin" : ""} />
          </button>
        </div>
        {data?.offline && (
          <div role="alert">
            Chưa kết nối được Oracle. Bấm Làm mới Hybrid khi có mạng.
          </div>
        )}
        {data?.noPeers && !data.offline && (
          <div role="alert">
            Chưa lấy được danh sách thiết bị. Hãy làm mới Hybrid.
          </div>
        )}
        {error && <div role="alert">{error}</div>}
        {message && <div role="status">{message}</div>}
        <div className="hyBody" key={tab}>
          {tab === "infra" && <InfraPanel />}
          {!shared && !error && tab !== "infra" && <p>Đang kết nối Oracle…</p>}
          {shared && tab === "project" && (
            <Project {...shared} nav={nav} open={open} />
          )}
          {shared && !data?.offline && tab === "accounts" && (
            <AgentForm {...shared} preferred={preferred} />
          )}
          {shared &&
            tab === "devices" &&
            (hosted ? (
              <WebDevices {...shared} />
            ) : (
              <Devices {...shared} open={open} />
            ))}
          {shared && tab === "files" && <Files {...shared} open={open} nav={nav} />}
          {shared && !data?.offline && tab === "team" && (
            <Team {...shared} notes={notes} />
          )}
          {data && !data.offline && tab === "history" && (
            <>
              <h3>Hoạt động VPS</h3>
              <p>
                Hiển thị các bước đang chạy và kết quả gần đây. Khi VPS đã nhận
                kế hoạch, các bước tiếp tục chạy dù đóng máy. Giữ Hub mở trong
                lúc lập kế hoạch hoặc chờ duyệt.
              </p>
              {!data.jobs.length && (
                <p>Chưa có lượt chạy trên VPS cho dự án này.</p>
              )}
              {data.jobs.map((j) => (
                <div className="hyBox" key={j.id}>
                  <div className="hyTitle">
                    <Agent id={j.agent} />
                    <small>{time(j.at)}</small>
                  </div>
                  <p>
                    {j.error ||
                      (j.status === "done" &&
                        "Hoàn tất · " +
                          j.used +
                          (j.changed !== undefined
                            ? " · " + j.changed + " tệp thay đổi"
                            : "")) ||
                      j.step}
                  </p>
                  <div className="hyLine">
                    <button
                      className="btn"
                      disabled={busy}
                      aria-expanded={result?.id === j.id}
                      onClick={() =>
                        result?.id === j.id
                          ? show(undefined)
                          : run(async () => {
                              const v = await api("poll", { job: j.id });
                              show({
                                id: j.id,
                                text:
                                  [
                                    ...(v.outputs || []).map(
                                      (x: { used: string; text: string }) =>
                                        x.used + "\n" + x.text,
                                    ),
                                    v.error || v.partial,
                                  ]
                                    .filter(Boolean)
                                    .join("\n\n") || v.step,
                              });
                            })
                      }
                    >
                      {result?.id === j.id ? "Ẩn kết quả" : "Xem kết quả"}
                    </button>
                    {j.status === "running" && (
                      <button
                        className="btn"
                        disabled={busy}
                        onClick={() => run(() => api("stop", { job: j.id }))}
                      >
                        Dừng
                      </button>
                    )}
                  </div>
                  {result?.id === j.id && (
                    <pre tabIndex={0} aria-label="Kết quả VPS">
                      {result.text}
                    </pre>
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
