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
  agents: { id: string; limits: Limit[]; message: string }[];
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
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 90000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="quota">
      <div className="quotaHead">
        <div>
          <strong>{cloud ? "Hạn mức VPS" : "Hạn mức còn lại"}</strong>
          <small>
            {data
              ? "Cập nhật lúc " + time(data.at)
              : busy
                ? "Đang kiểm tra…"
                : "Chưa có dữ liệu"}
          </small>
        </div>
        <button
          className="btn"
          aria-label="Làm mới hạn mức"
          disabled={busy}
          onClick={() => load(true)}
        >
          <RefreshCw className={busy ? "spin" : ""} />
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {data && !data.agents.length && <p>Chưa chọn tài khoản cho dự án này.</p>}
      {data?.agents.map((a) => (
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
          ? "Hồ sơ và số liệu thuộc tài khoản VPS đã chọn."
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
