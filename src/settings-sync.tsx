// File sync: is everything equal, what needs the owner, and which machines take part.
import { useId, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  CircleAlert,
  CircleCheck,
  CloudUpload,
  Download,
  Ellipsis,
  FilePlus2,
  FileQuestionMark,
  Files,
  Folder,
  FolderOpen,
  FolderSync,
  FolderX,
  Monitor,
  Plus,
  RefreshCw,
  Sparkles,
  TriangleAlert,
  WifiOff,
} from "lucide-react";
import { problem } from "./hub";
import { AddPc, Rename } from "./local-dialogs";
import type { Room } from "./room-state";
import { Group, Line, Lines, Opens, Soon } from "./settings-parts";
import { Choose, Copies, HeldFiles } from "./sync-choices";
import {
  alive,
  decisions,
  large,
  lookedAgain,
  machine,
  present,
  overall,
  placed,
  syncing,
  undecided,
  unsent,
  edition,
  type Device,
  type MirrorState,
  type Place,
  type RootState,
  type Say,
} from "./sync-words";
import { hub, useSync, type Sync, type SyncData } from "./this-pc";
import { hosted } from "./transport";
import { downloadWindows } from "./windows";
import {
  Badge,
  Button,
  Check,
  Dialog,
  Empty,
  Input,
  Menu,
  Notice,
  SearchBox,
  Spinner,
  Switch,
  Waiting,
  ask,
  cx,
  toast,
  type Tone,
} from "./ui";
import "./local.css";

const looks: Record<Say["tone"], ReactNode> = {
  good: <CircleCheck />,
  info: <Sparkles />,
  warn: <TriangleAlert />,
  bad: <CircleAlert />,
  busy: <Spinner />,
  off: <WifiOff />,
};
// The one sentence that answers "is everything all right?".
const State = ({ say, children }: { say: Say; children: ReactNode }) => (
  <div className={cx("syncState", say.tone)}>
    <span className="syncIcon">{looks[say.tone]}</span>
    <div className="lineMain">
      <div className="lineText" role="status">
        <b>{say.text}</b>
        {say.hint && <p>{say.hint}</p>}
      </div>
      <div className="lineSide">{children}</div>
    </div>
  </div>
);
// The colour of a hint in a list. Calm states have none.
const tint = (tone: Say["tone"]): Tone | undefined => (tone === "warn" || tone === "bad" ? tone : undefined);
const report = (say: Say, text = say.text + ".") =>
  toast(text, say.tone === "good" || say.tone === "warn" || say.tone === "bad" ? say.tone : "info");

type Inventory = { localCount:number; heldCount:number; count:number; local:string[]; withheld:{path:string;why:string}[] };
export function OnDisk({project}:{project:string}) {
  const [list,set]=useState<Inventory>(), [message,tell]=useState(""), [page,go]=useState(0), [busy,wait]=useState(false);
  async function inspect(offset=0) {
    wait(true); tell("");
    try { set(await hub("hybrid",{project,action:"inventory",offset})); go(offset); }
    catch(e) { tell(problem(e)); }
    finally { wait(false); }
  }
  const rows=list ? [...list.withheld,...list.local.map(path=>({path,why:"Chỉ có trên máy này"}))] : [];
  return <Group title={"Tệp AI có thể đọc trên máy · "+project} hint="Danh mục tìm kiếm trên máy tối đa 100.000 mục và 500 MB. Bản nháp dùng bản sao riêng.">
    <Button disabled={busy} onClick={()=>void inspect()}>{busy?"Đang kiểm tra…":"Xem tệp trên máy"}</Button>
    <div role="status">{message || (list && (list.count+" tệp đọc được, "+list.localCount+" chỉ trên máy, "+list.heldCount+" mục giữ lại."))}</div>
    {rows.length>0 && <><ul style={{overflowWrap:"anywhere"}}>{rows.map((f,i)=>
      <li key={i}>{f.path} · {f.why}</li>)}</ul>
      {page>0 && <Button disabled={busy} onClick={()=>void inspect(page-30)}>Trang trước</Button>}
      {list && page+30<list.localCount+list.heldCount && <Button disabled={busy} onClick={()=>void inspect(page+30)}>Trang sau</Button>}</>}
  </Group>;
}

export const lostSync = ({ error, load }: Sync) =>
  error ? (
    <Notice tone="bad" action={<Button size="s" onClick={() => void load()}>Thử lại</Button>}>
      {error}
    </Notice>
  ) : (
    <Waiting lines={5} />
  );
export function SyncSection({ room }: { room: Room }) {
  const sync = useSync(room.project),
    { data } = sync;
  if (!data) return lostSync(sync);
  if (hosted) return <Web sync={sync} data={data} />;
  return (
    <>
      <Problem room={room} />
      {data.local.companion && data.local.folder && <OnDisk key={room.project+data.local.folder} project={room.project} />}
      {data.local.root ? (
        <OneFolder sync={sync} data={data} root={data.local.root} project={room.project} />
      ) : (
        <OneProject sync={sync} data={data} room={room} />
      )}
    </>
  );
}

// No room left on the web, or no copy on this PC. The owner has to do something
// about it, so it does not hide in a tip.
export const Problem = ({ room: { data } }: { room: Room }) =>
  data?.issue && (data.full || data.online) ? <Notice tone="warn">{data.issue}</Notice> : null;

/* Machines */

// A name of a machine stays in one piece, also with a dash in it.
const named = (name: string) => <span className="machineName">{name}</span>;
function MachineLine({ d, sync }: { d: Device; sync: Sync }) {
  const say = (sync.data?.local.memoryOnly ? present : machine)(d),
    on = alive(d),
    runs = edition(d.build, sync.data?.newest);
  async function forget() {
    const lost =
      "Nếu máy bị mất hoặc đã cho người khác, hãy " +
      (hosted
        ? "đăng xuất máy trong mục Bảo mật nữa."
        : sync.data?.local.companion
          ? "mở Finora trên web, vào Cài đặt, mục Bảo mật để đăng xuất máy đó."
          : "khóa máy đó trong mục Tài khoản và thành viên trên máy chính.");
    const yes = await ask({
      title: "Gỡ " + d.name + " khỏi danh sách?",
      text: "Tệp trên máy đó giữ nguyên. " + lost,
      action: "Gỡ máy",
      danger: true,
    });
    if (yes) void sync.act("forget", () => sync.call("forgetMachine", { id: d.id }), "Đã gỡ " + d.name + ".");
  }
  return (
    <Line
      icon={<Monitor />}
      title={named(d.name)}
      badge={
        <>
          {on && <Badge tone="good">Trực tuyến</Badge>}
          {runs?.old && <Badge tone="warn">Bản cũ</Badge>}
        </>
      }
      tone={tint(say.tone)}
      hint={[say.text + (say.hint ? ". " + say.hint : ""), runs?.text].filter(Boolean).join(" · ")}
    >
      {/* A machine that is on would come back to the list by itself. */}
      {(hosted || !on) && (
        <Menu
          size="s"
          label={"Tùy chọn · " + d.name}
          disabled={!!sync.busy}
          items={[
            hosted && {
              label: "Đăng xuất máy",
              hint: "Chọn máy trong mục Bảo mật",
              run: () => (location.hash = "#settings/security"),
            },
            !on && { label: "Gỡ khỏi danh sách", danger: true, run: () => void forget() },
          ]}
        >
          <Ellipsis />
        </Menu>
      )}
    </Line>
  );
}
const lostPeers = (
  <Notice tone="warn" quiet>
    Chưa tải được danh sách máy. Hub đang thử lại.
  </Notice>
);
// This PC and the others of the same owner, as the website lists them.
export function Machines({ sync, data }: { sync: Sync; data: SyncData }) {
  const [naming, name] = useState(false),
    [adding, add] = useState(false);
  const { local, devices, noPeers, offline } = data,
    others = noPeers ? [] : devices.filter((d) => d.id !== local.device);
  return (
    <Group
      title="Các máy của bạn"
      hint={
        local.root && !others.length && !noPeers
          ? "Muốn thêm máy: trên máy đó, mở Finora trên web rồi vào Cài đặt, mục " + (local.memoryOnly ? "Máy của bạn" : "Đồng bộ") + "."
          : undefined
      }
    >
      {noPeers && !offline && lostPeers}
      <Lines label="Các máy của bạn">
        <Line icon={<Monitor />} title={named(local.name)} badge={<Badge>Máy này</Badge>} hint={local.update && edition(local.update.at, data.newest)?.text}>
          <Button size="s" onClick={() => name(true)}>
            Đổi tên
          </Button>
        </Line>
        {others.map((d) => (
          <MachineLine key={d.id} d={d} sync={sync} />
        ))}
      </Lines>
      {!local.root && (
        <div className="acts">
          <Button icon={<Plus />} onClick={() => add(true)}>
            Thêm máy
          </Button>
        </div>
      )}
      {naming && (
        <Rename
          title="Đổi tên máy"
          label="Tên máy"
          hint="Tên này hiện trên web và trên các máy khác của bạn."
          max={48}
          name={local.name}
          save={(next) => sync.call("configure", { name: next }).then(sync.reload)}
          close={() => name(false)}
        />
      )}
      {adding && <AddPc member={local.member} close={() => add(false)} />}
    </Group>
  );
}
export function Web({ sync, data }: { sync: Sync; data: SyncData }) {
  const [adding, add] = useState(false),
    [checking, check] = useState(false);
  const { devices, noPeers } = data,
    { memoryOnly } = data.local,
    live = devices.filter((d) => alive(d));
  // Machines look at their files every few seconds. Wait for that round, then
  // tell what it found.
  async function now() {
    check(true);
    const before = devices,
      until = Date.now() + 25000;
    let after: SyncData | undefined;
    do {
      await new Promise((done) => setTimeout(done, 2500));
      after = await sync.load();
    } while (Date.now() < until && !(after && lookedAgain(before, after.devices)));
    check(false);
    if (!after) return;
    const said = syncing(after.devices).map((d) => ({ d, say: machine(d) })),
      // What waits for the owner goes first.
      odd = said.find((x) => x.say.tone === "warn") || said.find((x) => x.say.tone !== "good");
    if (!said.length) toast("Các máy vừa ngoại tuyến. Hub đồng bộ khi máy có mạng lại.", "info");
    else if (odd) report({ ...odd.say, text: odd.d.name + ": " + odd.say.text });
    else toast(said.length > 1 ? said.length + " máy đã khớp." : said[0].d.name + " đã khớp.");
  }
  if (!devices.length && !noPeers)
    return (
      <Group
        title={memoryOnly ? "Trò chuyện với AI trên máy của bạn" : "Dùng cùng một bộ tệp trên mọi máy"}
        hint={
          memoryOnly
            ? "AI chạy trong Hub Windows, ngay trên máy. Mọi máy dùng chung ghi nhớ và bản tóm tắt."
            : "Mỗi máy có một thư mục chung. Hub giữ thư mục đó giống nhau trên các máy và trên VPS, nơi AI làm việc."
        }
      >
        <AddMachine />
        {!memoryOnly && <Rules />}
      </Group>
    );
  return (
    <>
      <Group
        title="Các máy của bạn"
        hint={memoryOnly ? "Máy đang mở tự nhận ghi nhớ và bản tóm tắt mới sau vài giây." : "Máy đang bật tự đồng bộ khoảng 10 giây một lần."}
        action={
          !memoryOnly && !!live.length && (
            <Button kind="primary" icon={<RefreshCw />} busy={checking} onClick={() => void now()}>
              Đồng bộ ngay
            </Button>
          )
        }
      >
        {noPeers ? (
          lostPeers
        ) : (
          <Lines label="Các máy của bạn">
            {devices.map((d) => (
              <MachineLine key={d.id} d={d} sync={sync} />
            ))}
          </Lines>
        )}
        <div className="acts">
          <Button icon={<Plus />} onClick={() => add(true)}>
            Thêm máy
          </Button>
        </div>
      </Group>
      {!memoryOnly && <Rules />}
      {adding && (
        <Dialog title="Thêm máy" close={() => add(false)}>
          <AddMachine />
        </Dialog>
      )}
    </>
  );
}
export function AddMachine() {
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  const windows = /Windows/.test(navigator.userAgent);
  async function get() {
    wait(true);
    fail("");
    try {
      await downloadWindows();
      toast("Đã tải Cai-Hub-Windows.exe.");
    } catch (e) {
      fail(problem(e));
    }
    wait(false);
  }
  return (
    <>
      <ol className="steps">
        <li>
          {windows ? "Tải Hub Windows về máy muốn thêm, khoảng 45 MB." : "Trên máy Windows muốn thêm, mở trang này và tải Hub Windows."}
        </li>
        <li>
          Mở tệp <b>Cai-Hub-Windows.exe</b> vừa tải. Hub tự cài, tạo biểu tượng ở màn hình chính rồi mở ra.
        </li>
        <li>
          Chọn một thư mục trống cho các dự án, bấm <b>Kết nối máy này</b>, rồi bấm <b>Cho phép</b> khi trang này hỏi.
        </li>
      </ol>
      {error && <Notice tone="bad">{error}</Notice>}
      {windows && (
        <div className="acts">
          <Button kind="primary" icon={<Download />} busy={busy} onClick={() => void get()}>
            Tải Hub Windows
          </Button>
        </div>
      )}
      <p className="faint">
        Mỗi máy chỉ làm một lần. Nếu Windows báo “Windows đã bảo vệ PC của bạn”, bấm <b>Thông tin thêm</b> rồi <b>Vẫn chạy</b>.
        Máy đã có Hub thì cài đè được, dữ liệu và đăng nhập giữ nguyên.
      </p>
    </>
  );
}
function Rules({ title = "Tệp nào được đồng bộ?", children }: { title?: string; children?: ReactNode }) {
  return (
    <Lines>
      <Line icon={<FileQuestionMark />} title={title} hint="Loại tệp, cỡ tệp và những tệp Hub giữ lại trên máy.">
        <Opens label="Xem" name={title} title={title} size="l">
          <div className="rules">
            {children}
            <p>
              Hub đồng bộ mã nguồn và tệp văn bản, mỗi tệp đến 400 KB, mỗi dự án đến 600 tệp và 3 MB. Ảnh, PDF, tệp Office, thư
              mục ẩn và tệp có thể chứa mật khẩu ở lại trên máy. AI trên máy có thể đọc thêm tệp đã lọc như .gitignore và các tệp trong .github.
              Khi bạn nêu tên tệp, Hub có thể trích chữ từ CSV, tài liệu Office và một số PDF. Ảnh chưa gửi được cho AI. Tệp có khóa hoặc mật khẩu sẽ bị giữ lại.
            </p>
          </div>
        </Opens>
      </Line>
    </Lines>
  );
}

/* This PC, with one folder for every project */

// A path typed or chosen in the Windows box. A refusal stays next to it. The
// first folder is asked for on the page, another one in a small window.
export function FolderForm({
  label,
  hint,
  start,
  action,
  sync,
  submit,
  title = "",
  about,
  close,
}: {
  label: string;
  hint: string;
  start: string;
  action: string;
  sync: Sync;
  submit: (folder: string) => Promise<unknown>;
  // Of the window, and what to know before a folder is changed.
  title?: string;
  about?: ReactNode;
  close?: () => void;
}) {
  const id = useId();
  const [folder, type] = useState(start),
    [error, fail] = useState(""),
    [picking, pick] = useState(false),
    [busy, wait] = useState(false);
  // Typing, or opening the box again, makes an older answer worthless.
  const turn = useRef(0);
  async function choose() {
    const mine = ++turn.current;
    pick(true);
    try {
      const v = await sync.call("chooseFolder");
      if (mine === turn.current && v.folder) {
        type(v.folder);
        fail("");
      }
    } catch {} // Closed without a choice.
    if (mine === turn.current) pick(false);
  }
  async function save() {
    wait(true);
    fail("");
    try {
      await submit(folder.trim());
      await sync.reload();
      close?.();
    } catch (e) {
      fail(problem(e));
    }
    wait(false);
  }
  const send = folder.trim() && (
    <Button type="submit" form={id} kind="primary" busy={busy}>
      {action}
    </Button>
  );
  const form = (
    <form
      id={id}
      className="folderForm"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {about}
      <Input
        data-focus={!!close || undefined}
        label={label}
        hint={hint}
        error={error}
        value={folder}
        spellCheck={false}
        autoComplete="off"
        placeholder="D:\Finora"
        onChange={(v) => {
          turn.current++;
          pick(false);
          fail("");
          type(v);
        }}
      />
      {picking && (
        <Notice>Hộp chọn thư mục đang mở trên Windows. Nếu không thấy, bấm Mở lại hộp chọn hoặc dán đường dẫn vào ô trên.</Notice>
      )}
      <div className="acts">
        {!close && send}
        <Button kind={folder.trim() ? "plain" : "primary"} icon={<FolderOpen />} disabled={busy} onClick={() => void choose()}>
          {picking ? "Mở lại hộp chọn" : "Chọn thư mục"}
        </Button>
      </div>
    </form>
  );
  if (!close) return form;
  return (
    <Dialog
      title={title}
      close={close}
      locked={busy}
      foot={
        <>
          <Button disabled={busy} onClick={close}>
            Hủy
          </Button>
          {send}
        </>
      }
    >
      {form}
    </Dialog>
  );
}
// Any folder that was synced before goes on where it stopped, also after it got
// a new name or place. Only a folder with files of its own is refused.
export const SyncFolder = ({ sync, root, about, close }: { sync: Sync; root: RootState; about?: ReactNode; close?: () => void }) => (
  <FolderForm
    title={(root.issue ? "Chọn lại thư mục " : "Đổi thư mục ") + (sync.data?.local.memoryOnly ? "dự án" : "đồng bộ")}
    about={about}
    label={sync.data?.local.memoryOnly ? "Thư mục dự án" : "Thư mục đồng bộ"}
    hint={
      sync.data?.local.memoryOnly
        ? "Chọn một thư mục trống. Hub tạo trong đó một thư mục con cho mỗi dự án."
        : root.folder && root.issue
        ? "Vừa đổi tên hoặc chuyển thư mục? Chọn đúng thư mục đó, tệp giữ nguyên. Nếu không còn, chọn một thư mục trống."
        : "Chọn một thư mục trống, hoặc thư mục đã đồng bộ trước đây. Mỗi dự án là một thư mục con, giống nhau trên mọi máy."
    }
    start={root.folder || root.suggestion}
    action={sync.data?.local.memoryOnly ? "Dùng thư mục này" : "Đồng bộ"}
    sync={sync}
    submit={async (folder) => {
      const { later } = (await sync.call("rootSet", { folder })) as { later?: string };
      toast(later || (sync.data?.local.memoryOnly ? "Đã chọn thư mục dự án." : "Đang đồng bộ thư mục này."));
    }}
    close={close}
  />
);
// Runs a round now, then says what it found. The Hub tells when it is not done
// yet, for example with a file that was saved a moment ago.
async function round(sync: Sync, action: "rootNow" | "mirrorNow", look: (v: SyncData) => Say) {
  let answer: { done?: boolean; text?: string } = {};
  const v = await sync.act("now", async () => (answer = await sync.call(action)));
  if (!v) return;
  const say = look(v);
  report(answer.done === false && say.tone === "good" ? { ...say, tone: "info" } : say, answer.text);
}
const syncNow = (sync: Sync) => round(sync, "rootNow", (v) => overall(v.local.root!, v.offline));
const ofProject = (sync: Sync, name: string) => (action: string, args?: Record<string, unknown>) =>
  sync.call(action, { ...args, project: name });
// What stops when the folder of this PC changes or goes.
const leaves = (root: RootState) => (undecided(root) ? undecided(root) + " tệp chưa đồng bộ xong sẽ ở lại như bây giờ. " : "");
const working = ({ local, devices }: SyncData) =>
  local.allow || !!(local.allowed ?? devices.find((d) => d.id === local.device)?.projects.length);
// This PC in one card: its state, what only the owner can decide, its folder.
// The first page and the settings show the same one, so a question is answered
// where it is read.
export function FolderCard({ sync, data, root, main, children }: {
  sync: Sync;
  data: SyncData;
  root: RootState;
  // Which of its buttons may be the main one of the page.
  main: "now" | "choice" | "none";
  // Next to the folder. Gets what asks for another one.
  children?: (change: () => void) => ReactNode;
}) {
  const [choosing, choose] = useState(""),
    [changing, change] = useState(false);
  const { act, call, busy } = sync,
    offline = !!data.offline,
    still = offline || !!busy;
  const { choose: differ, held, missing } = decisions(root),
    calm = !differ.length && !held.length && !missing.length,
    some = root.projects.some((p) => p.mirror);
  const chosen = root.projects.find((p) => p.name === choosing)?.mirror;
  return (
    <>
      <Lines label="Đồng bộ máy này">
        <li className="line">
          <State say={overall(root, offline)}>
            {root.issue ? (
              <Button kind={main === "none" ? "plain" : "primary"} disabled={!!busy} onClick={() => change(true)}>
                Chọn lại thư mục
              </Button>
            ) : !some ? (
              // In the settings the projects stand right below.
              main !== "now" && (
                <Button kind={main === "none" ? "plain" : "primary"} onClick={() => (location.hash = "#settings/sync")}>
                  Chọn dự án
                </Button>
              )
            ) : (
              <>
                {main !== "now" && calm && !offline && !!unsent(root) && (
                  <Button onClick={() => (location.hash = "#settings/sync")}>Xem lý do</Button>
                )}
                <Button
                  kind={main === "now" && calm && !offline ? "primary" : "plain"}
                  icon={<RefreshCw />}
                  busy={busy === "now"}
                  disabled={still}
                  onClick={() => void syncNow(sync)}
                >
                  Đồng bộ ngay
                </Button>
              </>
            )}
          </State>
        </li>
        {!root.issue && (
          <>
            {differ.map((p, i) => (
              <Line key={p.name} icon={<ArrowLeftRight />} title={p.name} hint={placed(p).text} tone="warn">
                <Button kind={i || main === "none" ? "plain" : "primary"} disabled={still} onClick={() => choose(p.name)}>
                  Xem và chọn
                </Button>
              </Line>
            ))}
            {held.map((p) => {
              const { text, rest } = large(p.mirror!);
              return (
                <Line
                  key={p.name + "/held"}
                  icon={<Files />}
                  title={p.name}
                  hint={text + ". " + rest}
                  tone="warn"
                  below={
                    <HeldFiles
                      mirror={p.mirror!}
                      busy={busy.endsWith(":" + p.name) ? busy.split(":")[0] : ""}
                      disabled={still}
                      run={(what, action, args, done) => void act(what + ":" + p.name, () => ofProject(sync, p.name)(action, args), done)}
                    />
                  }
                />
              );
            })}
            {missing.map((p, i) => (
              <Line
                key={p.name + "/lost"}
                icon={<FolderX />}
                title={p.name}
                hint={p.inside ? "Không thấy thư mục của dự án này" : "Không thấy thư mục " + p.folder}
                tone="warn"
                below={
                  !i && (
                    <p className="faint">
                      Vừa đổi tên thư mục? Đặt lại tên cũ thì dự án chạy tiếp, vì tên mới được tính là dự án mới.
                    </p>
                  )
                }
              >
                <Button
                  busy={busy === "join:" + p.name}
                  disabled={still}
                  onClick={() => void act("join:" + p.name, () => ofProject(sync, p.name)("rootJoin"), "Đang lấy lại tệp của " + p.name + ".")}
                >
                  Tạo lại và lấy tệp về
                </Button>
                <Button
                  busy={busy === "off:" + p.name}
                  disabled={!!busy}
                  onClick={() =>
                    void act("off:" + p.name, () => ofProject(sync, p.name)("mirrorOff"), p.name + " không còn trên máy này. Tệp trên VPS vẫn giữ nguyên.")
                  }
                >
                  Bỏ khỏi máy này
                </Button>
              </Line>
            ))}
            {root.loose > 0 && (
              <Line
                icon={<FileQuestionMark />}
                title={root.loose + " tệp chưa thuộc dự án nào"}
                hint="Chuyển vào một thư mục con, ví dụ Cá nhân, để được đồng bộ."
                tone="warn"
              />
            )}
          </>
        )}
        <Line icon={<FolderSync />} title="Thư mục đồng bộ" hint={<span className="filePath">{root.folder}</span>}>
          {!root.issue && (
            <Button size="s" icon={<FolderOpen />} disabled={!!busy} onClick={() => void act("open", () => call("rootOpen"))}>
              Mở
            </Button>
          )}
          {children?.(() => change(true))}
        </Line>
      </Lines>
      {chosen && <Choose mirror={chosen} call={ofProject(sync, choosing)} reload={sync.reload} close={() => choose("")} />}
      {changing && (
        <SyncFolder
          sync={sync}
          root={root}
          about={
            !root.issue && (
              <Notice tone={leaves(root) ? "warn" : "info"} quiet>
                {leaves(root)}Thư mục cũ giữ nguyên tệp nhưng không đồng bộ nữa.
                {working(data) && " Sau khi đổi, bật lại nhận việc từ web nếu cần."}
              </Notice>
            )
          }
          close={() => change(false)}
        />
      )}
    </>
  );
}
function OneFolder({ sync, data, root, project }: { sync: Sync; data: SyncData; root: RootState; project: string }) {
  const [looking, look] = useState("");
  const { act, call, busy } = sync,
    offline = !!data.offline;
  const join = (p: Place) => void act("join:" + p.name, () => ofProject(sync, p.name)("rootJoin"), "Đang đồng bộ " + p.name + ".");

  async function stop() {
    const yes = await ask({
      title: "Dừng đồng bộ trên máy này?",
      text:
        leaves(root) +
        "Tệp trên máy này, trên VPS và các máy khác đều giữ nguyên." +
        (working(data) ? " Máy này cũng ngừng nhận việc từ web." : ""),
      action: "Dừng đồng bộ",
      danger: true,
    });
    if (yes) void act("stop", () => call("rootOff", { confirm: true }), "Đã dừng đồng bộ trên máy này.");
  }
  async function off(p: Place) {
    const yes = await ask({
      title: "Tắt đồng bộ " + p.name + "?",
      text: "Chỉ tắt trên máy này. Tệp ở mọi nơi giữ nguyên. Khi bật lại, tệp đã đổi ở cả hai bên sẽ chờ bạn chọn.",
      action: "Tắt trên máy này",
    });
    if (yes) void act("off:" + p.name, () => ofProject(sync, p.name)("mirrorOff"), "Đã tắt " + p.name + " trên máy này.");
  }
  async function bring(p: Place) {
    const yes = await ask({
      title: "Đưa " + p.name + " vào thư mục đồng bộ?",
      text:
        "Hub tạo một thư mục con mới và lấy tệp từ VPS. Thư mục cũ " +
        p.folder +
        " giữ nguyên nhưng không đồng bộ nữa." +
        (p.mirror ? "" : " Tệp nào chưa có trên VPS, bạn chép từ đó sang."),
      action: "Đưa vào",
    });
    if (yes) join(p);
  }

  if (!root.folder)
    return (
      <Group title="Đồng bộ máy này">
        {root.issue && <Notice tone="warn">{root.issue}</Notice>}
        <SyncFolder sync={sync} root={root} />
        <Rules />
      </Group>
    );
  return (
    <>
      <Group>
        <FolderCard sync={sync} data={data} root={root} main="now">
          {(change) => (
            <Menu
              size="s"
              label="Tùy chọn của thư mục đồng bộ"
              disabled={!!busy}
              items={[
                !root.issue && { label: "Đổi thư mục", run: change },
                { label: "Dừng đồng bộ trên máy này", danger: true, run: () => void stop() },
              ]}
            >
              <Ellipsis />
            </Menu>
          )}
        </FolderCard>
      </Group>
      {!root.issue && (
        <Group
          title="Dự án trên máy này"
          hint="Mỗi dự án là một thư mục con. Tạo thư mục con mới có tệp bên trong là có thêm dự án trên mọi máy."
        >
          <Lines label="Dự án trên máy này">
            {root.projects.map((p) => {
              const say = placed(p, offline);
              return (
                <Line
                  key={p.name}
                  icon={say.tone === "busy" ? <Spinner /> : <Folder />}
                  title={p.name}
                  hint={say.text}
                  tone={tint(say.tone)}
                >
                  {p.folder && !p.inside && (
                    <Button size="s" busy={busy === "join:" + p.name} disabled={offline || !!busy} onClick={() => void bring(p)}>
                      Đưa vào thư mục đồng bộ
                    </Button>
                  )}
                  {!p.mirror && (!p.folder || p.inside) && (
                    <Button
                      size="s"
                      aria-label={"Bật " + p.name}
                      busy={busy === "join:" + p.name}
                      disabled={offline || !!busy}
                      onClick={() => join(p)}
                    >
                      Bật
                    </Button>
                  )}
                  {p.mirror && (
                    <Menu
                      size="s"
                      label={"Tùy chọn · " + p.name}
                      disabled={!!busy}
                      items={[
                        { label: "Bản đã lưu", hint: "Khôi phục tệp đã bị thay hoặc xóa", run: () => look(p.name) },
                        { label: "Tắt trên máy này", run: () => void off(p) },
                      ]}
                    >
                      <Ellipsis />
                    </Menu>
                  )}
                </Line>
              );
            })}
          </Lines>
          <Auto sync={sync} data={data} project={project} />
          <LeftOut root={root} />
        </Group>
      )}
      <Machines sync={sync} data={data} />
      {looking && <Copies name={looking} call={ofProject(sync, looking)} close={() => look("")} />}
    </>
  );
}
type Left = { path: string; why: string };
const heldBack = "Tệp đang bị khóa, quá lớn hoặc có thể chứa mật khẩu";
const leftOut = (m: MirrorState | null) =>
  !m ? [] : m.skippedList || m.blocked.map((path) => ({ path, why: heldBack }));
const Reasons = ({ files }: { files: Left[] }) => (
  <ul className="fileList">
    {files.map((f) => (
      <li key={f.path}>
        <span>{f.path}</span>
        <small>{f.why}</small>
      </li>
    ))}
  </ul>
);
// Files that stay on this PC, each with its reason.
function LeftOut({ root }: { root: RootState }) {
  const groups = [
    ...root.projects.map((p) => ({ name: p.name, files: leftOut(p.mirror) })),
    { name: "Thư mục khác", files: (root.ignored || []).map((x) => ({ path: x.name, why: x.why })) },
  ].filter((g) => g.files.length);
  const count = root.projects.reduce(
    (n, p) => n + Math.max((p.mirror?.skipped || 0) + (p.mirror?.blocked.length || 0), leftOut(p.mirror).length),
    0,
  );
  return (
    <Rules title={count ? count + " tệp không được đồng bộ" : undefined}>
      {groups.map((g) => (
        <section key={g.name}>
          <b>{g.name}</b>
          <Reasons files={g.files} />
        </section>
      ))}
    </Rules>
  );
}

/* The older personal Hub: one folder and one list of files per project */

type Compared = {
  rows: { path: string; status: "same" | "diff" | "local" | "cloud"; bytes: number; shared: boolean }[];
  ticket: string;
  skipped: number;
  // The first of them.
  skippedList?: Left[];
  clipped: boolean;
};
function OneProject({ sync, data, room }: { sync: Sync; data: SyncData; room: Room }) {
  const { act, call, busy } = sync,
    { local } = data,
    m = local.mirror,
    offline = !!data.offline;
  const [editing, edit] = useState(false),
    [files, compare] = useState<Compared>(),
    [choosing, choose] = useState(false),
    [looking, look] = useState(false);
  const place: Place = { name: room.project, folder: local.folder, inside: true, missing: false, mirror: m };
  const say = offline
    ? overall({ folder: local.folder, suggestion: "", issue: "", loose: 0, projects: [place] }, true)
    : placed(place);
  const bind = (folder: string) =>
    hub("bind", { project: room.project, folder, capture: !!folder && !!room.data?.capture, alias: room.data?.alias });
  async function unlink() {
    const yes = await ask({
      title: "Bỏ thư mục của " + room.project + "?",
      text: "Tệp trong thư mục giữ nguyên. AI trên máy này không đọc, sửa hay đồng bộ thư mục nữa.",
      action: "Bỏ liên kết",
      danger: true,
    });
    if (yes) void act("unlink", () => bind(""), "Đã bỏ liên kết thư mục.");
  }
  const setup = () => act("compare", async () => compare(await call("compare")));
  const list = { label: "Đổi danh sách tệp", disabled: offline, run: () => void setup() };
  const work = (
    <li className="line">
      <Switch
        checked={local.allow}
        disabled={!!busy}
        onChange={(allow) => void act("allow", () => call("configure", { allow, folder: local.folder }))}
        label="Nhận việc từ các máy khác của bạn"
        hint="Trước khi sửa tệp hoặc chạy kiểm thử, Hub hỏi bạn trên máy này."
      />
    </li>
  );
  const folderForm = (close?: () => void) => (
    <FolderForm
      title={"Đổi thư mục của " + room.project}
      label="Thư mục trên máy này"
      hint="Chỉ chọn thư mục mã nguồn bạn tin cậy."
      start={local.folder}
      action="Dùng thư mục này"
      sync={sync}
      submit={bind}
      close={close}
    />
  );
  return (
    <>
      <Group title={"Thư mục của " + room.project}>
        <Soon room={room} kind="folder" of={room.project} />
        <Soon room={room} kind="allow" of={room.project} />
        {local.folder ? (
          <Lines label={"Thư mục của " + room.project}>
            <Line icon={<Folder />} title={<span className="filePath">{local.folder}</span>} hint="AI trên máy này làm việc trong thư mục này khi bạn cho phép.">
              <Menu
                size="s"
                label="Tùy chọn của thư mục"
                disabled={!!busy}
                items={[
                  { label: "Đổi thư mục", run: () => edit(true) },
                  { label: "Bỏ liên kết", danger: true, run: () => void unlink() },
                ]}
              >
                <Ellipsis />
              </Menu>
            </Line>
            {work}
          </Lines>
        ) : (
          folderForm()
        )}
        {/* Allowed before the folder was taken away. It has to stay possible to end that. */}
        {!local.folder && local.allow && <Lines>{work}</Lines>}
      </Group>
      {local.folder && (
        <Group
          title="Đồng bộ với VPS và các máy khác"
          hint={m ? undefined : "Khi chỉ một bên đổi, Hub chép sang bên kia. Khi cả hai bên cùng đổi, Hub chờ bạn chọn."}
        >
          {m ? (
            <>
              <Lines>
                <li className="line">
                  <State say={say}>
                    <Button
                      icon={<RefreshCw />}
                      kind={m.conflicts.length || m.held || offline ? "plain" : "primary"}
                      busy={busy === "now"}
                      disabled={offline || !!busy}
                      onClick={() => void round(sync, "mirrorNow", (v) => placed({ ...place, mirror: v.local.mirror }))}
                    >
                      Đồng bộ ngay
                    </Button>
                    <Menu
                      label="Tùy chọn đồng bộ"
                      disabled={!!busy}
                      items={[
                        m.fresh && list,
                        { label: "Bản đã lưu", hint: "Khôi phục tệp đã bị thay", run: () => look(true) },
                        {
                          label: "Tắt đồng bộ dự án này",
                          run: () => void act("off", () => call("mirrorOff"), "Đã tắt đồng bộ. Tệp ở mọi nơi giữ nguyên."),
                        },
                      ]}
                    >
                      <Ellipsis />
                    </Menu>
                  </State>
                </li>
                {m.conflicts.length > 0 && (
                  <Line icon={<ArrowLeftRight />} title={m.conflicts.length + " tệp khác nhau ở hai bên"}>
                    <Button kind="primary" disabled={offline || !!busy} onClick={() => choose(true)}>
                      Xem và chọn
                    </Button>
                  </Line>
                )}
                {m.held > 0 && (
                  <Line
                    icon={<Files />}
                    title={large(m).text}
                    hint={large(m).rest}
                    below={
                      <HeldFiles
                        mirror={m}
                        busy={busy}
                        disabled={offline || !!busy}
                        run={(what, action, args, done) => void act(what, () => call(action, args), done)}
                      />
                    }
                  />
                )}
                {!m.fresh && (
                  <Line
                    icon={<FilePlus2 />}
                    title="Tệp mới không tự đồng bộ"
                    hint="Hub chỉ đồng bộ các tệp bạn đã chọn. Tệp tạo sau đó ở lại trên máy cho đến khi bạn thêm vào."
                  >
                    <Button size="s" busy={busy === "compare"} disabled={list.disabled || !!busy} onClick={list.run}>
                      {list.label}
                    </Button>
                  </Line>
                )}
              </Lines>
              {!!leftOut(m).length && (
                <Rules title={leftOut(m).length + " tệp không được đồng bộ"}>
                  <Reasons files={leftOut(m)} />
                </Rules>
              )}
            </>
          ) : (
            <div className="acts">
              <Button kind="primary" icon={<FolderSync />} busy={busy === "compare"} disabled={offline || !!busy} onClick={() => void setup()}>
                Chọn tệp để đồng bộ
              </Button>
              {offline && <span className="faint">Cần có mạng để so với VPS.</span>}
            </div>
          )}
          <Auto sync={sync} data={data} project={room.project} />
        </Group>
      )}
      <Machines sync={sync} data={data} />
      {editing && folderForm(() => edit(false))}
      {files && <PickFiles files={files} mirror={m} sync={sync} close={() => compare(undefined)} />}
      {choosing && m && <Choose mirror={m} call={call} reload={sync.reload} close={() => choose(false)} />}
      {looking && <Copies name={room.project} call={call} close={() => look(false)} />}
    </>
  );
}
// An older Hub could send a fixed list of files before every run. It still does.
function Auto({ sync, data, project }: { sync: Sync; data: SyncData; project: string }) {
  const { auto } = data.local;
  if (!auto.length) return null;
  return (
    <Lines>
      <Line
        icon={<CloudUpload />}
        title={"Tự gửi " + auto.length + " tệp của " + project + " trước mỗi lượt chạy trên VPS"}
        hint={auto.slice(0, 4).join(", ") + (auto.length > 4 ? "…" : "")}
      >
        <Button
          size="s"
          busy={sync.busy === "auto"}
          disabled={!!sync.busy}
          onClick={() => void sync.act("auto", () => sync.call("configure", { auto: false }), "Đã tắt tự gửi.")}
        >
          Tắt
        </Button>
      </Line>
    </Lines>
  );
}
const sides = { same: "Giống nhau", diff: "Khác nhau", local: "Chỉ trên máy", cloud: "Chỉ trên VPS" };
function PickFiles({ files, mirror, sync, close }: { files: Compared; mirror: MirrorState | null; sync: Sync; close: () => void }) {
  const [chosen, choose] = useState(() => new Set(files.rows.filter((f) => !mirror || f.shared).map((f) => f.path))),
    // A folder is expected to be the same everywhere, with what comes later as well.
    [fresh, include] = useState(!mirror || mirror.fresh),
    [query, search] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const shown = files.rows.filter((f) => f.path.toLowerCase().includes(query.trim().toLowerCase())),
    all = shown.every((f) => chosen.has(f.path)),
    differ = files.rows.filter((f) => f.status === "diff" && chosen.has(f.path)).length;
  // The list also names hidden files, which the number leaves out.
  const left = files.skippedList || [],
    count = Math.max(files.skipped, left.length),
    without = count + " tệp không gửi được nên không có trong danh sách";
  const mark = (paths: string[], on: boolean) => {
    const next = new Set(chosen);
    for (const p of paths) if (on) next.add(p);
      else next.delete(p);
    choose(next);
  };
  async function start() {
    wait(true);
    fail("");
    try {
      await sync.call("mirrorOn", { paths: [...chosen], ticket: files.ticket, confirm: true, fresh });
      await sync.reload();
      toast("Đang đồng bộ " + chosen.size + " tệp.");
      close();
    } catch (e) {
      fail(problem(e));
      wait(false);
    }
  }
  return (
    <Dialog
      title="Chọn tệp để đồng bộ"
      size="l"
      close={close}
      locked={busy}
      foot={
        <>
          <Button onClick={close} disabled={busy}>
            Hủy
          </Button>
          <Button kind="primary" busy={busy} disabled={!chosen.size || chosen.size > 600} onClick={() => void start()}>
            Đồng bộ {chosen.size} tệp
          </Button>
        </>
      }
    >
      <p>
        AI bạn chọn đọc được các tệp trên VPS.
        {differ > 0 && " " + differ + " tệp đang khác nhau sẽ chờ bạn chọn bản."}
        {count > 0 && !left.length && " " + without + "."}
        {files.clipped && " Thư mục quá lớn nên danh sách đã bị cắt bớt."}
      </p>
      {!!left.length && (
        <Rules title={without}>
          <Reasons files={left} />
          {count > left.length && <p>Và {count - left.length} tệp khác.</p>}
        </Rules>
      )}
      {error && <Notice tone="bad">{error}</Notice>}
      {files.rows.length ? (
        <>
          {files.rows.length > 12 && <SearchBox label="Tìm theo tên tệp" value={query} onChange={search} />}
          <div className="pickList">
            {shown.length ? (
              <Check checked={all} onChange={(on) => mark(shown.map((f) => f.path), on)} label={"Tất cả " + shown.length + " tệp"} />
            ) : (
              <p className="faint">Không có tệp phù hợp.</p>
            )}
            {shown.map((f) => (
              <Check
                key={f.path}
                checked={chosen.has(f.path)}
                onChange={(on) => mark([f.path], on)}
                label={<span className="filePath">{f.path}</span>}
                hint={sides[f.status]}
              />
            ))}
          </div>
          {chosen.size > 600 && <p className="fieldError">Chọn tối đa 600 tệp.</p>}
          <Switch checked={fresh} onChange={include} label="Gồm cả tệp mới tạo sau này" hint="Nếu tắt, tệp mới chỉ được đồng bộ khi bạn thêm vào danh sách này." />
        </>
      ) : (
        <Empty icon={<Folder />} title="Chưa có tệp nào">
          <span>Thêm tệp vào thư mục rồi thử lại.</span>
        </Empty>
      )}
    </Dialog>
  );
}
