// File sync: is everything equal, what needs the owner, and which machines take part.
import { useRef, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  CircleAlert,
  CircleCheck,
  CloudUpload,
  Download,
  Ellipsis,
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
import type { Room } from "./room-state";
import { Group, Line, Lines } from "./settings-parts";
import { Choose, Copies, HeldFiles } from "./sync-choices";
import {
  alive,
  decisions,
  lookedAgain,
  machine,
  overall,
  placed,
  undecided,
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
  Fold,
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
export const State = ({ say, children }: { say: Say; children: ReactNode }) => (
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

export function SyncSection({ room }: { room: Room }) {
  const sync = useSync(room.project),
    { data, error, load } = sync;
  if (!data)
    return error ? (
      <Notice tone="bad" action={<Button size="s" onClick={() => void load()}>Thử lại</Button>}>
        {error}
      </Notice>
    ) : (
      <Waiting lines={5} />
    );
  if (hosted) return <Web sync={sync} data={data} />;
  return (
    <>
      {/* The owner has to do something about it, so it does not hide in a tip. */}
      {room.data?.issue && (room.data.full || room.data.online) && <Notice tone="warn">{room.data.issue}</Notice>}
      {data.local.root ? (
        <OneFolder sync={sync} data={data} root={data.local.root} project={room.project} />
      ) : (
        <OneProject sync={sync} data={data} room={room} />
      )}
    </>
  );
}

/* Machines */

function MachineLine({ d, sync }: { d: Device; sync: Sync }) {
  const say = machine(d),
    on = alive(d);
  async function forget() {
    const yes = await ask({
      title: "Gỡ " + d.name + " khỏi danh sách?",
      text: "Tệp trên máy đó giữ nguyên. Nếu máy bị mất hoặc đã cho người khác, hãy đăng xuất máy trong mục Bảo mật nữa.",
      action: "Gỡ máy",
      danger: true,
    });
    if (yes) void sync.act("forget", () => sync.call("forgetMachine", { id: d.id }), "Đã gỡ " + d.name + ".");
  }
  return (
    <Line
      icon={<Monitor />}
      title={d.name}
      badge={on && <Badge tone="good">Trực tuyến</Badge>}
      tone={tint(say.tone)}
      hint={say.text + (say.hint ? ". " + say.hint : "")}
    >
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
          {
            label: "Gỡ khỏi danh sách",
            hint: on ? "Máy đang bật nên sẽ tự hiện lại" : undefined,
            danger: true,
            disabled: on,
            run: () => void forget(),
          },
        ]}
      >
        <Ellipsis />
      </Menu>
    </Line>
  );
}
const lostPeers = (
  <Notice tone="warn" quiet>
    Chưa tải được danh sách máy. Hub đang thử lại.
  </Notice>
);
function Others({ sync, data }: { sync: Sync; data: SyncData }) {
  const others = data.devices.filter((d) => d.id !== data.local.device),
    add = data.local.root
      ? "Trên máy muốn thêm, mở Finora trên web rồi vào Cài đặt, mục Đồng bộ."
      : "Thêm máy trong mục Máy và sao lưu.";
  return (
    <Group title="Các máy khác" hint={others.length || data.noPeers ? undefined : "Chưa có máy nào khác. " + add}>
      {data.noPeers
        ? !data.offline && lostPeers
        : !!others.length && (
            <Lines label="Các máy khác">
              {others.map((d) => (
                <MachineLine key={d.id} d={d} sync={sync} />
              ))}
            </Lines>
          )}
    </Group>
  );
}
function Web({ sync, data }: { sync: Sync; data: SyncData }) {
  const [adding, add] = useState(false),
    [checking, check] = useState(false);
  const { devices, noPeers } = data,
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
    const said = after.devices.filter((d) => alive(d)).map((d) => ({ d, say: machine(d) })),
      odd = said.find((x) => x.say.tone !== "good");
    if (!said.length) toast("Các máy vừa ngoại tuyến. Hub đồng bộ khi máy có mạng lại.", "info");
    else if (odd) report({ ...odd.say, text: odd.d.name + ": " + odd.say.text });
    else toast(said.length > 1 ? said.length + " máy đã khớp." : said[0].d.name + " đã khớp.");
  }
  if (!devices.length && !noPeers)
    return (
      <Group
        title="Dùng cùng một bộ tệp trên mọi máy"
        hint="Mỗi máy có một thư mục chung. Hub giữ thư mục đó giống nhau trên các máy và trên VPS, nơi AI làm việc."
      >
        <AddMachine />
        <Rules />
      </Group>
    );
  return (
    <>
      <Group
        title="Các máy của bạn"
        hint="Máy đang bật tự đồng bộ khoảng 10 giây một lần."
        action={
          !!live.length && (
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
      <Rules />
      {adding && (
        <Dialog title="Thêm máy" close={() => add(false)}>
          <AddMachine />
        </Dialog>
      )}
    </>
  );
}
function AddMachine() {
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  const windows = /Windows/.test(navigator.userAgent);
  async function get() {
    wait(true);
    fail("");
    try {
      await downloadWindows();
      toast("Đã tải Finora-Windows.zip.");
    } catch (e) {
      fail(problem(e));
    }
    wait(false);
  }
  return (
    <>
      <ol className="steps">
        <li>
          {windows ? "Tải Hub Windows về máy muốn thêm." : "Trên máy Windows muốn thêm, mở trang này và tải Hub Windows."}
        </li>
        <li>
          Giải nén rồi mở <b>Finora-Windows.cmd</b>.
        </li>
        <li>
          Chọn một thư mục trống, bấm <b>Đồng bộ</b>, rồi bấm <b>Cho phép</b> khi trang này hỏi.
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
        Mỗi máy chỉ làm một lần. Máy cần có Node.js 24, tải tại{" "}
        <a href="https://nodejs.org/en/download" target="_blank" rel="noopener noreferrer">
          nodejs.org
        </a>
        .
      </p>
    </>
  );
}
function Rules({ title = "Tệp nào được đồng bộ?", children }: { title?: string; children?: ReactNode }) {
  return (
    <Fold title={title}>
      <div className="rules">
        {children}
        <p>
          Hub đồng bộ mã nguồn và tệp văn bản, mỗi tệp đến 400 KB, mỗi dự án đến 600 tệp và 3 MB. Ảnh, PDF, tệp Office, tệp ẩn
          và tệp có thể chứa mật khẩu ở lại trên máy. AI bạn chọn đọc được các tệp đã đồng bộ.
        </p>
      </div>
    </Fold>
  );
}

/* This PC, with one folder for every project */

// A path typed or chosen in the Windows box. A refusal stays next to it.
export function FolderForm({
  label,
  hint,
  start,
  action,
  sync,
  submit,
  cancel,
}: {
  label: string;
  hint: string;
  start: string;
  action: string;
  sync: Sync;
  submit: (folder: string) => Promise<unknown>;
  cancel?: () => void;
}) {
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
      await sync.load();
    } catch (e) {
      fail(problem(e));
    }
    wait(false);
  }
  return (
    <form
      className="folderForm"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Input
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
        {folder.trim() && (
          <Button type="submit" kind="primary" busy={busy}>
            {action}
          </Button>
        )}
        <Button kind={folder.trim() ? "plain" : "primary"} icon={<FolderOpen />} disabled={busy} onClick={() => void choose()}>
          {picking ? "Mở lại hộp chọn" : "Chọn thư mục"}
        </Button>
        {cancel && (
          <Button kind="quiet" disabled={busy} onClick={cancel}>
            Hủy
          </Button>
        )}
      </div>
    </form>
  );
}
export const FirstFolder = ({ sync, root, done }: { sync: Sync; root: RootState; done?: () => void }) => (
  <FolderForm
    label="Thư mục đồng bộ"
    hint="Chọn một thư mục trống. Mỗi dự án là một thư mục con, giống nhau trên mọi máy."
    start={root.folder || root.suggestion}
    action="Đồng bộ"
    sync={sync}
    submit={async (folder) => {
      await sync.call("rootSet", { folder });
      toast("Đang đồng bộ thư mục này.");
      done?.();
    }}
    cancel={done}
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
export const syncNow = (sync: Sync) => round(sync, "rootNow", (v) => overall(v.local.root!, v.offline));
function OneFolder({ sync, data, root, project }: { sync: Sync; data: SyncData; root: RootState; project: string }) {
  const [changing, change] = useState(false),
    [choosing, choose] = useState(""),
    [looking, look] = useState("");
  const { act, call, busy } = sync,
    offline = !!data.offline;
  const need = decisions(root),
    urgent = need.missing.length + need.choose.length + need.held.length,
    open = undecided(root);
  const left = open ? open + " tệp chưa đồng bộ xong sẽ ở lại như bây giờ. " : "";
  const within = (name: string) => (action: string, args?: Record<string, unknown>) => call(action, { ...args, project: name });
  const join = (p: Place, done: string) => void act("join:" + p.name, () => within(p.name)("rootJoin"), done);
  const drop = (p: Place, done: string) => void act("off:" + p.name, () => within(p.name)("mirrorOff"), done);
  const chosen = root.projects.find((p) => p.name === choosing)?.mirror;

  async function stop() {
    const yes = await ask({
      title: "Dừng đồng bộ trên máy này?",
      text: left + "Tệp trên máy này, trên VPS và các máy khác đều giữ nguyên. Máy này cũng ngừng nhận việc từ web.",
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
    if (yes) drop(p, "Đã tắt " + p.name + " trên máy này.");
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
    if (yes) join(p, "Đang đồng bộ " + p.name + ".");
  }

  if (!root.folder || changing)
    return (
      <Group title={changing ? "Đổi thư mục đồng bộ" : "Đồng bộ máy này"}>
        {!changing && root.issue && <Notice tone="warn">{root.issue}</Notice>}
        {changing && (
          <Notice tone={open ? "warn" : "info"} quiet>
            {left}Thư mục cũ giữ nguyên tệp nhưng không đồng bộ nữa. Sau khi đổi, bật lại nhận việc từ web nếu cần.
          </Notice>
        )}
        <FirstFolder sync={sync} root={root} done={changing ? () => change(false) : undefined} />
        <Rules />
      </Group>
    );
  return (
    <>
      <Group>
        <Lines label="Đồng bộ máy này">
          <li className="line">
            <State say={overall(root, offline)}>
              <Button
                kind={urgent || root.issue || offline ? "plain" : "primary"}
                icon={<RefreshCw />}
                busy={busy === "now"}
                disabled={offline || !!busy}
                onClick={() => void syncNow(sync)}
              >
                Đồng bộ ngay
              </Button>
            </State>
          </li>
          {!root.issue && (
            <>
              {need.choose.map((p, i) => (
                <Line key={p.name} icon={<ArrowLeftRight />} title={p.name} hint={placed(p).text} tone="warn">
                  <Button kind={i ? "plain" : "primary"} disabled={offline || !!busy} onClick={() => choose(p.name)}>
                    Xem và chọn
                  </Button>
                </Line>
              ))}
              {need.held.map((p) => (
                <Line
                  key={p.name + "/held"}
                  icon={<Files />}
                  title={p.name}
                  hint={p.mirror!.held + " tệp đổi hoặc bị xóa cùng lúc. Hub chưa ghi, xóa hay gửi tệp nào."}
                  tone="warn"
                  below={
                    <HeldFiles
                      mirror={p.mirror!}
                      busy={busy.endsWith(":" + p.name) ? busy.split(":")[0] : ""}
                      disabled={offline || !!busy}
                      run={(what, action, args, done) => void act(what + ":" + p.name, () => within(p.name)(action, args), done)}
                    />
                  }
                />
              ))}
              {need.missing.map((p) => (
                <Line key={p.name + "/lost"} icon={<FolderX />} title={p.name} hint={"Không thấy thư mục " + p.folder} tone="warn">
                  <Button busy={busy === "join:" + p.name} disabled={offline || !!busy} onClick={() => join(p, "Đang lấy lại tệp của " + p.name + ".")}>
                    Tạo lại và lấy tệp về
                  </Button>
                  <Button
                    busy={busy === "off:" + p.name}
                    disabled={!!busy}
                    onClick={() => drop(p, p.name + " không còn trên máy này. Tệp trên VPS vẫn giữ nguyên.")}
                  >
                    Bỏ khỏi máy này
                  </Button>
                </Line>
              ))}
            </>
          )}
          <Line
            icon={<FolderSync />}
            title="Thư mục đồng bộ"
            hint={<span className="filePath">{root.folder}</span>}
          >
            {root.issue ? (
              <Button kind="primary" size="s" onClick={() => change(true)}>
                Chọn lại
              </Button>
            ) : (
              <Button size="s" icon={<FolderOpen />} disabled={!!busy} onClick={() => void act("open", () => call("rootOpen"))}>
                Mở
              </Button>
            )}
            <Menu
              size="s"
              label="Tùy chọn của thư mục đồng bộ"
              disabled={!!busy}
              items={[
                { label: "Đổi thư mục", run: () => change(true) },
                { label: "Dừng đồng bộ trên máy này", danger: true, run: () => void stop() },
              ]}
            >
              <Ellipsis />
            </Menu>
          </Line>
        </Lines>
        {root.loose > 0 && !root.issue && (
          <Notice tone="warn" quiet>
            {root.loose} tệp nằm ngoài các thư mục dự án nên chưa được đồng bộ. Chuyển chúng vào một thư mục con, ví dụ Cá nhân.
          </Notice>
        )}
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
                      onClick={() => join(p, "Đang đồng bộ " + p.name + ".")}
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
      <Others sync={sync} data={data} />
      {chosen && <Choose mirror={chosen} call={within(choosing)} reload={sync.load} close={() => choose("")} />}
      {looking && <Copies name={looking} call={within(looking)} close={() => look("")} />}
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
  return (
    <>
      <Group title={"Thư mục của " + room.project}>
        {local.folder && !editing ? (
          <Lines>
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
          </Lines>
        ) : (
          <FolderForm
            label="Thư mục trên máy này"
            hint="Chỉ chọn thư mục mã nguồn bạn tin cậy."
            start={local.folder}
            action="Dùng thư mục này"
            sync={sync}
            submit={async (folder) => {
              await bind(folder);
              edit(false);
            }}
            cancel={editing ? () => edit(false) : undefined}
          />
        )}
      </Group>
      {local.folder && !editing && (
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
                        { label: "Đổi danh sách tệp", disabled: offline, run: () => void setup() },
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
                    title={m.held + " tệp đổi cùng lúc"}
                    hint="Hub chưa ghi, xóa hay gửi các tệp này."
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
      <Others sync={sync} data={data} />
      {files && <PickFiles files={files} mirror={m} sync={sync} close={() => compare(undefined)} />}
      {choosing && m && <Choose mirror={m} call={call} reload={sync.load} close={() => choose(false)} />}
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
    [fresh, include] = useState(!!mirror?.fresh),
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
      await sync.load();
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
          <Switch checked={fresh} onChange={include} label="Gồm cả tệp mới tạo sau này" hint="Trên máy này hoặc trên VPS" />
        </>
      ) : (
        <Empty icon={<Folder />} title="Chưa có tệp nào">
          <span>Thêm tệp vào thư mục rồi thử lại.</span>
        </Empty>
      )}
    </Dialog>
  );
}
