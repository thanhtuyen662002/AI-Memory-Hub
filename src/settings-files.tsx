// The projects, where their work runs, and the files the AIs on the VPS work with.
import { Edited } from "./origin";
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
import { Group, Line, Lines, Opens, Soon } from "./settings-parts";
import { Upload, choose, dropped, names } from "./settings-upload";
import {WorkSettings} from "./workload";
import {Pictures} from "./pictures";
import {ExtensionSettings} from "./extensions";
import {SqlSettings} from "./sql";
import {derive} from "../enterprise/crypto.mjs";
import {account} from "./this-pc";
import { hosted } from "./transport";
import { Button, Check, Secret, Dialog, Empty, Input, Menu, Notice, SearchBox, Segmented, Select, Waiting, ask, cx, toast } from "./ui";
import { said, useAct, weight, type Vps, type VpsState } from "./vps";
import { pack } from "./zip";

export function Files({ room, vps, go }: { room: Room; vps: VpsState; go: (at: string) => void }) {
  const { data, error } = vps,
    // Files from the time when the VPS had them. They can still be fetched and deleted.
    old = hosted && !!room.data?.memoryOnly;
  return (
    <>
      <Projects room={room} />
      {!data ? (
        old ? null : error ? <Lost error={error} /> : <Waiting lines={5} />
      ) : data.offline ? (
        !old && <Lost />
      ) : (
        <>
          {error && <Notice tone="warn">{error}</Notice>}
          {!room.data?.memoryOnly && <Place key={room.project + "/place"} data={data} room={room} vps={vps} />}
          {!hosted && room.data?.here && room.data.projectAccess && room.data.folder && (
            <div className="setParts" key={room.project+room.data.folder}>
              <ProjectAccess data={data} room={room} />
              <WorkSettings key={String(room.data.projectAccess.auto)} project={room.project} folder={room.data.folder} data={data} working={room.data.tasks.some(t=>t.state==="working")}/>
              <Pictures call={room.call} folder={room.data.folder} device={data.local.device}/>
              <ExtensionSettings locked={room.data.projectAccess.level!=="draft"} project={room.project} folder={room.data.folder} device={data.local.device}/>
              <SqlSettings project={room.project} folder={room.data.folder} device={data.local.device}/>
            </div>
          )}
          {!hosted && <Edited key={room.project + "/edited"} room={room} />}
          {(!old || !!data.files.length) && <Stored key={room.project} data={data} room={room} vps={vps} go={go} old={old} />}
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
      hint={hosted && room.data?.memoryOnly ? "Mỗi dự án có ghi nhớ và bản tóm tắt riêng." : "Mỗi dự án có tệp, cuộc trò chuyện và ghi nhớ riêng."}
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
                hint: "Mọi thứ bên trong vẫn còn",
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
        <Lines label="Các dự án đã ẩn">
          <Line icon={<EyeOff />} title={hidden.length + " dự án đã ẩn"} hint="Tệp, cuộc trò chuyện và ghi nhớ bên trong vẫn còn.">
            <Opens label="Xem" name={"Dự án đã ẩn · " + hidden.length} title="Dự án đã ẩn">
              <Lines label="Dự án đã ẩn">
                {hidden.map((p) => (
                  <Line key={p} title={p}>
                    <Button size="s" disabled={busy} onClick={() => save({ project: p, hidden: false })}>
                      Hiện lại
                    </Button>
                  </Line>
                ))}
              </Lines>
            </Opens>
          </Line>
        </Lines>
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
  // When the AIs are done, a refusal is no longer true.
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
      <Soon room={room} kind="target" of={room.project} />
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

function Stored({ data, room, vps, go, old }: { data: Vps; room: Room; vps: VpsState; go: (at: string) => void; old?: boolean }) {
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
          {old ? <p>Không lấy lại được. Tệp trên máy của bạn không bị ảnh hưởng.</p> : !!room.data?.machines?.length && <p>Máy đang đồng bộ dự án này cũng xóa theo và giữ lại một bản sao.</p>}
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
        title={old ? "Tệp cũ của " + room.project + " trên VPS" : data.here ? "Tệp của dự án" : "Tệp trên VPS"}
        hint={
          old
            ? files.length + " tệp, " + weight(files.reduce((n, f) => n + f.bytes, 0)) + ". VPS không nhận tệp mới nữa. Tải về máy nếu bạn còn cần."
            : files.length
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
              {room.data?.memoryOnly ? "Thư mục & máy" : "Mở Đồng bộ"}
            </Button>
          )
        }
      >
        {error && <Notice tone="bad">{error}</Notice>}
        <div
          className={cx("fileBox", over && "over")}
          {...(hosted && !old && {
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
                    {hosted && !old && <Add add={add} />}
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
                  {data.here
                    ? "Chép tệp vào thư mục của dự án, hoặc chọn thư mục đang chứa mã nguồn."
                    : synced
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
          {withheld.length > 6 && (
            <div>
              <Opens label={"Xem cả " + withheld.length + " mục"} title={"AI không thấy " + withheld.length + " mục"} size="l">
                {names(withheld)}
              </Opens>
            </div>
          )}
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

function ProjectAccess({data,room}:{data:Vps;room:Room}){
  const state=room.data!.projectAccess!, folder=room.data!.folder;
  const [full,setFull]=useState(false),[password,type]=useState(""),[warning,warn]=useState(false);
  const [code,enter]=useState("");
  const [profile,pick]=useState(""),[waiting,wait]=useState(false),[message,show]=useState("");
  const ready=data.profiles.filter(p=>p.enabled!==false && p.state==="ready" && !["api","token"].includes(p.method) &&
    ["codex","antigravity","claudecode"].includes(p.agent));
  const active=waiting || state.level==="full",working=!!room.data!.tasks.some(t=>t.state==="working");
  function reset(){type("");enter("");warn(false);pick("");setFull(false);}
  async function change(level:string){
    if(level==="full" && !full){setFull(true);return;}
    if(level==="auto" && !(await ask({title:"Cho AI tự làm trong "+room.project+"?",text:"Hub tự duyệt kế hoạch, làm tới khi xong (tối đa 8 giờ mỗi lượt) và tự lưu vào thư mục dự án, bạn không phải bấm. Tệp vẫn được kiểm thử và AI khác soát trước khi lưu, và bạn hoàn tác được 5 lần lưu gần nhất. Nếu Docker đang mở, AI được chạy lệnh và tải gói trong đó.",action:"Cho tự làm"})))return;
    const recovering=level==="recover",undo=level==="undo" || recovering;
    if(recovering && !(await ask({title:"Đã đóng cửa sổ AI?",text:"Mọi tệp thay đổi từ lúc lập mốc, kể cả tệp bạn tự sửa, sẽ được tính vào lần hoàn tác. Chỉ tiếp tục nếu AI đã dừng.",action:"So lại tệp"})))return;
    if(undo && !recovering && !(await ask({title:"Hoàn tác lần làm trực tiếp?",text:"Khôi phục các tệp thuộc mốc gần nhất trong thư mục này. Tệp mới thuộc mốc sẽ bị xóa.",action:"Hoàn tác",danger:true})))return;
    wait(true);
    show("");
    const params={project:room.project,folder,device:data.local.device,
      ...(undo?{confirmed:true,recover:recovering}:level==="full"?{level,profile,warning}:{level})};
    reset();
    try{
      if(level==="full"){
        const auth=await account("projectChallenge",{project:room.project});
        if(auth.bytes>1e10 && !(await ask({title:"Sao chép "+weight(auth.bytes)+"?",text:"Cần đủ chỗ cho bản sao và mốc hoàn tác.",action:"Cho phép"})))return;
        Object.assign(params,{approvedBytes:auth.bytes});
        if(auth.device!==data.local.device)throw Error("Máy đã đổi.");
        if(auth.otp && !/^\d{6}$/.test(code))throw Error("Cần mã 6 chữ số từ ứng dụng xác thực.");
        const {proof}=await derive(password,auth.salt,auth.email);
        Object.assign(params,{proof,code});
      }
      const send=(more={})=>account(undo?"undoDirect":"projectAccess",{...params,...more});
      let result;
      try{result=await send();}
      catch(e){
        // Files the owner changed since stay. The others can still go back.
        if(!undo || recovering || !/^Tệp đã đổi sau khi AI làm/.test(said(e)))throw e;
        if(!(await ask({title:"Hoàn tác các tệp còn lại?",text:said(e)+" Hub giữ nguyên các tệp này và khôi phục những tệp còn lại.",action:"Hoàn tác phần còn lại",danger:true})))return;
        result=await send({rest:true});
      }
      show(recovering?"Đã so lại "+result.count+" tệp. Chưa hoàn tác.":undo?"Đã hoàn tác "+result.count+" tệp.":level==="full"?"Đã kết thúc. Có "+result.count+" tệp thay đổi trong mốc.":working && level==="read"?"Đã lưu. Từ bây giờ không gì được lưu vào thư mục dự án. Bản nháp đang làm vẫn còn.":"Đã lưu.");
    }catch(e){show(said(e));}finally{wait(false);}
  }
  return <Group title="Quyền AI trên máy này" hint={"Chỉ áp dụng cho "+room.project+" trên máy đang mở."}>
    <Segmented cards label="Mức quyền" disabled={active} value={state.auto?"auto":state.level} onChange={v=>void change(v)}
      options={[
        {value:"read",label:"Chỉ đọc",hint:"AI xem tệp và trả lời, không sửa gì."},
        {value:"draft",label:"Bản nháp",hint:"AI sửa trong một bản sao. Bạn duyệt kế hoạch và bấm Lưu."},
        {value:"auto",label:"Tự làm",hint:"Hub tự duyệt, tự làm tiếp và tự lưu, bạn không phải ngồi chờ. Hub chỉ hỏi khi cần tài khoản tính phí, chạy câu lệnh SQL, đổi tệp có mật khẩu, hoặc khi AI soát chưa đồng ý."},
        {value:"full",label:"Toàn quyền",hint:"AI làm thẳng trong thư mục thật, trong một cửa sổ riêng do bạn mở."}]} />
    {full && <Dialog title={"Mở cửa sổ toàn quyền cho "+room.project+"?"} close={reset} foot={<>
      <Button onClick={reset}>Hủy</Button>
      {!!ready.length && <Button kind="danger" disabled={!warning || !profile || !password} onClick={()=>void change("full")}>Mở cửa sổ AI</Button>}
    </>}><div className="formStack">
      <Notice tone="warn">AI có thể đọc và sửa mọi thứ trên máy này, kể cả ngoài dự án.</Notice>
      <p>Chỉ mở một phiên trong thư mục thật. Giao việc ở cửa sổ AI và đóng cửa sổ đó khi xong. Đồng bộ sẽ chờ.</p>
      <p>Hub chỉ chặn được thao tác qua công cụ của Hub. Với công cụ riêng của AI, hãy tự kiểm tra trước khi cho sửa dữ liệu thật, gửi, đăng, mua, thanh toán, đẩy Git hoặc xóa ngoài dự án.</p>
      <p>Mốc hoàn tác mới thay mốc trực tiếp cũ, chỉ gồm tệp thuộc bản sao dự án. Hub không khôi phục Git, cơ sở dữ liệu, dữ liệu ngoài dự án, tệp ẩn như .env, tệp khóa và thư mục tạo tự động như bin, obj, build.</p>
      <p style={{overflowWrap:"anywhere"}}>{folder}</p>
      {working && <Notice>AI đang làm việc. Đợi xong hoặc bấm Dừng rồi mở cửa sổ này, vì hai bên cùng sửa một thư mục.</Notice>}
      {ready.length ? <>
        <Select label="Tài khoản mở cửa sổ AI" value={profile} onChange={pick} options={[{value:"",label:"Chọn tài khoản"},...ready.map(p=>({value:p.id,label:p.name}))]} />
        <Check label="Tôi hiểu và cho phép làm trực tiếp trong phiên này" checked={warning} onChange={warn}/>
        <Secret label="Mật khẩu Hub" autoComplete="current-password" maxLength={256} value={password} onChange={type}/>
        <Secret label="Mã xác minh nếu đã bật" autoComplete="one-time-code" maxLength={6} value={code} onChange={enter}/>
      </> : <p>Hãy đăng nhập bằng chương trình AI trên máy trước.</p>}
    </div></Dialog>}
    {active && <Notice>Đang thực hiện. Đóng cửa sổ AI sau khi xong việc để Hub kiểm tra tệp.</Notice>}
    {state.recover && !active && <Button onClick={()=>void change("recover")}>So lại mốc đang dở</Button>}
    {state.undo && state.level!=="full" && !full && <Button disabled={active} onClick={()=>void change("undo")}>Hoàn tác lần làm trực tiếp</Button>}
    {message && <Notice>{message}</Notice>}
  </Group>;
}
