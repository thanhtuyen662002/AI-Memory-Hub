// VPS resources, and on Windows the AI apps found on this machine.
import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, RefreshCw } from "lucide-react";
import { catalog, logo, size, time, type Data } from "./catalog";
import { hosted, remote } from "./transport";

export async function readStatus(scan = false): Promise<Data> {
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
          : "Không kết nối được VPS. Kiểm tra mạng rồi thử lại.",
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
  return v;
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
export function InfraPanel() {
  const [data, update] = useState<Data>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [notice, say] = useState("");
  const round = useRef(0);
  async function load(scan = false, quiet = false) {
    const mine = ++round.current;
    if (!quiet) {
      wait(true);
      say("");
    }
    try {
      const v = await readStatus(scan);
      if (mine !== round.current) return;
      update(v);
      fail("");
      if (scan) say("Đã cập nhật kết quả kiểm tra.");
    } catch (e) {
      if (mine !== round.current) return;
      fail(
        e instanceof SyntaxError
          ? "Không đọc được dữ liệu VPS."
          : e instanceof TypeError
            ? "Mất kết nối. Kiểm tra mạng rồi thử lại."
            : (e as Error).message,
      );
    } finally {
      if (mine === round.current) wait(false);
    }
  }
  const checking = useRef(false);
  checking.current = busy;
  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      if (!document.hidden && !checking.current) void load(false, true);
    }, 30000);
    return () => {
      round.current++;
      clearInterval(timer);
    };
  }, []);
  const s = data?.server,
    snap = data?.snapshot;
  const days = s ? Math.floor(s.uptime / 86400) : 0;
  return (
    <div className="infra">
      <div className="hyTitle">
        <h3>Hạ tầng</h3>
        <div className="hyLine">
          <button
            className="btn"
            disabled={!data}
            title="Xuất báo cáo JSON"
            onClick={() => data && download(data)}
          >
            <ArrowDownToLine />
            Xuất báo cáo
          </button>
          <button
            className="btn"
            disabled={busy}
            onClick={() => void load(true)}
          >
            <RefreshCw className={busy ? "spin" : ""} />
            {busy ? "Đang kiểm tra" : "Kiểm tra lại"}
          </button>
        </div>
      </div>
      {error && (
        <div role="alert">
          {error} {data ? "Đang hiển thị bản gần nhất." : ""}
        </div>
      )}
      {notice && <div role="status">{notice}</div>}
      {!s && !error && <p>Đang lấy dữ liệu…</p>}
      {s && (
        <section className="hyBox" aria-label="Oracle VPS">
          <h4>Oracle VPS</h4>
          <p>
            {s.os} · {s.arch} · {s.cpu} CPU
          </p>
          {(
            [
              ["RAM", s.ram, s.available],
              ["Ổ đĩa", s.disk, s.free],
            ] as const
          ).map(([label, total, free]) => (
            <div className="infraMeter" key={label}>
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
                (days ? days + " ngày " : "") +
                  Math.floor((s.uptime % 86400) / 3600) +
                  " giờ " +
                  Math.floor((s.uptime % 3600) / 60) +
                  " phút",
              ],
              [
                "Kết nối",
                hosted
                  ? "HTTPS · memory.finora.io.vn"
                  : "Kết nối riêng từ máy này",
              ],
              ["Cập nhật lúc", time(s.at)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {!hosted && data && (
        <section className="hyBox" aria-label="Ứng dụng AI trên máy này">
          <h4>Ứng dụng AI trên máy này</h4>
          {!snap ? (
            <p>Chọn Kiểm tra lại để nhận diện ứng dụng trên máy này.</p>
          ) : (
            <>
              <p>
                Kiểm tra lúc {time(snap.at)}
                {Date.now() - snap.at > 900000 &&
                  ". Đã quá 15 phút, chọn Kiểm tra lại để cập nhật"}
                .
              </p>
              <ul>
                {catalog.map(([key, name, brand, type]) => {
                  const v = snap.sources[key];
                  return (
                    <li key={key}>
                      <img className="mark" alt="" src={logo(key)} />
                      <span>
                        <b>{name}</b>
                        <small>
                          {[brand, type, v.version].filter(Boolean).join(" · ")}
                        </small>
                      </span>
                      <span className={"hyPill " + (v.found ? "ready" : "")}>
                        {key === "gemini"
                          ? "Trên web"
                          : v.found
                            ? "Đã tìm thấy"
                            : "Chưa tìm thấy"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      )}
    </div>
  );
}
