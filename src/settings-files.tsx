// The projects, where their work runs, and the files the AIs on the VPS work with.
import { useEffect, useRef, useState, type DragEvent } from "react";
import {
  ChevronRight,
  Cloud,
  Download,
  Ellipsis,
  EyeOff,
  FilePlus2,
  FileText,
  FolderSync,
  FolderUp,
  Files as FilesIcon,
  Monitor,
  Plus,
  Trash2,
  Upload as UploadIcon,
} from "lucide-react";
import { tree, type Branch, type Known, type Pick } from "./file-rules";
import { download, finds } from "./hub";
import type { Room } from "./room-state";
import { Lost } from "./settings-accounts";
import { Group, Line, Lines } from "./settings-parts";
import { Upload, choose, dropped, names } from "./settings-upload";
import { hosted } from "./transport";
import { Button, Check, Dialog, Empty, Fold, Input, Menu, Notice, SearchBox, Segmented, Select, Waiting, ask, cx, toast } from "./ui";
import { said, useAct, weight, type Vps, type VpsState } from "./vps";
import { pack } from "./zip";

export function Files({ room, vps, go }: { room: Room; vps: VpsState; go: (at: string) => void }) {
  const { data, error } = vps;
  return (
    <>
      <Projects room={room} />
      {!hosted && room.data?.rights && (
        <Group title="Quyền AI trên máy này" hint={room.data.rights.blocked}>
          <Segmented cards label="Mức quyền của dự án" value="read" onChange={() => {}} disabled
            options={[{ value:"read", label:"Chỉ đọc và đề xuất" }, { value:"draft", label:"Làm trong bản nháp" },
              { value:"auto", label:"Tự lưu khi đạt" }]} />
          <p>Máy chưa chứng minh được lệnh chỉ đọc trong bản nháp. Hub vẫn đọc và tìm trong danh mục khi chưa bật lệnh.</p>
          <Button disabled>Bật chạy lệnh an toàn</Button>
          {room.data.rights.canRevoke && <Button onClick={() => void room.act(() => room.call("lowerRights"))}>
            Hủy quyền đã cấp trước đây
          </Button>}
        </Group>
      )}
      {data?.devices.filter(d => d.rights==="read" && d.id!==data.local.device && (d.rightProjects?.includes(data.local.id) || d.projects.includes(data.local.id) || d.mirror?.some(m=>m.project===data.local.id)))
        .map(d => <Group key={d.id} title={"Quyền AI trên " + d.name}><p>Chỉ đọc và đề xuất</p>
          {!d.live && <p>Máy đang ngoại tuyến. Chưa thể cấp thêm quyền.</p>}</Group>)}
      {!data ? (
        error ? <Lost error={error} /> : <Waiting lines={5} />
      ) : data.offline ? (
        <Lost />
      ) : (
        <>
          {error && <Notice tone="warn">{error}</Notice>}
          <Place key={room.project + "/place"} data={data} room={room} vps={vps} />
          <Stored key={room.project} data={data} room={room} vps={vps} go={go} />
        </>
      )}
    </>
  );
}

function Projects({ room }: { room: Room }) {
  const [adding, add] = useState(false),
    [name, set] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const all = room.data?.projects || [room.project],
    hidden = room.data?.hidden || [];
  const save = async (values: Record<string, unknown>) => {
    wait(true);
    fail("");
    try {
      return (await room.call("project", { task: "", ...values })) as { project: string };
    } catch (e) {
      fail(said(e));
    } finally {
      wait(false);
    }
  };
  async function create() {
    if (!name.trim()) return fail("Nhập tên dự án.");
    const made = await save({ project: name.trim() });
    if (!made) return;
    room.change(made.project);
    if (hidden.includes(made.project)) toast(made.project + " từng bị ẩn. Đã hiện lại với mọi thứ bên trong.");
    add(false);
    set("");
  }
  async function hide(project: string) {
    if (!(await save({ project, hidden: true }))) return;
    room.change("Cá nhân");
    toast("Đã ẩn " + project + ".", "good", {
      label: "Hoàn tác",
      run: () => void save({ project, hidden: false }).then((ok) => ok && room.change(project)),
    });
  }
  return (
    <Group
      title="Dự án"
      hint="Mỗi dự án có tệp, cuộc trò chuyện và ghi nhớ riêng."
      action={
        <Button icon={<Plus />} onClick={() => (fail(""), add(true))}>
          Dự án mới
        </Button>
      }
    >
      <div className="toolbar">
        <Select
          className="grow"
          label="Dự án đang mở"
          hideLabel
          value={room.project}
          options={[...new Set([...all, room.project])].map((p) => ({ value: p, label: p }))}
          onChange={room.change}
        />
        {room.project !== "Cá nhân" && (
          <Menu
            label={"Tùy chọn cho " + room.project}
            disabled={busy}
            items={[
              {
                label: "Ẩn dự án này",
                hint: "Tệp và cuộc trò chuyện vẫn còn",
                icon: <EyeOff />,
                run: () => void hide(room.project),
              },
            ]}
          >
            <Ellipsis />
          </Menu>
        )}
      </div>
      {!adding && error && <Notice tone="bad">{error}</Notice>}
      {!!hidden.length && (
        <Fold title={"Dự án đã ẩn · " + hidden.length}>
          <Lines label="Dự án đã ẩn">
            {hidden.map((p) => (
              <Line key={p} title={p}>
                <Button size="s" disabled={busy} onClick={() => save({ project: p, hidden: false })}>
                  Hiện lại
                </Button>
              </Line>
            ))}
          </Lines>
        </Fold>
      )}
      {adding && (
        <Dialog
          title="Dự án mới"
          size="s"
          close={() => (add(false), fail(""))}
          foot={
            <>
              <Button onClick={() => (add(false), fail(""))}>Hủy</Button>
              <Button kind="primary" busy={busy} onClick={create}>
                Tạo dự án
              </Button>
            </>
          }
        >
          <Input
            label="Tên dự án"
            data-focus
            value={name}
            maxLength={80}
            error={error}
            onChange={(v) => (set(v), fail(""))}
            onKeyDown={(e) => e.key === "Enter" && void create()}
          />
        </Dialog>
      )}
    </Group>
  );
}

// Only worth a question when there is more than one place.
function Place({ data, room, vps }: { data: Vps; room: Room; vps: VpsState }) {
  const { busy, error, fail, act } = useAct(vps);
  const { target, device, id } = data.local;
  const working = !!room.data?.tasks.some((t) => t.state === "working");
  // The Hub refuses while the AIs work here. When they are done, its reason is no longer true.
  useEffect(() => {
    if (!working) fail("");
  }, [working]);
  const on = (d: Vps["devices"][number]) => d.live ?? Date.now() - d.at < 35000;
  const spots = [
    ...(hosted ? [] : [{ value: "local", label: "Máy này", hint: room.data?.companion ? "AI chạy tại đây, bằng tài khoản đăng nhập trên máy này" : "Dùng AI cài trên máy này", icon: <Monitor /> }]),
    { value: "cloud", label: "VPS", hint: "Chạy cả khi máy của bạn tắt", icon: <Cloud /> },
    ...data.devices
      .filter((d) => d.id !== device && d.projects.includes(id) && on(d))
      .map((d) => ({ value: d.id, label: d.name, hint: "Đọc thư mục trên máy đó và trả lời, không sửa tệp", icon: <Monitor /> })),
  ];
  const lost = !spots.some((s) => s.value === target),
    name = room.data?.targetName || "Máy đã chọn",
    closed = data.devices.some((d) => d.id === target && on(d));
  if (lost) spots.push({ value: target, label: name, hint: closed ? "Không nhận việc của dự án này" : "Đang ngoại tuyến", icon: <Monitor /> });
  if (spots.length < 2) return null;
  return (
    <Group title="Nơi AI làm việc" hint="Áp dụng từ tin nhắn tiếp theo của dự án này.">
      {lost && (
        <Notice tone="warn">
          {closed
            ? name + " đang mở nhưng không nhận việc của dự án này. Hãy bật nhận việc trên máy đó, hoặc chọn nơi khác."
            : name + " đang ngoại tuyến. Hãy mở máy đó, hoặc chọn nơi khác để làm ngay."}
        </Notice>
      )}
      {error && <Notice tone="bad">{error}</Notice>}
      <Select
        label="Nơi AI làm việc"
        hideLabel
        disabled={!!busy}
        value={target}
        options={spots}
        onChange={(target) => void act("place", () => room.chooseTarget(target))}
      />
    </Group>
  );
}

function Stored({ data, room, vps, go }: { data: Vps; room: Room; vps: VpsState; go: (at: string) => void }) {
  const { files, withheld = [] } = data;
  const { busy, error, fail, act } = useAct(vps);
  const [text, search] = useState(""),
    [chosen, set] = useState<Set<string>>(new Set()),
    [picks, pick] = useState<Pick[]>(),
    [reading, read] = useState(""),
    [over, hover] = useState(false);
  // The texts of one revision, asked for once.
  const texts = useRef<{ revision: string; job: Promise<Map<string, string>> }>(undefined);
  const all = () => {
    if (texts.current?.revision !== data.revision) {
      const job = vps.ask("download").then((v) => new Map<string, string>(v.files.map((f: { path: string; text: string }) => [f.path, f.text])));
      job.catch(() => (texts.current = undefined));
      texts.current = { revision: data.revision, job };
    }
    return texts.current.job;
  };
  // A sync may have removed a file that is still ticked.
  const marked = files.filter((f) => chosen.has(f.path));
  const mark = (list: Known[], on: boolean) => {
    const next = new Set(marked.map((f) => f.path));
    for (const f of list) on ? next.add(f.path) : next.delete(f.path);
    set(next);
  };
  const save = (list: Known[]) =>
    act("save", async () => {
      const map = await all();
      const found = list.flatMap((f) => (map.has(f.path) ? [{ path: f.path, text: map.get(f.path)! }] : []));
      if (found.length === 1) download(found[0].path.split("/").at(-1)!, found[0].text, "text/plain;charset=utf-8");
      else download(room.project + ".zip", pack(found), "application/zip");
    });
  async function remove() {
    const n = marked.length + " tệp";
    const yes = await ask({
      title: "Xóa " + n + " trên VPS?",
      text: (
        <>
          {names(marked.slice(0, 5))}
          {marked.length > 5 && <p>và {marked.length - 5} tệp khác.</p>}
          {!!room.data?.machines?.length && <p>Máy đang đồng bộ dự án này cũng xóa theo và giữ lại một bản sao.</p>}
        </>
      ),
      action: "Xóa " + n,
      danger: true,
    });
    if (yes && (await act("remove", () => vps.ask("upload", { base: data.revision, confirm: true, files: [], remove: marked.map((f) => f.path) }), "Đã xóa " + n + ".")))
      set(new Set());
  }
  const add = (folder: boolean) => void choose(folder).then((x) => x.length && pick(x));
  const drop = (e: DragEvent) => {
    e.preventDefault();
    hover(false);
    dropped(e).then(
      (x) => x.length && pick(x),
      () => fail("Máy không mở được thư mục này."),
    );
  };
  const shown = text.trim() ? files.filter((f) => finds(f.path, text)) : files;
  // A PC brings the files here by itself. On a PC, only its own folder counts.
  const synced = data.devices.some((d) => (hosted || d.id === data.local.device) && d.mirror?.some((m) => m.project === data.local.id));
  const row = { chosen, mark: hosted ? mark : undefined, open: hosted ? read : undefined };
  return (
    <>
      <Group
        title={data.here ? "Tệp của dự án" : "Tệp trên VPS"}
        hint={
          files.length
            ? files.length +
              " tệp, " +
              weight(files.reduce((n, f) => n + f.bytes, 0)) +
              (hosted || data.here ? ". AI đọc các tệp này và chỉ sửa khi bạn duyệt." : synced ? ". Trên máy này, chúng nằm trong thư mục đồng bộ." : ".")
            : undefined
        }
        action={
          hosted ? (
            !!files.length && (
              <Button icon={<Download />} busy={busy === "save"} onClick={() => save(files)}>
                Tải xuống tất cả
              </Button>
            )
          ) : (
            <Button icon={<FolderSync />} onClick={() => go("sync")}>
              Mở Đồng bộ
            </Button>
          )
        }
      >
        {error && <Notice tone="bad">{error}</Notice>}
        <div
          className={cx("fileBox", over && "over")}
          {...(hosted && {
            onDragOver: (e: DragEvent) => (e.preventDefault(), hover(true)),
            onDragLeave: (e: DragEvent) => !e.currentTarget.contains(e.relatedTarget as Node) && hover(false),
            onDrop: drop,
          })}
        >
          {files.length ? (
            <>
              <div className="toolbar">
                {marked.length ? (
                  <>
                    <b className="grow" role="status">
                      Đã chọn {marked.length} tệp
                    </b>
                    <Button kind="quiet" onClick={() => set(new Set())}>
                      Bỏ chọn
                    </Button>
                    <Button icon={<Download />} busy={busy === "save"} onClick={() => save(marked)}>
                      Tải xuống
                    </Button>
                    <Button kind="danger" icon={<Trash2 />} busy={busy === "remove"} onClick={remove}>
                      Xóa {marked.length} tệp
                    </Button>
                  </>
                ) : (
                  <>
                    <div className="grow">
                      <SearchBox label="Tìm tệp" value={text} onChange={search} />
                    </div>
                    {hosted && <Add add={add} />}
                  </>
                )}
              </div>
              {text.trim() ? (
                shown.length ? (
                  <ul className="fileTree">
                    {shown.map((f) => (
                      <Leaf key={f.path} f={f} name={f.path} {...row} />
                    ))}
                  </ul>
                ) : (
                  <p>Không có tệp nào khớp “{text.trim()}”.</p>
                )
              ) : (
                <Twigs b={tree(files)} open={files.length <= 40} row={row} />
              )}
            </>
          ) : (
            <Empty icon={<FilesIcon />} title={data.here ? "Dự án này chưa có tệp" : "Dự án này chưa có tệp trên VPS"}>
              {hosted ? (
                <>
                  <span>
                    {synced
                      ? "Kéo tệp vào đây, hoặc bỏ vào thư mục của dự án này trên máy. Hub tự đưa lên VPS."
                      : "Kéo tệp hoặc thư mục vào đây. Máy có Hub Windows thì chỉ cần bật Đồng bộ."}
                  </span>
                  <Add add={add} />
                </>
              ) : (
                <span>
                  {synced
                    ? "Bỏ tệp vào thư mục của dự án này trên máy, Hub tự đưa lên VPS."
                    : "Bật Đồng bộ cho dự án này để đưa tệp lên VPS."}
                </span>
              )}
            </Empty>
          )}
        </div>
      </Group>

      {!!withheld.length && (
        <Group
          title={"AI không thấy " + withheld.length + " mục"}
          hint="Hub không đưa cho AI vì lý do ghi kèm. Không có gì bị xóa."
        >
          {names(withheld.slice(0, 6))}
          {withheld.length > 6 && <Fold title={"Xem thêm " + (withheld.length - 6) + " mục"}>{names(withheld.slice(6))}</Fold>}
        </Group>
      )}
      {picks && <Upload picks={picks} project={room.project} vps={vps} close={() => pick(undefined)} />}
      {reading && <Reader path={reading} load={all} close={() => read("")} />}
    </>
  );
}
const Add = ({ add }: { add: (folder: boolean) => void }) => (
  <Menu
    label="Tải lên"
    text
    className="primary"
    items={[
      { label: "Chọn tệp", icon: <FilePlus2 />, run: () => add(false) },
      { label: "Chọn cả thư mục", icon: <FolderUp />, run: () => add(true) },
    ]}
  >
    <UploadIcon />
    <span>Tải lên</span>
  </Menu>
);

type Row = { chosen: Set<string>; mark?: (list: Known[], on: boolean) => void; open?: (path: string) => void };
const inside = (b: Branch): Known[] => [...b.files, ...b.dirs.flatMap(inside)];
const Twigs = ({ b, open, row }: { b: Branch; open: boolean; row: Row }) => (
  <ul className="fileTree">
    {b.dirs.map((d) => (
      <Twig key={d.path} b={d} start={open} row={row} />
    ))}
    {b.files.map((f) => (
      <Leaf key={f.path} f={f} name={f.path.split("/").at(-1)!} {...row} />
    ))}
  </ul>
);
function Twig({ b, start, row }: { b: Branch; start: boolean; row: Row }) {
  const [open, show] = useState(start);
  const files = inside(b),
    all = files.every((f) => row.chosen.has(f.path));
  return (
    <li>
      <div className="fileRow">
        {row.mark && (
          <Check checked={all} label={<span className="sr">Chọn thư mục {b.name}</span>} onChange={(on) => row.mark!(files, on)} />
        )}
        <Button kind="quiet" icon={<ChevronRight className="chevron" />} aria-expanded={open} onClick={() => show(!open)}>
          {b.name}
        </Button>
        <small>{files.length} tệp</small>
      </div>
      {open && <Twigs b={b} open={start} row={row} />}
    </li>
  );
}
const Leaf = ({ f, name, chosen, mark, open }: { f: Known; name: string } & Row) => (
  <li className="fileRow">
    {mark && (
      <Check checked={chosen.has(f.path)} label={<span className="sr">Chọn {name}</span>} onChange={(on) => mark([f], on)} />
    )}
    <Button kind="quiet" icon={<FileText />} disabled={!open} onClick={() => open?.(f.path)}>
      {name}
    </Button>
    <small>{weight(f.bytes)}</small>
  </li>
);
function Reader({ path, load, close }: { path: string; load: () => Promise<Map<string, string>>; close: () => void }) {
  const [text, set] = useState<string>(),
    [error, fail] = useState("");
  useEffect(() => {
    load().then(
      (map) => (map.has(path) ? set(map.get(path)) : fail("Tệp này không còn trên VPS.")),
      (e) => fail(said(e)),
    );
  }, []);
  return (
    <Dialog
      title={path}
      size="l"
      close={close}
      foot={
        text !== undefined && (
          <Button icon={<Download />} onClick={() => download(path.split("/").at(-1)!, text, "text/plain;charset=utf-8")}>
            Tải xuống
          </Button>
        )
      }
    >
      {error ? (
        <Notice tone="bad">{error}</Notice>
      ) : text === undefined ? (
        <Waiting label="Đang mở tệp…" lines={6} />
      ) : (
        <pre className="fileText" tabIndex={0}>
          {text}
        </pre>
      )}
    </Dialog>
  );
}
