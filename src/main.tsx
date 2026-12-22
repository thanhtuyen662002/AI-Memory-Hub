import { Work, workPanel } from "./work";
import { currentProject, hosted, remote } from "./transport";
import type { Snapshot } from "./hybrid";
import { MessagesSquare } from "lucide-react";
import { scenarioFor } from "./simulation";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutGrid,
  FlaskConical,
  Server,
  RefreshCw,
  ArrowDownToLine,
  ChevronRight,
  ChevronDown,
  Search,
  Check,
  Monitor,
  Cloud,
  ShieldCheck,
  X,
  TriangleAlert,
  Play,
  Clock3,
  Square,
  ArrowRight,
  SlidersHorizontal,
  Activity,
  WifiOff,
} from "lucide-react";
import {
  catalog,
  logo,
  time,
  size,
  type Data,
  type Id,
  type Source,
} from "./catalog";
import cases from "./fixtures.json";
import "@fontsource-variable/inter";
import "./style.css";
import "./layout.css";
import { Accounts } from "./accounts";
import "./cli.css";
import "./hybrid.css";
import "./panes.css";

const pages = ["overview", "simulate", "server", "work"];
const names = ["Tổng quan", "Mô phỏng", "Hạ tầng", "Làm việc"];
const state = (id: Id, s: Source) =>
  id === "gemini" ? "Trên web" : s.found ? "Đã tìm thấy" : "Chưa tìm thấy";
function Mark({ id }: { id: Id }) {
  return <img className="mark" alt="" src={logo(id)} />;
}
function Detail({ id, s, close }: { id: Id; s: Source; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const dialog = ref.current!;
    dialog.showModal();
    return () => {
      dialog.close();
      previous?.focus({ preventScroll: true });
    };
  }, []);
  const [, name, brand, type, method, note] = catalog.find(
    (row) => row[0] === id,
  )!;
  return (
    <dialog
      ref={ref}
      aria-labelledby="subject"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <article>
        <div className="flex">
          <Mark id={id} />
          <div>
            <h2 id="subject">{name}</h2>
            <span>
              {brand} · {type}
            </span>
          </div>
          <button aria-label="Đóng" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        <p>{note}</p>
        <dl>
          {[
            ["Nhận diện", state(id, s)],
            ["Phiên bản", s.version || "Chưa có"],
            [
              "Đăng nhập",
              s.login === "signedIn"
                ? "Đã đăng nhập"
                : s.login === "signedOut"
                  ? "Chưa đăng nhập"
                  : "Chưa xác minh",
            ],
            ["Cách tích hợp dự kiến", method],
            ...(type === "CLI"
              ? [
                  [
                    "Dòng sự kiện",
                    s.stream ? "Có tùy chọn trong CLI" : "Chưa xác minh",
                  ],
                  [
                    "Cấu hình hooks",
                    s.hook ? "Có tệp, chưa thử" : "Chưa xác minh",
                  ],
                ]
              : []),
            ["Quyền đọc hội thoại", "Chưa thử"],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <a className="btn primary" onClick={close} href={"#simulate/" + id}>
          Thử bằng dữ liệu mẫu <ArrowRight />
        </a>
      </article>
    </dialog>
  );
}
function Sources({ snap }: { snap: NonNullable<Data["snapshot"]> }) {
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("Tất cả"),
    [id, select] = useState<Id | null>(null);
  const rows = catalog.filter(
    ([key, name, brand]) =>
      (name + " " + brand).toLowerCase().includes(query.trim().toLowerCase()) &&
      (filter === "Tất cả" || state(key, snap.sources[key]) === filter),
  );
  return (
    <section>
      <div className="tools">
        <h2>
          Nguồn AI <small>{rows.length}</small>
        </h2>
        <label className="search">
          <Search />
          <input
            type="search"
            aria-label="Tìm nguồn AI"
            placeholder="Tìm nguồn AI"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label className="filter">
          <SlidersHorizontal />
          <select
            value={filter}
            aria-label="Lọc trạng thái"
            onChange={(e) => setFilter(e.target.value)}
          >
            {["Tất cả", "Đã tìm thấy", "Chưa tìm thấy", "Trên web"].map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
          <ChevronDown />
        </label>
      </div>
      <div className="list">
        <div className="row labels">
          <span>Nguồn</span>
          <span>Loại</span>
          <span>Phiên bản</span>
          <span>Trạng thái</span>
        </div>
        {rows.map(([key, name, brand, type]) => {
          const s = snap.sources[key];
          return (
            <button
              className="row source"
              key={key}
              onClick={() => select(key)}
              aria-haspopup="dialog"
            >
              <span className="flex">
                <Mark id={key} />
                <span>
                  <strong>{name}</strong>
                  <em>{brand}</em>
                </span>
              </span>
              <span className="device">{type}</span>
              <span className="version">{s.version || "—"}</span>
              <span
                className={
                  "tag " +
                  (s.found ? "ok" : key === "gemini" ? "web" : "missing")
                }
              >
                <i />
                {state(key, s)}
              </span>
              <ChevronRight />
            </button>
          );
        })}
        {!rows.length && (
          <div className="empty">
            <p>Không có nguồn phù hợp.</p>
            <button
              className="btn"
              onClick={() => {
                setFilter("Tất cả");
                setQuery("");
              }}
            >
              Xóa bộ lọc
            </button>
          </div>
        )}
      </div>
      <p className="foot">
        <ShieldCheck />
        Trang này chỉ kiểm tra ứng dụng. Xem hội thoại và trạng thái đồng bộ
        trong mục Làm việc.
      </p>
      {id && <Detail id={id} s={snap.sources[id]} close={() => select(null)} />}
    </section>
  );
}
function Sim({ initial }: { initial: Id }) {
  const [id, set] = useState(initial),
    [scenario, choose] = useState<keyof typeof cases>("success"),
    [step, next] = useState(0),
    [stop, halt] = useState(false);
  const active = step > 0 && step < 3 && !stop;
  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => next(step + 1), 620);
    return () => clearTimeout(t);
  }, [step, active]);
  const reset = () => {
    next(0);
    halt(false);
  };
  return (
    <section className="box sim">
      <div className="flex">
        <FlaskConical />
        <h2>Dữ liệu mô phỏng</h2>
      </div>
      <p>
        Chạy trong trình duyệt, không gọi AI và không thay đổi kết quả kiểm tra
        thật.
      </p>
      <div className="options">
        <label>
          Nguồn AI
          <select
            disabled={active}
            value={id}
            onChange={(e) => {
              set(e.target.value as Id);
              reset();
            }}
          >
            {catalog.map(([k, n]) => (
              <option value={k} key={k}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label>
          Kịch bản
          <select
            disabled={active}
            value={scenario}
            onChange={(e) => {
              choose(e.target.value as keyof typeof cases);
              reset();
            }}
          >
            {Object.entries(cases).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <button
          className="btn primary"
          onClick={() => {
            if (active) halt(true);
            else {
              halt(false);
              next(1);
            }
          }}
        >
          {active ? <Square /> : <Play />}
          {active ? "Dừng" : step ? "Chạy lại" : "Chạy mô phỏng"}
        </button>
      </div>
      <div className="trace" role="status">
        <div className="flex">
          <Mark id={id} />
          <strong>{catalog.find((c) => c[0] === id)?.[1]}</strong>
          <span>
            {stop
              ? "Đã dừng thủ công"
              : active
                ? "Đang chạy…"
                : step === 3
                  ? cases[scenario].label
                  : "Chưa chạy"}
          </span>
        </div>
        <ol>
          {scenarioFor(id, scenario)
            .slice(0, step)
            .map((v) => (
              <li key={v.seq}>{v.text}</li>
            ))}
        </ol>
      </div>
    </section>
  );
}
function WebAgents({ updated }: { updated: number }) {
  const [info, setInfo] = useState<Snapshot | null>();
  const project = currentProject() || "Cá nhân";
  useEffect(() => {
    let active = true;
    remote("hybrid", { action: "info", project })
      .then((v) => {
        if (active) setInfo(v);
      })
      .catch(() => {
        if (active) setInfo(null);
      });
    return () => {
      active = false;
    };
  }, [project, updated]);
  return (
    <section className="webAgents">
      <div>
        <h2>Trợ lý AI trên VPS</h2>
        <a className="btn" href="#hybrid">
          Trung tâm Hybrid <ChevronRight />
        </a>
      </div>
      <p>
        Dự án <strong>{project}</strong>
      </p>
      {!info ? (
        <p role="status">
          {info === null
            ? "Chưa tải được trạng thái trợ lý. Hãy kiểm tra lại."
            : "Đang tải tài khoản AI…"}
        </p>
      ) : (
        <ul>
          {(["codex", "antigravity", "claudecode", "gemini"] as const).map(
            (id) => {
              const accounts = info.profiles.filter((p) => p.agent === id);
              const ready = accounts.filter((p) => p.state === "ready");
              const chosen = ready.find(
                (p) => p.id === info.routes[id]?.primary,
              );
              const name =
                id === "gemini"
                  ? "Gemini"
                  : catalog.find((c) => c[0] === id)![1];
              const state = chosen
                ? chosen.blocked && chosen.blocked > Date.now()
                  ? "Tạm hết hạn mức"
                  : "Đã chọn · " + chosen.name
                : ready.length
                  ? "Chưa chọn tài khoản cho dự án"
                  : accounts.some((a) => a.state === "pending")
                    ? "Đang chờ xác nhận"
                    : accounts.length
                      ? "Cần kiểm tra tài khoản"
                      : "Chưa kết nối";
              return (
                <li key={id}>
                  <Mark id={id} />
                  <div>
                    <b>{name}</b>
                    <span>{state}</span>
                  </div>
                  <a
                    className="btn"
                    href={
                      ready.length
                        ? "#hybrid"
                        : accounts.length
                          ? "#hybrid/accounts"
                          : "#hybrid/accounts/" + id
                    }
                  >
                    {chosen
                      ? "Quản lý"
                      : ready.length
                        ? "Chọn tài khoản"
                        : accounts.length
                          ? "Kiểm tra"
                          : "Kết nối"}
                    <span className="srAgent"> {name}</span>
                    <ChevronRight />
                  </a>
                </li>
              );
            },
          )}
        </ul>
      )}
    </section>
  );
}
function Infra({ d }: { d: Data }) {
  const s = d.server;
  return (
    <section className="box">
      <div className="flex">
        <Server />
        <h2>Oracle Cloud</h2>
      </div>
      <p>
        {s.os} · {s.arch} · {s.cpu} CPU
      </p>
      {(
        [
          ["RAM", s.ram, s.available],
          ["Ổ đĩa", s.disk, s.free],
        ] as const
      ).map(([label, total, free]) => (
        <div className="meter" key={label}>
          <strong>{label}</strong>
          <span>
            Còn {size(free)} / {size(total)}
          </span>
          <progress
            aria-label={label + " đã dùng"}
            value={total - free}
            max={total}
          />
        </div>
      ))}
      <dl>
        {[
          [
            "Thời gian hoạt động",
            Math.floor(s.uptime / 3600) +
              " giờ " +
              Math.floor((s.uptime % 3600) / 60) +
              " phút",
          ],
          [
            "Kết nối",
            hosted ? "HTTPS · memory.finora.io.vn" : "SSH riêng · 127.0.0.1",
          ],
          ["Mẫu VPS", time(s.at)],
          ...(!hosted
            ? [["Mẫu Windows", d.snapshot ? time(d.snapshot.at) : "Chưa có"]]
            : []),
        ].map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
function download(d: Data) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(d, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "memory-hub-" + d.server.at + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function App() {
  const [route, navigate] = useState(location.hash),
    [data, update] = useState<Data>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [notice, say] = useState(""),
    [now, tick] = useState(Date.now());
  const lock = useRef(false),
    queued = useRef(false);
  const [, anchor, id] = route.split(/[#/]/),
    page = !anchor || workPanel(route) ? 3 : Math.max(0, pages.indexOf(anchor));
  async function load(scan = false, quiet = false) {
    if (lock.current) {
      if (scan) {
        queued.current = true;
        wait(true);
      }
      return;
    }
    lock.current = true;
    if (!quiet) {
      wait(true);
      say("");
    }
    try {
      const r = hosted
        ? Response.json(await remote("infra"))
        : await fetch(
            "/api/status",
            scan ? { method: "POST", headers: { "X-Hub-Scan": "1" } } : {},
          );
      if (!r.ok)
        throw Error(
          r.status === 403
            ? "Không đủ quyền truy cập."
            : r.status === 409
              ? "Máy chủ đã có bản kiểm tra mới hơn."
              : "Không kết nối được VPS. Kiểm tra đường hầm SSH.",
        );
      const v = (await r.json()) as Data;
      if (
        !v?.server?.at ||
        !("snapshot" in v) ||
        (v.snapshot &&
          catalog.some(
            ([key]) => typeof v.snapshot?.sources?.[key]?.found !== "boolean",
          ))
      )
        throw Error("Dữ liệu trả về không hợp lệ.");
      update(v);
      tick(Date.now());
      fail("");
      if (scan) say("Đã cập nhật kết quả kiểm tra");
    } catch (e) {
      fail(
        e instanceof SyntaxError
          ? "Không đọc được dữ liệu VPS."
          : e instanceof TypeError
            ? "Mất kết nối với máy Windows. Hãy mở lại Open-Hub.cmd."
            : (e as Error).message,
      );
    } finally {
      lock.current = false;
      if (queued.current) {
        queued.current = false;
        void load(true);
        return;
      }
      wait(false);
    }
  }
  useEffect(() => {
    const change = () => {
      navigate(location.hash);
      window.scrollTo(0, 0);
    };
    addEventListener("hashchange", change);
    void load();
    const timer = setInterval(() => {
      tick(Date.now());
      if (!document.hidden) void load(false, true);
    }, 30000);
    return () => {
      removeEventListener("hashchange", change);
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => say(""), 2600);
    return () => clearTimeout(t);
  }, [notice]);
  const snap = data?.snapshot,
    old = !!snap && now - snap.at > 900000;
  return (
    <>
      <header>
        <div className="wrap top">
          <div className="brand">
            <img src="/hub.svg" alt="" />
            Memory Hub
          </div>
          <nav>
            {[3, 0, 1, 2].map((i) => {
              const Icon = [LayoutGrid, FlaskConical, Server, MessagesSquare][
                i
              ];
              return (
                <a
                  key={i}
                  href={"#" + pages[i]}
                  aria-current={i === page ? "page" : undefined}
                >
                  <Icon />
                  {names[i]}
                </a>
              );
            })}
          </nav>
          <span className={"signal " + (error ? "offline" : "")}>
            <i />
            {error ? "Mất kết nối" : data ? "Đã kết nối VPS" : "Đang kết nối"}
          </span>
        </div>
      </header>
      {page === 3 ? (
        <Work
          route={route}
          replace={(hash) => {
            history.replaceState(null, "", hash);
            navigate(hash);
          }}
        />
      ) : (
        <main className="wrap">
          <div className="heading">
            <div>
              <h1>{["Kết nối AI", "Mô phỏng sự kiện", "Hạ tầng"][page]}</h1>
              <p>
                {page === 0
                  ? snap
                    ? "Windows · " + time(snap.at)
                    : hosted
                      ? "Quản lý hồ sơ AI trong Trung tâm Hybrid."
                      : "Kiểm tra ứng dụng trên máy Windows"
                  : page === 1
                    ? "Thử cách từng nguồn phản hồi khi xử lý yêu cầu."
                    : "Tài nguyên VPS và thời điểm ghi nhận dữ liệu."}
              </p>
            </div>
            {page !== 1 && (
              <div className="actions">
                <button
                  className="btn"
                  disabled={!data}
                  aria-label="Xuất báo cáo"
                  title="Xuất báo cáo JSON"
                  onClick={() => data && download(data)}
                >
                  <ArrowDownToLine />
                  <span>Xuất báo cáo</span>
                </button>
                <button
                  disabled={busy}
                  className="btn primary"
                  onClick={() => load(true)}
                >
                  <RefreshCw className={busy ? "spin" : ""} />
                  {busy ? "Đang kiểm tra" : "Kiểm tra lại"}
                </button>
              </div>
            )}
          </div>
          {error && (
            <div className="alert" role="alert">
              <WifiOff />
              {error} {data ? "Đang hiển thị bản gần nhất." : ""}
              <button className="btn" disabled={busy} onClick={() => load()}>
                Thử lại
              </button>
            </div>
          )}
          {old && page !== 1 && (
            <div className="alert">
              <TriangleAlert />
              Bản kiểm tra Windows đã quá 15 phút. Chọn Kiểm tra lại để cập
              nhật.
            </div>
          )}
          {page === 0 && data && (
            <>
              <a
                className="map"
                href="#server"
                aria-label={
                  hosted ? undefined : "Xem hạ tầng Windows và Oracle Cloud"
                }
                title="Xem hạ tầng"
              >
                <div className="node">
                  <Monitor />
                  <div>
                    <b>{hosted ? "Trình duyệt" : "Windows"}</b>
                    <span>
                      {snap
                        ? Object.values(snap.sources).filter((s) => s.found)
                            .length + " nguồn"
                        : hosted
                          ? "Phiên web"
                          : "Chưa có bản kiểm tra"}
                    </span>
                  </div>
                </div>
                <div className="wire" />
                <div className="stack">
                  <div />
                  <div />
                  <div>
                    <Activity />
                  </div>
                </div>
                <div className="wire" />
                <div className="node">
                  <Cloud />
                  <div>
                    <b>Oracle Cloud</b>
                    <span className="specs">
                      {data.server.cpu} CPU · {size(data.server.ram)} RAM
                    </span>
                    <span className="mini">VPS riêng</span>
                  </div>
                </div>
                <ChevronRight />
              </a>
              {snap ? (
                <Sources snap={snap} />
              ) : hosted ? (
                <WebAgents updated={data.server.at} />
              ) : (
                <p>Chọn Kiểm tra lại để nhận diện ứng dụng trên máy này.</p>
              )}
            </>
          )}
          {page === 1 && (
            <Sim
              key={route}
              initial={catalog.find(([k]) => k === id)?.[0] || "claude"}
            />
          )}
          {page === 2 && data && <Infra d={data} />}
          {page !== 1 && !data && !error && (
            <p className="empty">
              <Clock3 /> Đang lấy dữ liệu…
            </p>
          )}
          <div role="status">
            {notice && (
              <div className="toast">
                <Check />
                {notice}
              </div>
            )}
          </div>
        </main>
      )}
    </>
  );
}
if (!hosted)
  createRoot(document.getElementById("root")!).render(
    <Accounts>
      <App />
    </Accounts>,
  );
