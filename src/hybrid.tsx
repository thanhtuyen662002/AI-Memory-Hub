import { useEffect, useState, type ReactNode } from "react";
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
import { logo, type Id } from "./catalog";
import { request as account } from "./accounts";
type Api = (action: string, args?: Record<string, unknown>) => Promise<any>;
type Profile = {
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
  limits?: { name: string; remaining: number; reset: number }[];
};
type Dev = { id: string; name: string; at: number; projects: string[] };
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
type Snapshot = {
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
    auto: string[];
    allow: boolean;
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
] as const;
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
function AgentForm({ data, api, run, busy }: Shared) {
  const [adding, add] = useState(!data.profiles.length),
    [agent, select] = useState("codex"),
    [method, auth] = useState("device"),
    [name, label] = useState(""),
    [key, secret] = useState(""),
    [code, enter] = useState(""),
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
          onClick={() => {
            add(!adding);
            secret("");
          }}
        >
          {adding ? (
            "Đóng biểu mẫu"
          ) : (
            <>
              <Plus />
              Thêm
            </>
          )}
        </button>
      </div>
      <p>
        Mỗi hồ sơ thuộc riêng bạn. Các máy đã ghép dùng cùng danh sách. Đặt bí
        danh để phân biệt tài khoản công việc và cá nhân.
      </p>
      {adding && (
        <form
          className="hyBox"
          onSubmit={(e) => {
            e.preventDefault();
            if (busy) return;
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
                onChange={(e) => {
                  select(e.target.value);
                  auth(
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
                onChange={(e) => label(e.target.value)}
                required
                maxLength={45}
                placeholder="Ví dụ · Công việc"
              />
            </label>
          </div>
          {support && (
            <div className="hySeg">
              {[
                ["device", "Đăng nhập trình duyệt"],
                ["api", "Khóa API"],
              ].map(([k, t]) => (
                <button
                  type="button"
                  aria-pressed={k === method}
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
          {method === "api" ? (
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
              CLI chính thức trên Oracle giữ phiên của bạn. Hub sẽ hiển thị liên
              kết xác nhận. Chỉ nhập mật khẩu trên trang của nhà cung cấp.
            </p>
          )}
          <button className="btn primary" disabled={busy || !name.trim()}>
            {method === "device" ? "Bắt đầu đăng nhập" : "Xác minh và lưu"}
            <ArrowRight />
          </button>
        </form>
      )}
      {data.profiles.map((p) => (
        <div className="hyProfile" key={p.id}>
          <div className="hyTitle">
            <Agent id={p.agent} />
            <span className={"hyPill " + p.state}>
              {p.state === "ready"
                ? "Sẵn sàng"
                : p.state === "pending"
                  ? "Đang xác nhận"
                  : "Lỗi đăng nhập"}
            </span>
          </div>
          <b>{p.name}</b> ·{" "}
          {p.method === "device" ? "Trình duyệt" : "API cá nhân"}
          {p.issue && <p>{p.issue}</p>}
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
                      value={code}
                      onChange={(e) => enter(e.target.value)}
                    />
                  </label>
                  <button
                    className="btn"
                    disabled={!code || busy}
                    onClick={() =>
                      run(async () => {
                        await api("finishLogin", { id: p.id, code });
                        enter("");
                      })
                    }
                  >
                    Hoàn tất đăng nhập
                  </button>
                </>
              )}
            </div>
          )}
          {p.state === "ready" && p.method === "device" && (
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
                    "Đã gỡ hồ sơ và lựa chọn liên quan trên VPS.",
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
}: { nav: (t: string) => void; open: (t: string) => void } & Shared) {
  const d = data.local;
  const devices = data.devices.filter(
    (x) =>
      x.id !== d.device &&
      x.projects.includes(d.id) &&
      Date.now() - x.at < 35000,
  );
  const ready = data.profiles.filter((p) => p.state === "ready");
  function activate(target: string) {
    void run(
      () => api("configure", { ...d, auto: !!d.auto.length, target }),
      "Đã đổi nơi chạy cho dự án này.",
    );
  }
  const buttons = [
    ["local", "Máy này", d.name],
    ["cloud", "Oracle VPS", data.files.length + " tệp"],
    ...devices.map((x) => [x.id, x.name, "Đang kết nối"]),
  ];
  return (
    <>
      <h3>Nơi thực hiện</h3>
      <p>
        Lựa chọn áp dụng cho cuộc trò chuyện mới và lượt tiếp theo của dự án
        trên máy này.
      </p>
      <div className="hyTargets">
        {buttons.map(([id, title, sub]) => (
          <button
            key={id}
            disabled={busy}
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
            Thư mục trên máy này
          </h4>
          <button className="btn" onClick={() => open("bind")}>
            {d.folder ? "Đổi quyền" : "Gắn thư mục"}
          </button>
        </div>
        <p>
          {d.folder ||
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
      <div className="hyTitle">
        <h3>AI cho bản VPS</h3>
        <button className="btn" onClick={() => nav("accounts")}>
          <Plus />
          Tài khoản
        </button>
      </div>
      <p>
        Chọn hồ sơ riêng cho từng AI. Khi hết hạn mức, bước chỉ đọc có thể tự
        chuyển yêu cầu và ngữ cảnh sang API khác đã chọn. API có thể phát sinh
        phí. Bước ghi tệp luôn dừng để tránh thực hiện hai lần.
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
                        api("route", { agent: id, primary: e.target.value }),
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
                    value={r?.backup || ""}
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
              <button className="hyLink" onClick={() => nav("accounts")}>
                Thêm hồ sơ <ChevronRight />
              </button>
            )}
          </div>
        );
      })}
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
    [allow, permit] = useState(d.allow),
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
            <Switch value={allow} change={permit}>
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
            run(
              () =>
                api("configure", { ...d, name, allow, auto: !!d.auto.length }),
              "Đã lưu quyền máy.",
            )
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
            <b>{v.name}</b>
            <small>
              {Date.now() - v.at > 35000
                ? "Ngoại tuyến"
                : v.projects.includes(d.id)
                  ? "Nhận việc từ dự án này"
                  : "Chưa cấp dự án này"}
            </small>
          </div>
        ))}
      <h4>Ghép máy Windows khác</h4>
      <p>
        Mở Open-Hub.vbs trên máy mới và chọn tệp kết nối. Gói này cho phép đăng
        nhập vào chính kho của bạn. Chỉ dùng cho máy cá nhân. Để mời đồng
        nghiệp, mở Tài khoản và thành viên.
      </p>
      {!d.member ? (
        <>
          <p>
            Đăng ký quản trị viên trước. Đặt mật khẩu riêng cho máy mới. Có thể
            khóa máy trong danh sách thành viên qua mã máy.
          </p>
          <div className="hyPairs">
            <label>
              Mật khẩu từ 14 ký tự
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
        </>
      ) : (
        <p>Dùng mật khẩu tài khoản của bạn khi mở tệp trên máy mới.</p>
      )}
      <button
        className="btn"
        disabled={
          busy || (!d.member && (password.length < 14 || password !== repeat))
        }
        onClick={() =>
          run(pair, "Đã tải tệp kết nối. Giữ tệp và mật khẩu ở hai nơi riêng.")
        }
      >
        <Download />
        Tạo tệp kết nối
      </button>
    </>
  );
}
type Row = { path: string; status: string; bytes: number };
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
}: Shared & { open: (k: string) => void }) {
  const [view, set] = useState<Diff>(),
    [selected, pick] = useState<string[]>([]),
    [filter, query] = useState(""),
    [auto, toggle] = useState(false),
    [confirm, ask] = useState(""),
    [preview, show] = useState<{
      path: string;
      local?: string;
      cloud?: string;
    }>();
  const d = data.local;
  async function compare() {
    const v = await api("compare");
    set(v);
    pick([]);
    ask("");
    show(undefined);
    toggle(false);
  }
  const list =
    view?.rows.filter((f) =>
      f.path.toLowerCase().includes(filter.toLowerCase()),
    ) || [];
  const subset = view?.rows.filter((f) => selected.includes(f.path)) || [];
  const operations = [
    ["pushFiles", "Đẩy lên VPS", ArrowUpFromLine],
    ["pullFiles", "Áp dụng về máy", ArrowDownToLine],
    ["removeFiles", "Gỡ khỏi VPS", Trash2],
  ] as const;
  return (
    <>
      <div className="hyTitle">
        <h3>Tệp dự án</h3>
        <button disabled={busy} className="btn" onClick={() => run(compare)}>
          <RefreshCw />
          {view ? "So sánh lại" : "So sánh tệp"}
        </button>
      </div>
      <p>
        {d.folder || "Chưa gắn thư mục."} · {data.files.length} tệp trên VPS
      </p>
      {!d.folder && (
        <button className="btn" onClick={() => open("bind")}>
          <FolderOpen />
          Gắn thư mục
        </button>
      )}
      <p>
        Chỉ chọn mã nguồn và văn bản được phép gửi cho AI. Tệp ẩn, liên kết và
        một số mẫu khóa bị loại. Tối đa 400 KB mỗi tệp và 3 MB tổng cộng. Kiểm
        tra bí mật trước khi gửi.
      </p>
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
              run(
                () => api("configure", { ...d, auto: false }),
                "Đã tắt tự đẩy.",
              )
            }
          >
            Tắt tự đẩy
          </button>
        </div>
      )}
      {view && (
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
                        ...(await api("previewFile", {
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
                  (key === "pushFiles" &&
                    subset.some((f) => f.status === "cloud")) ||
                  (key !== "pushFiles" &&
                    subset.some((f) => f.status === "local")) ||
                  (key === "pullFiles" && !d.folder)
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
              <p>{selected.join(" · ")}</p>
              {confirm === "pushFiles" && (
                <Switch value={auto} change={toggle}>
                  Tự đẩy đúng các tệp này trước mỗi lượt chạy trên VPS
                </Switch>
              )}
              <p>
                {confirm === "removeFiles"
                  ? "Xóa bản VPS đã chọn. Tệp trên máy giữ nguyên."
                  : confirm === "pullFiles"
                    ? "Tạo bản sao cục bộ rồi ghi vào thư mục đã gắn. Tệp đã đổi từ lúc so sánh sẽ bị chặn."
                    : "Nội dung đã chọn sẽ thay thế bản trên VPS và có thể được gửi đến các AI đã chọn."}
              </p>
              <div className="hyLine">
                <button
                  className="btn primary"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api(confirm, {
                        paths: selected,
                        ticket: view.ticket,
                        confirm: true,
                        auto,
                      });
                      await compare();
                    }, "Đã cập nhật các tệp đã chọn.")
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
    [tab, select] = useState(initial || "project"),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [message, say] = useState(""),
    [result, show] = useState("");
  const load = async () => set(await api("state"));
  const nav = (id: string) => {
    fail("");
    say("");
    show("");
    select(id);
  };
  const run: Run = async (job, notice = "") => {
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
      tab === "history";
    if (!poll) return;
    const t = setInterval(() => {
      if (!document.hidden) load().catch(() => {});
    }, 2400);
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
          <option key={k} value={k}>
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
            disabled={busy}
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
        {error && <div role="alert">{error}</div>}
        {message && <div role="status">{message}</div>}
        <div className="hyBody" key={tab}>
          {!shared && !error && <p>Đang kết nối Oracle…</p>}
          {shared && tab === "project" && (
            <Project {...shared} nav={nav} open={open} />
          )}
          {shared && tab === "accounts" && <AgentForm {...shared} />}
          {shared && tab === "devices" && <Devices {...shared} open={open} />}
          {shared && tab === "files" && <Files {...shared} open={open} />}
          {shared && tab === "team" && <Team {...shared} notes={notes} />}
          {data && tab === "history" && (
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
                      onClick={() =>
                        run(async () => {
                          const v = await api("poll", { job: j.id });
                          show(
                            [
                              ...(v.outputs || []).map(
                                (x: { used: string; text: string }) =>
                                  x.used + "\n" + x.text,
                              ),
                              v.error || v.partial,
                            ]
                              .filter(Boolean)
                              .join("\n\n") || v.step,
                          );
                        })
                      }
                    >
                      Xem kết quả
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
                </div>
              ))}
              {result && <pre>{result}</pre>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
