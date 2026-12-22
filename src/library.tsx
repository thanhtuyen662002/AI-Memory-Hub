import { useState, useEffect, useRef } from "react";
import {
  Check,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  FolderOpen,
  Network,
  Waypoints,
  Laptop,
  BookOpen,
  Globe2,
  Layers,
  Clock,
  LockKeyhole,
  MessageSquare,
  Search,
  GitBranch,
  Bookmark,
  RefreshCw,
  Monitor,
  CheckCircle2,
  Circle,
  FileUp,
} from "lucide-react";
import { logo, type Id } from "./catalog";
import "./library.css";
import { CliManager } from "./cli";
type Api = (op: string, v?: Record<string, unknown>) => Promise<any>;
type Props = {
  initial?: string;
  api: Api;
  project: string;
  folder: string;
  open: (key: string) => void;
  jump: (item: any) => void;
};
const names: Record<string, string> = {
  claudecode: "Claude Code",
  codex: "Codex",
  antigravity: "Antigravity",
  gemini: "Gemini",
  openai: "ChatGPT",
  claude: "Claude",
};
const web = ["gemini", "claude", "openai"];
type Source = {
  id: string;
  enabled: boolean;
  mode?: string;
  files: number;
  added: number;
  project: string;
  alias: string;
  processed: number;
  checked: number;
  busy: boolean;
  webAt: number;
  desktop: boolean;
  desktopAt: number;
  desktopStatus: string;
  downloads: boolean;
  issue: string;
};
type Settings = {
  sources: Source[];
  member?: boolean;
  loginStatus?: { id: string; text: string };
  installing?: boolean;
  aiInstalled: boolean;
  extension: string;
  gemini: boolean;
  model: string;
  startup: boolean;
  login: string;
};
const at = (n: number) =>
  new Date(n).toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
  });
function Icon({ id }: { id: string }) {
  return names[id] ? (
    <img width="23" height="23" alt="" src={logo(id as Id)} />
  ) : (
    <MessageSquare />
  );
}
function useRequest() {
  const [busy, wait] = useState(false),
    [notice, say] = useState(""),
    [error, warn] = useState("");
  async function run(f: () => Promise<void>, text = "") {
    wait(true);
    warn("");
    say("");
    try {
      await f();
      say(text);
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const alert = error ? (
    <p className="libErr" role="alert">
      {error}
    </p>
  ) : notice ? (
    <p role="status" className="libMsg">
      <Check />
      {notice}
    </p>
  ) : null;
  return {
    busy,
    run,
    alert,
    warn,
    reset() {
      warn("");
      say("");
    },
  };
}
export function Sources({ api, project, folder, open, initial = "" }: Props) {
  const [data, set] = useState<Settings>(),
    [key, choose] = useState(initial),
    [alias, identify] = useState("Chính"),
    [mode, select] = useState("new"),
    [browser, setBrowser] = useState("Edge"),
    [password, pass] = useState(""),
    [repeat, confirm] = useState(""),
    [token, secret] = useState(""),
    [model, name] = useState("");
  const { run, busy, alert, reset, warn } = useRequest();
  const request = (action: string, args = {}) =>
    api("settings", { action, ...args });
  const rev = useRef(0);
  const refresh = async () => {
    const n = ++rev.current;
    const value = await request("state");
    if (n === rev.current) set(value);
  };
  useEffect(() => {
    const poll = () => refresh().catch((e) => warn(e.message));
    poll();
    const t = setInterval(poll, 3500);
    return () => {
      clearInterval(t);
      rev.current++;
    };
  }, [project]);
  const action = (op: string, args = {}, msg = "Đã cập nhật") =>
    run(async () => {
      await request(op, args);
      await refresh();
    }, msg);
  const source = data?.sources.find((s) => s.id === key),
    online = web.includes(key);
  const card = (s: Source) => (
    <button
      key={s.id}
      className={s.id === key ? "here" : ""}
      disabled={busy}
      onClick={() => pick(s.id, s.alias)}
    >
      <Icon id={s.id} />
      <span>
        {names[s.id]}
        <small>
          {s.enabled
            ? s.busy
              ? "Đang quét…"
              : s.issue
                ? "Cần kiểm tra"
                : "Đang bật · " + s.added + " tin"
            : s.checked
              ? "Tạm dừng"
              : web.includes(s.id)
                ? "Web và bản xuất"
                : (s.files ?? 0) + " tệp phiên"}
        </small>
      </span>
      {s.enabled ? <CheckCircle2 className="positive" /> : <ChevronRight />}
    </button>
  );
  function pick(id: string, a?: string) {
    reset();
    choose(id);
    identify(a || "Chính");
    select("new");
    pass("");
    confirm("");
    secret("");
    name(data?.model || "");
  }
  return (
    <div className={"libGrid sources " + (key ? "picked" : "")}>
      <div className="libList">
        <h3>Ứng dụng trên máy</h3>
        {data?.sources.filter((s) => !web.includes(s.id)).map(card)}
        <h3>Desktop, web & bản xuất</h3>
        {data?.sources.filter((s) => web.includes(s.id)).map(card)}
        <h3>Thiết lập</h3>
        {(
          [
            ["browser", <Globe2 />, "Tiện ích trình duyệt"],
            ["tools", <Waypoints />, "Kết nối AI"],
            ["device", <Laptop />, "Máy & sao lưu"],
          ] as const
        ).map(([id, icon, title]) => (
          <button
            key={id}
            disabled={busy}
            className={key === id ? "here" : ""}
            onClick={() => pick(id)}
          >
            {icon}
            <span>{title}</span>
            <ChevronRight />
          </button>
        ))}
      </div>
      <div className="libDetail" key={key}>
        <button className="libBack" disabled={busy} onClick={() => pick("")}>
          <ArrowLeft />
          Tất cả nguồn
        </button>
        <div className="libOver">
          <FolderOpen />
          {project}
        </div>
        {alert}
        {!key && (
          <>
            <h3>Chọn nơi lấy hội thoại</h3>
            <p>
              Bật riêng từng nguồn để Hub tự cập nhật trên máy này. Trước khi
              bạn chọn, Hub chỉ đếm tệp phiên.
            </p>
            <div className="libSteps">
              <div>
                <Monitor />
                <span>
                  <b>Phiên trên Windows</b>Đọc văn bản từ nhật ký tương thích
                  mỗi 20 giây khi Hub chạy. Bạn chọn nhập cả lịch sử hay chỉ
                  phần mới.
                </span>
              </div>
              <div>
                <Globe2 />
                <span>
                  <b>Trò chuyện trên web</b>Cấp quyền một lần cho từng trang
                  trong tiện ích để lưu các cuộc trò chuyện bạn mở.
                </span>
              </div>
              <div>
                <FileUp />
                <span>
                  <b>Lịch sử ứng dụng desktop</b>Đặt tệp xuất vào thư mục theo
                  nguồn. Hub tự phát hiện tệp mới và bỏ qua tin đã nhập.
                </span>
              </div>
            </div>
            <p className="libHint">
              <LockKeyhole />
              Nội dung được mã hóa trước khi gửi đến Oracle. Chỉ cấp quyền cho
              các nguồn bạn muốn lưu.
            </p>
          </>
        )}
        {source && (
          <>
            <h3>
              <Icon id={key} />
              {names[key]}
            </h3>
            <p>
              {online
                ? "Sau khi bật nguồn, chọn cách nhận tin bên dưới. Thư mục nhận hỗ trợ JSON, JSONL đến 12 MB và ZIP có tối đa 128 MB dữ liệu hội thoại sau giải nén."
                : "Đã tìm thấy " +
                  (source.files ?? 0) +
                  " tệp phiên. Hub chỉ nhập văn bản người dùng và trợ lý từ tệp trên máy này. Các cuộc trò chuyện ở tài khoản khác dùng cùng thư mục cũng có thể được nhập."}
            </p>
            {source.issue && <p className="libErr">{source.issue}</p>}
            {source.checked > 0 && !source.enabled && (
              <p className="libHint">
                Đã dừng nhận tin từ nguồn này. Các nhánh đã sắp xếp và kiến thức
                đã duyệt vẫn được giữ. Để ngừng áp dụng, chọn Ngừng dùng trong
                cây kiến thức.
              </p>
            )}
            {(source.enabled || source.checked > 0) && (
              <div className="libStat">
                <b>
                  {source.enabled
                    ? source.busy
                      ? "Đang quét"
                      : "Đang bật"
                    : "Tạm dừng"}{" "}
                  · {source.project}
                </b>
                <span>
                  {source.mode === "new"
                    ? online
                      ? "Chỉ tệp xuất mới"
                      : "Chỉ tin mới từ khi bật"
                    : online
                      ? "Tất cả bản xuất trong thư mục nhận"
                      : "Lịch sử cũ và tin nhắn mới"}
                </span>
                <span>
                  {source.alias} · {source.added} tin mới đã nhập ·{" "}
                  {source.processed}/{source.files ?? 0} tệp
                </span>
                <span>
                  {source.checked
                    ? "Kiểm tra lúc " + at(source.checked)
                    : "Đang chờ kiểm tra"}
                </span>
                {online && (
                  <span>
                    {source.webAt
                      ? "Nhận từ web lúc " + at(source.webAt)
                      : "Chưa nhận tin từ tiện ích"}
                  </span>
                )}
              </div>
            )}
            {source.enabled ? (
              <div className="libActions">
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() =>
                    action(
                      "watch",
                      { id: key, mode: "off" },
                      "Đã tạm dừng. Lịch sử đã nhập vẫn được giữ.",
                    )
                  }
                >
                  Tạm dừng
                </button>
                <button
                  className="btn primary"
                  disabled={busy || source.busy}
                  onClick={() =>
                    action("scan", { id: key }, "Đã yêu cầu quét lại")
                  }
                >
                  <RefreshCw />
                  Quét ngay
                </button>
              </div>
            ) : (
              <>
                {source.project === project && (
                  <button
                    className="btn"
                    disabled={busy || source.busy}
                    onClick={() =>
                      action(
                        "watch",
                        { id: key, mode: "resume" },
                        "Đã tiếp tục từ lần quét trước",
                      )
                    }
                  >
                    Tiếp tục với bí danh {source.alias}
                  </button>
                )}
                <label>
                  Bí danh tài khoản
                  <input
                    maxLength={50}
                    value={alias}
                    onChange={(e) => identify(e.target.value)}
                  />
                </label>
                <fieldset>
                  <legend>Phạm vi nhập vào {project}</legend>
                  {[
                    [
                      "all",
                      online
                        ? "Tất cả bản xuất trong thư mục nhận"
                        : "Lịch sử cũ và tin nhắn mới",
                    ],
                    [
                      "new",
                      online
                        ? "Chỉ các tệp xuất mới"
                        : "Chỉ phần mới từ khi bật",
                    ],
                  ].map(([v, label]) => (
                    <label key={v}>
                      <input
                        type="radio"
                        name="scope"
                        checked={mode === v}
                        onChange={() => select(v)}
                      />
                      {label}
                    </label>
                  ))}
                </fieldset>
                <p className="libHint">
                  Hãy kiểm tra dữ liệu riêng tư. Nội dung được lưu vào dự án này
                  và đồng bộ với các máy đã ghép.
                </p>
                <button
                  className="btn primary"
                  disabled={!alias.trim() || busy || source.busy}
                  onClick={() =>
                    action(
                      "watch",
                      { id: key, mode, alias },
                      "Đã bật đồng bộ cho " + names[key],
                    )
                  }
                >
                  Bật đồng bộ {names[key]}
                  <ArrowRight />
                </button>
              </>
            )}
            {online && (
              <>
                {source.enabled && source.project !== project && (
                  <p className="libHint">
                    Chọn dự án {source.project} để thay đổi quyền đọc cửa sổ và
                    thư mục Downloads.
                  </p>
                )}
                {source.enabled && source.project === project && (
                  <div className="autoOptions">
                    <h4>Tự nhận trên Windows</h4>
                    {key !== "gemini" && (
                      <>
                        <label className="tick">
                          <input
                            type="checkbox"
                            disabled={busy}
                            checked={source.desktop}
                            onChange={(e) =>
                              action("option", {
                                id: key,
                                key: "desktop",
                                on: e.target.checked,
                              })
                            }
                          />
                          Đọc cửa sổ {names[key]} Desktop đang dùng
                        </label>
                        <p>
                          Thử nghiệm · Chỉ đọc phần văn bản có nhãn người nói mà
                          Windows cung cấp khi ứng dụng ở phía trước. Có thể
                          thiếu tin cũ hoặc trang không hỗ trợ. Đợi hai lần đọc
                          ổn định, khoảng 16 giây.
                        </p>
                        {source.desktop && (
                          <p className="libHint">
                            {source.desktopStatus || "Đang chờ cửa sổ"}
                            {source.desktopAt
                              ? " · Lần nhận cuối " + at(source.desktopAt)
                              : ""}
                          </p>
                        )}
                      </>
                    )}
                    <label className="tick">
                      <input
                        type="checkbox"
                        disabled={busy}
                        checked={source.downloads}
                        onChange={(e) =>
                          action("option", {
                            id: key,
                            key: "downloads",
                            on: e.target.checked,
                          })
                        }
                      />
                      Nhận ZIP mới từ Downloads
                    </label>
                    <p>
                      Yêu cầu bản xuất từ nhà cung cấp và tải về Downloads. Hub
                      chỉ xét tên ZIP phù hợp được tạo sau khi bật, rồi kiểm tra
                      cấu trúc hội thoại. Nếu chưa nhận, đặt ZIP vào Thư mục
                      nhận.
                    </p>
                  </div>
                )}
                <h4>Kết nối trình duyệt và thư mục</h4>
                <div className="libActions">
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={() => pick("browser")}
                  >
                    <Globe2 />
                    Cài tiện ích
                  </button>
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={() =>
                      action("folder", { id: key }, "Đã mở thư mục nhận")
                    }
                  >
                    <FolderOpen />
                    Thư mục nhận
                  </button>
                </div>
                <p>
                  Với web, sau khi bật nguồn, mở tiện ích trên trang đã đăng
                  nhập và chọn lưu tự động. Hub nhận các tin đang hiển thị kể cả
                  phần cũ của trang đó.
                </p>
              </>
            )}
          </>
        )}
        {key === "browser" && (
          <>
            <h3>Tiện ích trình duyệt</h3>
            <p>
              Chọn trình duyệt để đăng ký kết nối trên Windows. Hub sẽ mở thư
              mục chứa tiện ích.
            </p>
            <label>
              Trình duyệt
              <select
                value={browser}
                onChange={(e) => setBrowser(e.target.value)}
              >
                <option>Edge</option>
                <option>Chrome</option>
              </select>
            </label>
            <button
              className="btn primary"
              disabled={busy}
              onClick={() =>
                action(
                  "extension",
                  { browser },
                  "Đã đăng ký cho " + browser + ". Tiếp tục trong trình duyệt.",
                )
              }
            >
              Đăng ký và mở thư mục
              <FolderOpen />
            </button>
            <ol>
              <li>
                Trong {browser}, mở{" "}
                <strong>{browser.toLowerCase()}://extensions</strong> và bật chế
                độ nhà phát triển.
              </li>
              <li>
                Chọn <b>Load unpacked</b> rồi chọn thư mục{" "}
                <code>{data?.extension}</code>.
              </li>
              <li>
                Bật nguồn tương ứng ở Hub. Trên mỗi trang chat, mở tiện ích,
                chọn lưu tự động và xác nhận quyền của trang đó.
              </li>
            </ol>
            <p>
              Tiện ích chỉ nhận văn bản mà trang hiển thị. Để ngừng lưu, tạm
              dừng nguồn ở Hub hoặc dùng nút dừng trong tiện ích.
            </p>
          </>
        )}
        {key === "tools" && (
          <>
            <h3>Kết nối AI</h3>
            {data && !data.aiInstalled && (
              <div className="libStat">
                <p>
                  Máy mới cần tải Claude Code và thư viện MCP từ npm. Quá trình
                  này có thể mất vài phút.
                </p>
                <button
                  className="btn primary"
                  disabled={busy}
                  onClick={() =>
                    action("installAi", {}, "Đã cài thành phần kết nối")
                  }
                >
                  {busy ? "Đang cài…" : "Cài thành phần AI"}
                </button>
              </div>
            )}
            <CliManager
              request={request}
              status={data?.loginStatus}
              installing={data?.installing || busy}
            />
            <h4>Giao việc qua MCP</h4>
            <p>
              {folder
                ? "Cập nhật .mcp.json trong " +
                  folder +
                  " và cài hook nếu đã bật. Sau đó duyệt kết nối trong ứng dụng."
                : "Gắn thư mục trong Cài đặt dự án để cài MCP."}
            </p>
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                folder
                  ? action(
                      "setup",
                      {},
                      "Đã ghi cấu hình. Mở lại dự án trong ứng dụng để duyệt.",
                    )
                  : open("bind")
              }
            >
              {folder ? "Cài MCP và hook đã chọn" : "Gắn thư mục"}
            </button>
            <h4>Gemini API · {data?.gemini ? "Đã cấu hình" : "Tùy chọn"}</h4>
            <label>
              Tên mô hình
              <input
                value={model}
                onChange={(e) => name(e.target.value)}
                placeholder="gemini-3.5-flash"
              />
            </label>
            <label>
              Khóa API
              <input
                autoComplete="off"
                type="password"
                value={token}
                onChange={(e) => secret(e.target.value)}
              />
            </label>
            <p>
              Khóa chỉ lưu trên máy này. Phí API tính theo tài khoản Gemini.
            </p>
            <div className="libActions">
              <button
                className="btn primary"
                disabled={busy || !token}
                onClick={() => {
                  void action(
                    "gemini",
                    { model, apiKey: token },
                    "Đã lưu khóa trên máy",
                  );
                  secret("");
                }}
              >
                Lưu khóa
              </button>
              {data?.gemini && (
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() =>
                    action("gemini", { remove: true }, "Đã gỡ khóa trong Hub")
                  }
                >
                  Gỡ khóa
                </button>
              )}
            </div>
          </>
        )}
        {key === "device" && (
          <>
            <h3>Máy & sao lưu</h3>
            <label className="tick">
              <input
                type="checkbox"
                checked={!!data?.startup}
                disabled={busy}
                onChange={(e) => action("startup", { on: e.target.checked })}
              />
              Tự chạy Hub khi đăng nhập Windows
            </label>
            <div className="libActions">
              <button
                className="btn"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await api("backup");
                  }, "Đã sao lưu trên Windows")
                }
              >
                Sao lưu ngay
              </button>
              <button
                className="btn"
                disabled={busy}
                onClick={() =>
                  action("folder", { id: "backups" }, "Đã mở thư mục sao lưu")
                }
              >
                Mở bản sao
              </button>
            </div>
            {data?.member ? (
              <p>
                Trên máy mới, mở lại tệp mời .aimember và chọn Đăng nhập để lấy
                kho của bạn.
              </p>
            ) : (
              <>
                <h4>Ghép máy Windows khác</h4>
                <p>
                  Gói .aimh chứa khóa giải mã và truy cập VPS, được bảo vệ bằng
                  mật khẩu riêng. Giữ gói và mật khẩu ở hai nơi khác nhau. Khóa
                  SSH cần có sẵn trên máy mới.
                </p>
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
                    onChange={(e) => confirm(e.target.value)}
                  />
                </label>
                {repeat && password !== repeat && <p>Mật khẩu chưa khớp.</p>}
                <button
                  className="btn primary"
                  disabled={busy || password.length < 10 || password !== repeat}
                  onClick={() =>
                    run(async () => {
                      const { data } = await request("pair", {
                        pass: password,
                      });
                      const link = document.createElement("a");
                      link.href = URL.createObjectURL(new Blob([data]));
                      link.download = "Memory-Hub.aimh";
                      link.click();
                      setTimeout(() => URL.revokeObjectURL(link.href), 3000);
                      pass("");
                      confirm("");
                    }, "Đã tạo gói ghép máy")
                  }
                >
                  Tải gói ghép máy
                </button>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
