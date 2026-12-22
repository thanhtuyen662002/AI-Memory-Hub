// The whole sync screen: one folder, one button, every project and every machine.
import { useState } from "react";
import {
  Check,
  Download,
  FolderOpen,
  FolderSync,
  Monitor,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import { MirrorPanel, type DeviceMirror, type MirrorState } from "./mirror";
import { downloadWindows } from "./browser-login";

export type RootState = {
  folder: string;
  suggestion: string;
  issue: string;
  loose: number;
  projects: {
    name: string;
    folder: string;
    inside: boolean;
    missing: boolean;
    mirror: MirrorState | null;
  }[];
};
type Machine = { id: string; name: string; at: number; mirror?: DeviceMirror[] };
type Run = (job: () => Promise<any>, notice?: string) => Promise<void>;
type Api = (action: string, args?: Record<string, unknown>) => Promise<any>;
const live = (m: Machine) => Date.now() - m.at < 35000;
const time = (at: number) =>
  new Date(at).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
const total = (list: DeviceMirror[] = [], key: "files" | "waiting") =>
  list.reduce((n, m) => n + m[key], 0);
export function Machines({ list, me }: { list: Machine[]; me?: string }) {
  return (
    <ul className="syncList" aria-label="Các máy đang đồng bộ">
      {list.map((m) => {
        const files = total(m.mirror, "files"),
          waiting = total(m.mirror, "waiting"),
          last = Math.max(0, ...(m.mirror || []).map((x) => x.at));
        return (
          <li key={m.id}>
            <Monitor />
            <span>
              <b>
                {m.name}
                {m.id === me ? " (máy này)" : ""}
              </b>
              <small>
                {!m.mirror?.length
                  ? "Chưa chọn thư mục đồng bộ"
                  : files +
                    " tệp" +
                    (waiting ? " · " + waiting + " tệp cần bạn chọn" : "") +
                    (last ? " · khớp lúc " + time(last) : "")}
              </small>
            </span>
            <span className={"hyPill " + (live(m) ? "ready" : "")}>
              {live(m) ? "Đang kết nối" : "Ngoại tuyến"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
// On the web: which machines are in step, and how to add another one.
export function WebSync({ devices, busy, run }: { devices: Machine[]; busy: boolean; run: Run }) {
  return (
    <>
      <h3>Đồng bộ giữa các máy</h3>
      {devices.length > 0 && <Machines list={devices} />}
      <section className="hyBox" aria-label="Thêm máy">
        <h4>{devices.length ? "Thêm một máy khác" : "Bắt đầu trên máy này"}</h4>
        <ol className="syncSteps">
          <li>Tải Hub Windows, giải nén rồi mở Finora-Windows.cmd.</li>
          <li>Chọn một thư mục trống và bấm Đồng bộ.</li>
          <li>Bấm Cho phép khi trang này hỏi. Chỉ cần một lần trên mỗi máy.</li>
        </ol>
        <button
          className="btn primary"
          disabled={busy}
          onClick={() => run(() => downloadWindows(), "Đã tải Hub Windows.")}
        >
          <Download />
          Tải Hub Windows
        </button>
        <small>Máy cần có Node.js 24. Gỡ một máy trong Tài khoản → Bảo mật.</small>
      </section>
    </>
  );
}
function Setup({ root, api, run, busy, done }: { root: RootState; api: Api; run: Run; busy: boolean; done?: () => void }) {
  const [folder, set] = useState(root.folder || root.suggestion);
  return (
    <section className="hyBox" aria-label="Chọn thư mục đồng bộ">
      <p>
        Chọn một thư mục trống. Hub giữ thư mục này giống nhau trên mọi máy của
        bạn, mỗi dự án một thư mục con.
      </p>
      <label>
        Thư mục đồng bộ
        <input
          value={folder}
          spellCheck={false}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <div className="hyLine">
        <button
          className="btn primary"
          disabled={busy || !folder.trim()}
          onClick={() =>
            run(async () => {
              await api("rootSet", { folder });
              done?.();
            }, "Đang đồng bộ thư mục này.")
          }
        >
          <FolderSync />
          Đồng bộ
        </button>
        <button
          className="btn"
          disabled={busy}
          onClick={() =>
            run(async () => {
              const v = await api("chooseFolder");
              if (v.folder) set(v.folder);
            })
          }
        >
          <FolderOpen />
          Chọn thư mục khác
        </button>
        {done && (
          <button className="hyLink" onClick={done}>
            Hủy
          </button>
        )}
      </div>
    </section>
  );
}
// In the Windows Hub: choose the folder once, then only look or resolve.
export function SyncHome({
  root,
  devices,
  me,
  api,
  run,
  busy,
  offline,
}: {
  root: RootState;
  devices: Machine[];
  me: string;
  api: Api;
  run: Run;
  busy: boolean;
  offline?: boolean;
}) {
  const [shown, show] = useState(""),
    [changing, change] = useState(false),
    [stop, ask] = useState(false);
  if (!root.folder)
    return (
      <>
        <h3>Đồng bộ máy này</h3>
        <Setup {...{ root, api, run, busy }} />
      </>
    );
  const on = root.projects.filter((p) => p.mirror);
  const waiting = on.reduce(
    (n, p) => n + p.mirror!.conflicts.length + p.mirror!.held,
    0,
  );
  const trouble =
    root.issue || on.some((p) => p.missing || (p.mirror!.issue && !p.mirror!.held));
  const pending = on.some((p) => !p.mirror!.last);
  const [tone, label] = offline
    ? ["", "Chờ kết nối, thay đổi vẫn an toàn trên máy"]
    : root.issue
      ? ["error", root.issue]
      : waiting
        ? ["", waiting + " tệp cần bạn chọn"]
        : trouble
          ? ["error", "Có dự án chưa đồng bộ xong"]
          : pending
            ? ["", "Đang đồng bộ"]
            : ["ready", "Mọi thứ đã khớp"];
  const state = (p: RootState["projects"][number]) => {
    const m = p.mirror;
    if (!m) return p.folder && !p.inside ? "Dùng thư mục riêng, chưa đồng bộ" : "Đang tắt";
    if (p.missing) return "Không thấy thư mục trên máy này";
    if (m.conflicts.length + m.held)
      return m.conflicts.length + m.held + " tệp cần bạn chọn";
    if (m.issue) return m.issue;
    return (
      m.count +
      " tệp" +
      (m.skipped || m.blocked.length
        ? " · " + ((m.skipped || 0) + m.blocked.length) + " tệp không đồng bộ được"
        : "") +
      (m.last ? "" : " · đang bắt đầu")
    );
  };
  return (
    <>
      <div className="hyTitle">
        <h3>Đồng bộ máy này</h3>
        <button
          className="btn"
          disabled={busy || offline}
          onClick={() => run(() => api("rootNow"), "Đã kiểm tra mọi dự án.")}
        >
          <RefreshCw />
          Đồng bộ
        </button>
      </div>
      <section className="hyBox syncHead" aria-label="Trạng thái đồng bộ">
        <p role="status" className={"syncState " + tone}>
          {tone === "ready" ? <Check /> : tone === "error" ? <TriangleAlert /> : <RefreshCw />}
          {label}
        </p>
        <p className="syncPath">{root.folder}</p>
        <small>
          Hub tự đồng bộ khoảng 10 giây một lần. Thư mục mới có tệp bên trong sẽ
          thành một dự án trên mọi máy.
        </small>
        {root.loose > 0 && (
          <p className="mirrorIssue">
            {root.loose} tệp nằm ngoài các thư mục dự án nên chưa được đồng bộ.
            Chuyển chúng vào một thư mục con, ví dụ Cá nhân.
          </p>
        )}
      </section>
      <ul className="syncList" aria-label="Dự án trên máy này">
        {root.projects.map((p) => {
          const open = shown === p.name;
          return (
            <li key={p.name}>
              <FolderOpen />
              <span>
                <b>{p.name}</b>
                <small>{state(p)}</small>
                {p.folder && !p.inside && <small>{p.folder}</small>}
              </span>
              {p.mirror && !p.missing && (
                <button
                  className="hyLink"
                  aria-expanded={open}
                  aria-label={(open ? "Đóng " : "Chi tiết ") + p.name}
                  onClick={() => show(open ? "" : p.name)}
                >
                  {open ? "Đóng" : "Chi tiết"}
                </button>
              )}
              {(!p.mirror || p.missing || !p.inside) && (
                <button
                  className="hyLink"
                  disabled={busy || offline}
                  title={
                    p.folder && !p.inside
                      ? "Tạo thư mục con mới và lấy tệp từ VPS. Thư mục cũ giữ nguyên."
                      : undefined
                  }
                  aria-label={
                    (p.missing ? "Tạo lại " : p.folder && !p.inside ? "Đưa vào thư mục đồng bộ " : "Bật ") + p.name
                  }
                  onClick={() =>
                    run(
                      () => api("rootJoin", { project: p.name }),
                      "Đang đồng bộ " + p.name + ".",
                    )
                  }
                >
                  {p.missing ? "Tạo lại" : p.folder && !p.inside ? "Đưa vào thư mục đồng bộ" : "Bật"}
                </button>
              )}
              {open && p.mirror && (
                <MirrorPanel
                  mirror={p.mirror}
                  busy={busy}
                  offline={offline}
                  api={(action, args) => api(action, { ...args, project: p.name })}
                  run={run}
                />
              )}
            </li>
          );
        })}
      </ul>
      <h4>Các máy của bạn</h4>
      <Machines list={devices} me={me} />
      <p>
        Hub đồng bộ mã nguồn và tệp văn bản, tối đa 400 KB mỗi tệp, 600 tệp và 3
        MB mỗi dự án. Ảnh, tệp Office, tệp ẩn và tệp có thể chứa khóa bí mật
        không được gửi. Tệp trên VPS có thể được gửi đến các AI bạn chọn. Tệp bị
        thay hoặc bị xóa có bản lưu trong Chi tiết → Bản đã lưu.
      </p>
      {changing ? (
        <Setup {...{ root, api, run, busy }} done={() => change(false)} />
      ) : (
        <div className="hyLine">
          <button className="hyLink" disabled={busy} onClick={() => change(true)}>
            Đổi thư mục
          </button>
          <button
            className="hyLink"
            disabled={busy}
            aria-expanded={stop}
            onClick={() => ask(!stop)}
          >
            Dừng đồng bộ trên máy này
          </button>
        </div>
      )}
      {stop && (
        <div className="mirrorHold">
          <p>Tệp trên máy này, trên VPS và các máy khác đều giữ nguyên.</p>
          <div className="hyLine">
            <button
              className="btn primary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api("rootOff", { confirm: true });
                  ask(false);
                }, "Đã dừng đồng bộ trên máy này.")
              }
            >
              Dừng đồng bộ
            </button>
            <button className="btn" onClick={() => ask(false)}>
              Hủy
            </button>
          </div>
        </div>
      )}
    </>
  );
}
