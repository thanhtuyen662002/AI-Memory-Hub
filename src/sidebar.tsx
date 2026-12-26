// Projects, conversations and the way to settings.
import logo from "../public/hub.svg?inline";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ChevronDown,
  CircleAlert,
  Ellipsis,
  Folder,
  FolderSync,
  Folders,
  House,
  LogOut,
  Monitor,
  Moon,
  PanelLeftClose,
  Plus,
  Settings2,
  ShieldCheck,
  SquarePen,
  Sun,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { finds, problem, relative, type Machine, type Me, type Thread, type View } from "./hub";
import type { Room } from "./room-state";
import { setTheme, useTheme } from "./theme";
import { Button, Fold, IconButton, Input, Menu, Popover, SearchBox, Spinner, Waiting, ask, cx, toast, type Tone } from "./ui";

// Without `id` only the name of the conversation fits.
type Hit = { task: string; title: string; id?: string; at: number; text: string; project: string };
type Props = {
  room: Room;
  me?: Me;
  go: (hash: string) => void;
  open: (task: string, row?: string, project?: string) => void;
  hide: () => void;
};

export function Sidebar({ room, me, go, open, hide }: Props) {
  const { data, task, project } = room;
  // The button that approves or connects an account is the one that counts then.
  const plain = !task || !!data?.approval || !!data?.running?.approval;
  const [query, search] = useState(""),
    [all, widen] = useState(false),
    [hits, found] = useState<Hit[]>(),
    [error, fail] = useState(""),
    [looking, look] = useState(false);
  const text = query.trim(),
    // Opening one hit after another keeps the list, also across projects.
    where = all ? "" : project;
  useEffect(() => {
    found(undefined);
    fail("");
    look(text.length > 1);
    if (text.length < 2) return;
    let current = true;
    const t = setTimeout(async () => {
      try {
        const v = await room.call("search", { text, all: !where });
        if (current) found(Array.isArray(v) ? v : v.hits);
      } catch (e) {
        if (current) fail(problem(e));
      }
      if (current) look(false);
    }, 350);
    return () => {
      current = false;
      clearTimeout(t);
    };
  }, [text, where]);

  const tasks = data?.tasks;
  const groups = useMemo(() => arrange(tasks || []), [tasks]);
  const named = text && !all ? (tasks || []).filter((t) => finds(t.title, text)) : [];
  // The request a title was made of would only say the same twice.
  const inside = hits?.filter((h) => !named.some((t) => t.id === h.task) || !finds(h.text, h.title));
  const rows = (list: Thread[]) => <Threads {...{ list, room, open }} />;
  return (
    <>
      <div className="railHead">
        <img src={logo} alt="" />
        <strong>Memory Hub</strong>
        {data?.companion && (
          <IconButton size="s" label="Về trang chính" onClick={() => go("#home")}>
            <House />
          </IconButton>
        )}
        <IconButton size="s" className="leftToggle" label="Thu gọn thanh bên" onClick={hide}>
          <PanelLeftClose />
        </IconButton>
      </div>
      <Projects room={room} />
      <Button wide kind={plain ? "plain" : "primary"} icon={<SquarePen />} onClick={() => open("")}>
        Cuộc trò chuyện mới
      </Button>
      <SearchBox
        label="Tìm cuộc trò chuyện"
        value={query}
        onChange={(v) => {
          search(v);
          if (!v.trim()) widen(false);
        }}
        busy={looking}
      />
      <nav className="railList" aria-label="Các cuộc trò chuyện">
        {!data ? (
          <Waiting lines={5} />
        ) : text ? (
          <>
            {all && (
              <button type="button" className="railRow" autoFocus onClick={() => widen(false)}>
                <ArrowLeft />
                <span>Chỉ tìm trong dự án này</span>
              </button>
            )}
            {!!named.length && rows(named)}
            {!!inside?.length && (
              <>
                <h2>{all ? "Trong mọi dự án" : "Trong nội dung"}</h2>
                <ul className="threads">
                  {inside.map((h) => (
                    <li key={h.id || h.task}>
                      <button type="button" className="hit" onClick={() => open(h.task, h.id, h.project)}>
                        <b>{h.title}</b>
                        {h.text && <span>{h.text}</span>}
                        <small>{(all ? h.project + " · " : "") + relative(h.at)}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {!named.length && inside && !inside.length && (
              <p className="faint">
                Không tìm thấy “{text}” trong {all ? "dự án nào" : project}.
              </p>
            )}
            {error && <p className="faint">{error}</p>}
            {!all && hits && data.projects.length > 1 && (
              <button type="button" className="railRow" onClick={() => widen(true)}>
                <Folders />
                <span>Tìm trong mọi dự án</span>
              </button>
            )}
          </>
        ) : (
          <>
            {groups.map(([name, list]) =>
              name === "Từ ứng dụng khác" ? (
                <div key={name} className="apart">
                  <Fold title={name + " · " + list.length} open={!groups[1] || list.some((t) => t.id === task)}>
                    {rows(list)}
                  </Fold>
                  <IconButton size="s" label="Xóa cả nhóm" disabled={room.busy} onClick={() => void clear(list, room)}>
                    <Trash2 />
                  </IconButton>
                </div>
              ) : (
                <section key={name} aria-label={name}>
                  <h2>{name}</h2>
                  {rows(list)}
                </section>
              ),
            )}
            {!groups.length && !data.loading && <p className="faint">Chưa có cuộc trò chuyện nào trong {project}.</p>}
            {data.loading && !groups.length && <Waiting lines={4} />}
          </>
        )}
      </nav>
      <div className="railFoot">
        <SyncLine data={data} go={go} />
        <Account me={me} go={go} />
      </div>
    </>
  );
}

const DAY = 86400000;
// What needs the owner comes first, then what is still running, then by age.
function arrange(tasks: Thread[]): [string, Thread[]][] {
  const today = new Date().setHours(0, 0, 0, 0);
  const place = (t: Thread) =>
    t.state === "approval" || t.needsApproval || ["review", "pending"].includes(t.state)
      ? 0
      : ["working", "remote", "waiting"].includes(t.state)
        ? 1
        : t.imported
          ? 6
          : t.at >= today
            ? 2
            : t.at >= today - DAY
              ? 3
              : t.at >= today - 7 * DAY
                ? 4
                : 5;
  const names = ["Cần bạn", "Đang chạy", "Hôm nay", "Hôm qua", "7 ngày qua", "Cũ hơn", "Từ ứng dụng khác"];
  const list = names.map((n) => [n, []] as [string, Thread[]]);
  for (const t of tasks) list[place(t)][1].push(t);
  return list.filter(([, all]) => all.length);
}

const marks: Record<string, [ReactNode, string]> = {
  working: [<Spinner />, "Đang chạy"],
  remote: [<Monitor className="wait" />, "Đang chạy trên máy khác"],
  waiting: [<Monitor className="wait" />, "Chờ máy khác"],
  approval: [<ShieldCheck className="warn" />, "Cần bạn duyệt"],
  pending: [<ShieldCheck className="warn" />, "Cần bạn duyệt"],
  review: [<TriangleAlert className="warn" />, "Cần bạn kiểm tra"],
  failed: [<CircleAlert className="bad" />, "Chưa xong"],
  partial: [<TriangleAlert className="warn" />, "Còn phần chưa xong"],
  unverified: [<TriangleAlert className="warn" />, "Chưa đạt kiểm tra"],
};
export const threadActions = (t: Thread, room: Room, rename: () => void) => [
  { label: "Đổi tên", run: rename },
  {
    label: "Xóa",
    danger: true,
    disabled: ["working", "remote", "waiting"].includes(t.state),
    run: async () => {
      const yes = await ask({
        title: "Xóa cuộc trò chuyện này?",
        text: "“" + t.title + "” sẽ mất trên mọi máy. Những điều đã ghi nhớ vẫn còn.",
        action: "Xóa",
        danger: true,
      });
      if (!yes) return;
      if (await room.act(() => room.call("delete", { task: t.id }))) if (t.id === room.task) room.pick("");
    },
  },
];
// The whole group at once. Only what the list showed when it was asked goes.
async function clear(list: Thread[], room: Room) {
  const n = list.length + " cuộc trò chuyện",
    ids = list.map((t) => t.id);
  const yes = await ask({
    title: "Xóa " + n + " từ ứng dụng khác?",
    text: "Chúng mất trong Hub trên mọi máy và không lấy lại được. Bản gốc trong ứng dụng kia và những điều đã ghi nhớ vẫn còn.",
    action: list.length > 1 ? "Xóa cả " + list.length + " cuộc" : "Xóa",
    danger: true,
  });
  if (!yes) return;
  const done = await room.act(async () => {
    for (let i = 0; i < ids.length; i += 500) await room.call("delete", { task: "", tasks: ids.slice(i, i + 500) });
  });
  if (!done) return;
  if (ids.includes(room.task)) room.pick("");
  toast("Đã xóa " + n + ".");
}
// Thousands may come from another app. Drawing them all makes the page slow.
export function Threads({ list, room, open }: { list: Thread[]; room: Room; open: Props["open"] }) {
  const [most, raise] = useState(100),
    rest = list.length - most;
  return (
    <>
      <ul className="threads">
        {list
          .filter((t, i) => i < most || t.id === room.task)
          .map((t) => (
            <ThreadRow key={t.id} {...{ t, room, open }} on={t.id === room.task} />
          ))}
      </ul>
      {rest > 0 && (
        <button type="button" className="railRow" onClick={() => raise(most + 200)}>
          <ChevronDown />
          <span>Xem thêm {Math.min(rest, 200)} cuộc</span>
        </button>
      )}
    </>
  );
}
function ThreadRow({ t, room, open, on }: { t: Thread; room: Room; open: Props["open"]; on: boolean }) {
  const [naming, name] = useState(false);
  const mark = marks[t.needsApproval ? "approval" : t.state];
  if (naming)
    return (
      <li>
        <Rename t={t} room={room} done={() => name(false)} />
      </li>
    );
  return (
    <li className={cx("thread", on && "on")}>
      <button type="button" aria-current={on ? "page" : undefined} onClick={() => open(t.id)}>
        <span className="threadTitle">{t.title}</span>
        {mark && (
          <span className="threadMark" data-tip={mark[1]}>
            {mark[0]}
            <span className="sr">{mark[1]}</span>
          </span>
        )}
      </button>
      <Menu size="s" label={"Tùy chọn · " + t.title} items={threadActions(t, room, () => name(true))}>
        <Ellipsis />
      </Menu>
    </li>
  );
}
export function Rename({ t, room, done }: { t: Thread; room: Room; done: () => void }) {
  const [text, write] = useState(t.title),
    over = useRef(false),
    form = useRef<HTMLFormElement>(null);
  // The keyboard goes back to the menu it came from.
  function leave() {
    const at = form.current?.parentElement;
    done();
    requestAnimationFrame(() => at?.querySelector<HTMLElement>(":scope > [aria-haspopup]")?.focus());
  }
  async function save(end = done) {
    if (over.current) return;
    over.current = true;
    const next = text.trim();
    if (next && next !== t.title) await room.act(() => room.call("rename", { task: t.id, text: next }));
    end();
  }
  return (
    <form
      ref={form}
      className="rename"
      onSubmit={(e) => {
        e.preventDefault();
        void save(leave);
      }}
    >
      <Input
        label="Tên cuộc trò chuyện"
        hideLabel
        autoFocus
        maxLength={80}
        value={text}
        onChange={write}
        onFocus={(e) => e.target.select()}
        onBlur={() => void save()}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          e.stopPropagation();
          over.current = true;
          leave();
        }}
      />
    </form>
  );
}

export function Projects({ room }: { room: Room }) {
  const [open, show] = useState(false),
    [query, search] = useState(""),
    [name, write] = useState<string>(),
    button = useRef<HTMLButtonElement>(null);
  const all = room.data?.projects || [room.project];
  const list = all.filter((p) => finds(p, query));
  const close = (back = true) => {
    show(false);
    search("");
    write(undefined);
    if (back) button.current?.focus();
  };
  async function create() {
    const next = name?.trim();
    if (!next) return;
    if (all.includes(next)) return room.change(next), close(false);
    // A hidden project of the same name comes back under its own spelling.
    let made = next;
    if (await room.act(async () => void (made = (await room.call("project", { task: "", project: next })).project))) {
      room.change(made);
      close(false);
    }
  }
  return (
    <>
      <button
        ref={button}
        type="button"
        className={cx("select projectPick", open && "on")}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={"Dự án: " + room.project}
        onClick={() => (open ? close() : show(true))}
      >
        <Folder />
        <span>{room.project}</span>
        <ChevronDown className="chevron" />
      </button>
      {open && (
        <Popover anchor={button} close={close} fit role="dialog" aria-label="Chọn dự án" className="projects">
          {all.length > 7 && <SearchBox label="Tìm dự án" value={query} onChange={search} autoFocus />}
          <ul>
            {list.map((p) => (
              <li key={p}>
                <button
                  type="button"
                  className="option"
                  aria-current={p === room.project || undefined}
                  onClick={() => {
                    if (p !== room.project) room.change(p);
                    close(false);
                  }}
                >
                  <Folder />
                  <span>{p}</span>
                </button>
              </li>
            ))}
          </ul>
          {name === undefined ? (
            <button type="button" className="option apart" onClick={() => write(query)}>
              <Plus />
              <span>Dự án mới</span>
            </button>
          ) : (
            <form
              className="newProject"
              onSubmit={(e) => {
                e.preventDefault();
                void create();
              }}
            >
              <Input label="Tên dự án mới" hideLabel autoFocus placeholder="Tên dự án" maxLength={80} value={name} onChange={write} />
              <Button kind="primary" type="submit" busy={room.busy} disabled={!name.trim()}>
                Tạo
              </Button>
            </form>
          )}
        </Popover>
      )}
    </>
  );
}

// One line that says whether files are safe on every machine. The state comes
// first, because a long name is cut at its end.
export function syncState(machines: Machine[] = [], memoryOnly = false): { text: string; tone?: Tone } {
  if (memoryOnly) {
    const live = machines.filter((m) => m.live && !m.me);
    return { text: "Bộ nhớ chung" + (live.length ? " · " + (live.length === 1 ? live[0].name : live.length + " máy khác") : ""), tone: "good" };
  }
  if (!machines.length) return { text: "Đồng bộ với máy tính" };
  const sick = machines.find((m) => m.live && m.issue),
    waiting = machines.reduce((n, m) => n + m.waiting, 0),
    live = machines.filter((m) => m.live),
    synced = live.filter((m) => m.files);
  const of = (list: Machine[]) => " · " + (list.length === 1 ? list[0].name : list.length + " máy");
  if (sick) return { text: "Cần kiểm tra · " + sick.name, tone: "warn" };
  if (waiting) return { text: waiting + " tệp cần bạn chọn", tone: "warn" };
  if (synced.length) return { text: "Đang đồng bộ" + of(synced), tone: "good" };
  return { text: (live.length ? "Chưa đồng bộ" : "Ngoại tuyến") + of(live.length ? live : machines) };
}
export function SyncLine({ data, go }: { data?: View; go: Props["go"] }) {
  if (!data) return null;
  const { issue, full, online } = data,
    told = full || (online && issue),
    now = full
      ? { text: "Web đã hết chỗ lưu", tone: "bad" as Tone }
      : issue
        ? { text: online ? "Chưa sao lưu được" : "Đang nối lại máy chủ", tone: "warn" as Tone }
        : syncState(data.machines, data.memoryOnly);
  return (
    <button type="button" className="railRow" onClick={() => go("#settings/sync")} data-tip={told ? issue : undefined}>
      <FolderSync />
      <span>{now.text}</span>
      <i className={cx("dot", now.tone)} />
    </button>
  );
}
function Account({ me, go }: { me?: Me; go: Props["go"] }) {
  const { dark } = useTheme();
  return (
    <div className="railRow railMe">
      <button type="button" onClick={() => go("#settings")}>
        <Settings2 />
        <span>
          Cài đặt
          {me?.email && <small>{me.email}</small>}
        </span>
      </button>
      <IconButton
        size="s"
        label={dark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
        onClick={() => setTheme(dark ? "light" : "dark")}
      >
        {dark ? <Sun /> : <Moon />}
      </IconButton>
      {me?.email && (
        <IconButton size="s" label={me.out.label} onClick={me.out.run}>
          <LogOut />
        </IconButton>
      )}
    </div>
  );
}
