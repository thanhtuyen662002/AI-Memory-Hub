// Two-way folder sync: status, choices between two versions, and restore.
import { useState } from "react";
import {
  ArrowLeftRight,
  FileWarning,
  FolderSync,
  History,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";

type Kind = "both" | "localGone" | "cloudGone";
export type MirrorState = {
  count: number;
  fresh: boolean;
  auto?: boolean;
  skipped?: number;
  last: number;
  issue: string;
  held: number;
  conflicts: { path: string; kind: Kind }[];
  blocked: string[];
  sent: number;
  received: number;
};
export type DeviceMirror = {
  project: string;
  files: number;
  waiting: number;
  at: number;
};
type Versions = {
  path: string;
  local?: string;
  cloud?: string;
  localHash: string | null;
  cloudHash: string | null;
};
type Copy = { id: string; at: number; reason: string; paths: string[] };
type Props = {
  mirror: MirrorState;
  busy: boolean;
  offline?: boolean;
  api: (action: string, args?: Record<string, unknown>) => Promise<any>;
  run: (job: () => Promise<any>, notice?: string) => Promise<void>;
  edit?: () => void;
};
const time = (at: number) =>
  new Date(at).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
const kinds: Record<Kind, { why: string; local: string; cloud: string }> = {
  both: {
    why: "Hai bên khác nhau",
    local: "Dùng bản trên máy này",
    cloud: "Dùng bản VPS",
  },
  localGone: {
    why: "Đã xóa trên máy này",
    local: "Gỡ cả bản VPS",
    cloud: "Lấy lại từ VPS",
  },
  cloudGone: {
    why: "Đã gỡ khỏi VPS",
    local: "Đưa lại lên VPS",
    cloud: "Ngừng đồng bộ tệp này",
  },
};
// Split two texts into the shared start, the changed middle and the shared end.
function changed(a = "", b = "") {
  const x = a.split("\n"),
    y = b.split("\n");
  let head = 0,
    tail = 0;
  while (head < x.length && head < y.length && x[head] === y[head]) head++;
  while (
    tail < x.length - head &&
    tail < y.length - head &&
    x[x.length - 1 - tail] === y[y.length - 1 - tail]
  )
    tail++;
  return { head, tail };
}
function Version({
  label,
  text,
  head,
  tail,
}: {
  label: string;
  text?: string;
  head: number;
  tail: number;
}) {
  if (text === undefined)
    return (
      <div>
        <small>{label}</small>
        <pre>Không có tệp</pre>
      </div>
    );
  const lines = text.split("\n"),
    from = Math.max(0, head - 3),
    to = Math.min(lines.length, lines.length - tail + 3);
  return (
    <div>
      <small>{label}</small>
      <pre tabIndex={0} aria-label={label}>
        {from > 0 && <i>{"… " + from + " dòng giống nhau\n"}</i>}
        {lines.slice(from, head).map((l) => l + "\n")}
        {lines.length - tail > head && (
          <mark>{lines.slice(head, lines.length - tail).join("\n") + "\n"}</mark>
        )}
        {lines.slice(lines.length - tail, to).map((l) => l + "\n")}
        {to < lines.length && (
          <i>{"… " + (lines.length - to) + " dòng giống nhau"}</i>
        )}
      </pre>
    </div>
  );
}
export function MirrorPanel({
  mirror: m,
  busy,
  offline,
  api,
  run,
  edit,
}: Props) {
  const [seen, look] = useState<Versions>(),
    [copies, list] = useState<Copy[]>(),
    [back, choose] = useState<{ id: string; path: string }>(),
    [stop, ask] = useState(false);
  const waiting = m.conflicts.length + m.held;
  const [tone, label] = offline
    ? ["", "Chờ kết nối"]
    : waiting
      ? ["", "Cần bạn chọn"]
      : m.issue
        ? ["error", "Chưa đồng bộ xong"]
        : m.last
          ? ["ready", "Đã khớp"]
          : ["", "Đang bắt đầu"];
  const open = seen && m.conflicts.find((c) => c.path === seen.path);
  const lines = seen && changed(seen.local, seen.cloud);
  const loadCopies = async () => list((await api("mirrorHistory")).items);
  return (
    <section className="hyBox mirror" aria-label="Đồng bộ hai chiều">
      <div className="hyTitle">
        <h4>
          <FolderSync />
          Đồng bộ hai chiều
        </h4>
        <span className={"hyPill " + tone}>{label}</span>
      </div>
      <p>
        {m.count} tệp{m.fresh ? " và tệp mới tạo" : ""} · Đã gửi {m.sent} · Đã
        nhận {m.received}
        {m.last ? " · Khớp gần nhất " + time(m.last) : ""}
      </p>
      {m.issue && <p className="mirrorIssue">{m.issue}</p>}
      {m.held > 0 && (
        <div className="mirrorHold">
          <p>
            {m.held} tệp thay đổi hoặc bị xóa cùng lúc. Việc này thường gặp khi
            đổi nhánh Git hoặc sửa hàng loạt. Hub chưa ghi, xóa hay gửi tệp nào.
          </p>
          <button
            className="btn primary"
            disabled={busy || offline}
            onClick={() =>
              run(
                () => api("mirrorNow", { confirm: true }),
                "Đã xử lý các tệp thay đổi.",
              )
            }
          >
            Đồng bộ {m.held} tệp
          </button>
        </div>
      )}
      {m.conflicts.length > 0 && (
        <>
          <h4>
            <ArrowLeftRight />
            Chọn bản cần giữ
          </h4>
          <ul className="mirrorList">
            {m.conflicts.slice(0, 100).map((c) => (
              <li key={c.path}>
                <div className="hyLine">
                  <span>
                    <b>{c.path}</b>
                    <small>{kinds[c.kind].why}</small>
                  </span>
                  <button
                    className="btn"
                    disabled={busy || offline}
                    aria-expanded={open?.path === c.path}
                    aria-label={
                      (open?.path === c.path ? "Đóng " : "Xem hai bản ") +
                      c.path
                    }
                    onClick={() =>
                      open?.path === c.path
                        ? look(undefined)
                        : run(async () =>
                            look(await api("mirrorView", { path: c.path })),
                          )
                    }
                  >
                    {open?.path === c.path ? "Đóng" : "Xem hai bản"}
                  </button>
                </div>
                {open?.path === c.path && seen && lines && (
                  <>
                    <div className="hyPairs">
                      <Version label="Máy này" text={seen.local} {...lines} />
                      <Version
                        label="Oracle VPS"
                        text={seen.cloud}
                        {...lines}
                      />
                    </div>
                    <div className="hyLine">
                      {(["local", "cloud"] as const).map((keep) => (
                        <button
                          key={keep}
                          className="btn"
                          disabled={busy}
                          onClick={() =>
                            run(async () => {
                              await api("mirrorPick", {
                                path: c.path,
                                keep,
                                local: seen.localHash,
                                cloud: seen.cloudHash,
                                confirm: true,
                              });
                              look(undefined);
                              if (copies) await loadCopies();
                            }, "Đã áp dụng lựa chọn cho " + c.path + ".")
                          }
                        >
                          {kinds[c.kind][keep]}
                        </button>
                      ))}
                    </div>
                    <small>
                      {c.kind === "cloudGone"
                        ? "Tệp trên máy này luôn được giữ."
                        : "Bản bị thay được lưu trên máy này để khôi phục."}
                    </small>
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {m.blocked.length > 0 && (
        <details>
          <summary>
            <FileWarning /> {m.blocked.length} tệp chưa được gửi
          </summary>
          <p>
            Tệp có thể chứa khóa bí mật, quá 400 KB, là liên kết hoặc đang bị
            khóa. Bản VPS giữ nguyên.
          </p>
          <p className="mirrorPaths">{m.blocked.slice(0, 50).join(" · ")}</p>
        </details>
      )}
      <div className="hyLine">
        <button
          className="btn"
          disabled={busy || offline}
          onClick={() => run(() => api("mirrorNow"), "Đã kiểm tra hai bên.")}
        >
          <RefreshCw />
          Đồng bộ ngay
        </button>
        {edit && (
          <button className="btn" disabled={busy || offline} onClick={edit}>
            Đổi danh sách tệp
          </button>
        )}
        <button
          className="btn"
          disabled={busy}
          aria-expanded={!!copies}
          onClick={() => (copies ? list(undefined) : run(loadCopies))}
        >
          <History />
          Bản đã lưu
        </button>
        <button
          className="hyLink"
          disabled={busy}
          aria-expanded={stop}
          onClick={() => ask(!stop)}
        >
          Tắt
        </button>
      </div>
      {stop && (
        <div className="mirrorHold">
          <p>
            Tắt đồng bộ của dự án này trên máy này. Tệp trên máy và trên VPS giữ
            nguyên.
          </p>
          <div className="hyLine">
            <button
              className="btn primary"
              disabled={busy}
              onClick={() =>
                run(() => api("mirrorOff"), "Đã tắt đồng bộ hai chiều.")
              }
            >
              Tắt đồng bộ
            </button>
            <button className="btn" onClick={() => ask(false)}>
              Hủy
            </button>
          </div>
        </div>
      )}
      {copies && (
        <>
          <h4>
            <ShieldAlert />
            Bản đã lưu trước khi thay
          </h4>
          {!copies.length && <p>Chưa có bản nào bị thay.</p>}
          <ul className="mirrorList">
            {copies.flatMap((c) =>
              c.paths.map((path) => {
                const on = back?.id === c.id && back.path === path;
                return (
                  <li key={c.id + path}>
                    <div className="hyLine">
                      <span>
                        <b>{path}</b>
                        <small>
                          {time(c.at)}
                          {c.reason ? " · " + c.reason : ""}
                        </small>
                      </span>
                      <button
                        className="btn"
                        disabled={busy}
                        aria-expanded={on}
                        aria-label={"Khôi phục " + path + " lúc " + time(c.at)}
                        onClick={() =>
                          choose(on ? undefined : { id: c.id, path })
                        }
                      >
                        Khôi phục
                      </button>
                    </div>
                    {on && (
                      <div className="mirrorHold">
                        <p>
                          Ghi bản này vào thư mục trên máy. Bản hiện tại được
                          lưu trước. Nếu tệp đang đồng bộ, VPS và các máy khác
                          cũng nhận bản này.
                        </p>
                        <button
                          className="btn primary"
                          disabled={busy}
                          onClick={() =>
                            run(async () => {
                              await api("mirrorRestore", {
                                id: c.id,
                                path,
                                confirm: true,
                              });
                              choose(undefined);
                              await loadCopies();
                            }, "Đã khôi phục " + path + ".")
                          }
                        >
                          Xác nhận khôi phục
                        </button>
                      </div>
                    )}
                  </li>
                );
              }),
            )}
          </ul>
        </>
      )}
    </section>
  );
}
// One line per device for the project on screen.
export function deviceSync(
  list: DeviceMirror[] | undefined,
  project: string,
) {
  const m = list?.find((x) => x.project === project);
  if (!m) return "";
  return (
    "Đồng bộ hai chiều " +
    m.files +
    " tệp" +
    (m.waiting ? " · " + m.waiting + " tệp cần chọn" : "") +
    (m.at ? " · khớp lúc " + time(m.at) : "")
  );
}
