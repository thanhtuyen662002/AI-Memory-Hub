import { useState, useEffect } from "react";
import { hosted } from "./transport";
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  FolderOpen,
  GitBranch,
  Layers,
  MessageSquare,
  Search,
  Bookmark,
  Check,
  Share2,
} from "lucide-react";
type Note = {
  id: string;
  ref?: string;
  text: string;
  tag: string;
  status: string;
  shared: boolean;
  feedback: number;
  source: string;
};
type Thread = {
  id: string;
  path: string;
  title: string;
  branch?: string;
  concept?: boolean;
  inferred?: boolean;
  excerpt: string;
  notes: Note[];
  source: string;
  alias?: string;
  count: number;
  ref?: string;
};
type Branch = {
  title: string;
  path: string;
  children: Map<string, Branch>;
  items: Thread[];
  total: number;
};
function node(title: string, path: string): Branch {
  return { title, path, children: new Map(), items: [], total: 0 };
}
function tree(items: Thread[]) {
  const root = node("", "");
  for (const t of items) {
    let curr = root;
    for (const part of t.path.split(" / ")) {
      const path = curr.path ? curr.path + " / " + part : part;
      if (!curr.children.has(part)) curr.children.set(part, node(part, path));
      curr = curr.children.get(part)!;
      curr.total++;
    }
    curr.items.push(t);
  }
  return root;
}
function Branches({
  root,
  pick,
  selected,
  collapsed,
  toggle,
}: {
  root: Branch;
  pick: (v: Thread) => void;
  selected: string;
  collapsed: Set<string>;
  toggle: (p: string) => void;
}) {
  return (
    <>
      {[...root.children.values()]
        .sort((a, b) => a.title.localeCompare(b.title, "vi"))
        .map((n) => (
          <div key={n.path} className="libBranch">
            <button
              className="topicToggle"
              aria-expanded={!collapsed.has(n.path)}
              onClick={() => toggle(n.path)}
            >
              <ChevronRight />
              <span>{n.title}</span>
              <small>{n.total}</small>
            </button>
            {!collapsed.has(n.path) && (
              <div className="limbs">
                <Branches
                  root={n}
                  pick={pick}
                  selected={selected}
                  collapsed={collapsed}
                  toggle={toggle}
                />
              </div>
            )}
          </div>
        ))}
      {root.items.map((t) => (
        <button
          className={"leaf " + (selected === t.id ? "here" : "")}
          key={t.id}
          onClick={() => pick(t)}
        >
          <MessageSquare />
          <span>{t.title || "Ghi chú"}</span>
          {t.notes.length > 0 && <small>{t.notes.length}</small>}
        </button>
      ))}
    </>
  );
}
export function Knowledge({
  api,
  project,
  jump,
  open,
}: {
  api: (op: string, v?: Record<string, unknown>) => Promise<any>;
  project: string;
  jump: (item: any) => void;
  open: (key: string) => void;
}) {
  const [engine, engineState] = useState<{
      state: string;
      indexed: number;
      total: number;
      working: boolean;
      downloaded?: number;
    }>(),
    [semantic, enable] = useState(true);
  useEffect(() => {
    let active = true;
    const poll = () =>
      api("semantic")
        .then((s) => {
          if (active) engineState(s);
        })
        .catch(() => {});
    void poll();
    const timer = setInterval(
      poll,
      engine?.state === "downloading" ? 1000 : 4000,
    );
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [engine?.state]);
  const [query, search] = useState(""),
    [filter, setFilter] = useState("all"),
    [items, set] = useState<Thread[]>([]),
    [id, current] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [edit, editing] = useState(false),
    [path, move] = useState(""),
    [small, touch] = useState(false),
    [collapsed, fold] = useState(new Set<string>()),
    [seq, refresh] = useState(0),
    [ask, confirmShare] = useState(""),
    [loading, load] = useState(true);
  useEffect(() => {
    if (edit || ask || busy) return;
    const t = setInterval(() => refresh((n) => n + 1), 12000);
    return () => clearInterval(t);
  }, [edit, ask, busy]);
  useEffect(() => {
    let valid = true;
    load(true);
    const timer = setTimeout(
      () =>
        api("tree", { query, filter, semantic })
          .then((d) => {
            if (valid) {
              set(d);
              if (!id && d.length) current(d[0].id);
              load(false);
            }
          })
          .catch((e) => {
            if (valid) {
              warn(e.message);
              load(false);
            }
          }),
      160,
    );
    return () => {
      valid = false;
      clearTimeout(timer);
    };
  }, [project, query, filter, seq, semantic, engine?.state, engine?.working]);
  const active = items.find((t) => t.id === id) || items[0],
    notes = items.flatMap((t) => t.notes);
  const pick = (t: Thread) => {
    current(t.id);
    confirmShare("");
    touch(true);
    editing(false);
    warn("");
  };
  const action = async (op: string, data: object) => {
    wait(true);
    warn("");
    try {
      await api(op, { ...data, task: active.id });
      refresh((n) => n + 1);
      editing(false);
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  };
  const root = tree(items);
  return (
    <div className={"libGrid tree " + (small && active ? "picked" : "")}>
      <div className="libList">
        <label className="libSearch">
          <Search />
          <input
            aria-label="Tìm trong cây"
            value={query}
            placeholder="Tìm chủ đề hoặc nội dung"
            onChange={(e) => {
              search(e.target.value);
              current("");
              editing(false);
              fold(new Set());
            }}
          />
        </label>
        <select
          aria-label="Lọc cây"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            editing(false);
            fold(new Set());
          }}
        >
          <option value="all">Mọi hội thoại và ghi chú</option>
          <option value="candidate">Có đề xuất chờ duyệt</option>
          <option value="accepted">Đã có kiến thức được duyệt</option>
          <option value="shared">Đang dùng chung mọi dự án</option>
        </select>
        <div className="engine">
          {engine?.state === "ready" ? (
            <label>
              <input
                type="checkbox"
                checked={semantic}
                onChange={(e) => enable(e.target.checked)}
              />
              Tìm theo nghĩa
              <small title="Số tin và ghi chú đã lập chỉ mục">
                {engine.indexed}/{engine.total}
              </small>
            </label>
          ) : hosted ? null : engine?.state === "missing" ||
            engine?.state === "error" ? (
            <button
              onClick={() =>
                api("installModel")
                  .then(() => engineState({ ...engine, state: "downloading" }))
                  .catch((e) => warn(e.message))
              }
            >
              {engine.state === "missing" ? "Tải E5" : "Tải lại E5"} · 135 MB
            </button>
          ) : (
            <span role="status">
              {engine?.state === "downloading"
                ? "Đang tải E5 · " +
                  Math.floor((engine.downloaded || 0) / 1000000) +
                  " MB"
                : "Đang mở mô hình…"}
            </span>
          )}
          <span>
            {engine?.state === "ready" && semantic
              ? engine.working
                ? hosted
                  ? "Đang lập chỉ mục trên VPS…"
                  : "Đang lập chỉ mục trên máy…"
                : hosted
                  ? "E5 đa ngôn ngữ · VPS"
                  : "E5 đa ngôn ngữ · Trên máy này"
              : engine?.state === "error"
                ? "Chưa mở được E5. Kiểm tra mạng và thành phần AI. Đang dùng từ khóa."
                : "Đang dùng từ khóa"}
          </span>
        </div>
        <h3>{project}</h3>
        {error && <p className="libErr">{error}</p>}
        {!active && !loading && (
          <p>
            {query || filter !== "all"
              ? "Không có kết quả phù hợp."
              : "Chưa có hội thoại trong dự án này."}
          </p>
        )}
        <Branches
          root={root}
          selected={active?.id}
          pick={pick}
          collapsed={collapsed}
          toggle={(p) => {
            const v = new Set(collapsed);
            if (v.has(p)) v.delete(p);
            else v.add(p);
            fold(v);
          }}
        />
        {!active && !query && filter === "all" && (
          <button className="chooseSource" onClick={() => open("sources")}>
            <FolderOpen />
            Chọn nguồn hội thoại
          </button>
        )}
      </div>
      <div className="libDetail" key={active?.id}>
        <button className="libBack" onClick={() => touch(false)}>
          <ArrowLeft />
          Cây chủ đề
        </button>
        <div className="libOver">
          <Layers />
          {items.length} mục ·{" "}
          {notes.filter((n) => n.status === "accepted").length} đã duyệt ·{" "}
          {notes.filter((n) => n.status === "candidate").length} chờ duyệt
        </div>
        {active ? (
          <>
            <div className="libPath">
              <GitBranch />
              {active.path}
            </div>
            <h3>{active.title}</h3>
            <p>
              {active.alias ? active.alias + " · " : ""}
              {active.count} tin nhắn ·{" "}
              {active.branch
                ? "Đã xếp thủ công"
                : active.inferred
                  ? "Chủ đề do E5 gợi ý"
                  : "Phân loại tự động"}
              {active.concept ? " · Khớp về nghĩa" : ""}
            </p>
            {active.excerpt && <blockquote>{active.excerpt}</blockquote>}
            <div className="libActions">
              {active.ref && (
                <button
                  className="btn primary"
                  onClick={() => jump({ task: active.id, id: active.ref })}
                >
                  Mở hội thoại
                  <ArrowRight />
                </button>
              )}
              <button
                className="btn"
                onClick={() => {
                  move(active.path);
                  editing(!edit);
                }}
              >
                <FolderOpen />
                {edit ? "Hủy chuyển" : "Chuyển nhánh"}
              </button>
            </div>
            {edit && (
              <div className="libStat">
                <label>
                  Tên nhánh, dùng dấu / để chia cấp
                  <input
                    value={path}
                    autoComplete="off"
                    onChange={(e) => move(e.target.value)}
                  />
                </label>
                <div className="libActions branchChoices">
                  {[...new Set(items.map((t) => t.path))]
                    .filter((x) => x !== path)
                    .slice(0, 6)
                    .map((x) => (
                      <button
                        type="button"
                        className="btn"
                        key={x}
                        onClick={() => move(x)}
                      >
                        {x}
                      </button>
                    ))}
                </div>
                <div className="libActions">
                  <button
                    className="btn primary"
                    disabled={busy || !path.trim()}
                    onClick={() => action("branch", { path })}
                  >
                    Lưu nhánh
                  </button>
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={() => action("branch", { path: "" })}
                  >
                    Xếp tự động
                  </button>
                </div>
              </div>
            )}
            {error && (
              <p className="libErr" role="alert">
                {error}
              </p>
            )}
            <h4>Kiến thức từ cuộc trò chuyện</h4>
            {!active.notes.length && (
              <p>
                Chưa có bài học. Mở hội thoại và nhấn biểu tượng đánh dấu bên
                cạnh tin muốn lưu.
              </p>
            )}
            {active.notes.map((n) => (
              <section className="libLesson" key={n.id}>
                <div className="libMeta">
                  <Bookmark />
                  {n.tag} ·{" "}
                  {n.status === "candidate"
                    ? "Chờ duyệt"
                    : n.status === "accepted"
                      ? n.shared
                        ? "Dùng chung mọi dự án"
                        : "Đã duyệt"
                      : "Đã lưu trữ"}
                </div>
                <p>{n.text}</p>
                {ask === n.id && !n.shared && (
                  <div className="libStat">
                    <b>Cho phép dự án khác dùng ghi chú này?</b>
                    <span>
                      AI ở mọi dự án có thể nhận trích đoạn. Thu hồi sẽ ngăn
                      những lần gửi tiếp theo sau khi đồng bộ. Nội dung đã gửi
                      tới AI vẫn thuộc lịch sử trước đó.
                    </span>
                    <div className="libActions">
                      <button disabled={busy} onClick={() => confirmShare("")}>
                        Hủy
                      </button>
                      <button
                        className="btn primary"
                        disabled={busy}
                        onClick={() => {
                          confirmShare("");
                          void action("share", { ref: n.id, shared: true });
                        }}
                      >
                        Xác nhận dùng chung
                      </button>
                    </div>
                  </div>
                )}
                <div className="libActions">
                  {n.ref && (
                    <button
                      onClick={() => jump({ task: active.id, ref: n.ref })}
                    >
                      Xem nguồn
                    </button>
                  )}
                  {n.status !== "accepted" && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        action("review", { ref: n.id, status: "accepted" })
                      }
                    >
                      <Check />
                      Duyệt
                    </button>
                  )}
                  {n.status === "candidate" && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        action("review", { ref: n.id, status: "rejected" })
                      }
                    >
                      Bỏ qua
                    </button>
                  )}
                  {n.status === "accepted" && (
                    <>
                      <button
                        disabled={busy}
                        onClick={() =>
                          n.shared
                            ? action("share", { ref: n.id, shared: false })
                            : confirmShare(n.id)
                        }
                      >
                        <Share2 />
                        {n.shared ? "Chỉ dự án này" : "Dùng chung mọi dự án"}
                      </button>
                      <button
                        disabled={busy}
                        onClick={() =>
                          action("feedback", { ref: n.id, vote: 1 })
                        }
                      >
                        Hữu ích{n.feedback ? " · " + n.feedback : ""}
                      </button>
                      <button
                        disabled={busy}
                        onClick={() =>
                          action("review", { ref: n.id, status: "retired" })
                        }
                      >
                        Ngừng dùng
                      </button>
                    </>
                  )}
                </div>
              </section>
            ))}
            <p className="libHint">
              Chỉ ghi chú được duyệt mới được dùng làm kiến thức. Khi dùng
              chung, các dự án khác có thể gửi trích đoạn ghi chú đến AI.
            </p>
          </>
        ) : (
          <>
            <h3>{loading ? "Đang mở cây…" : "Cây kiến thức"}</h3>
            <p>
              Hub nhóm hội thoại thành nhánh theo chủ đề. Bạn có thể tạo nhánh
              con, xem nguồn và chọn điều cần ghi nhớ cho lần sau.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
