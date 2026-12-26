// Settings that only a Hub on a PC has.
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, AppWindow, Bot, DatabaseBackup, Ellipsis, FolderInput, HardDrive, PackagePlus, Search } from "lucide-react";
import { gauge } from "./account-words";
import { Recovery } from "./accounts";
import type { Me } from "./hub";
import { Mark, title } from "./marks";
import type { Room } from "./room-state";
import type { Section } from "./settings";
import { Group, Line, Lines } from "./settings-parts";
import { LocalStorage } from "./settings-storage";
import { Sources } from "./sources";
import { moment } from "./sync-words";
import { hub, usePc, usePolled, type Pc } from "./this-pc";
import { hosted } from "./transport";
import { Badge, Button, Dialog, Input, Menu, Meter, Notice, Secret, Switch, Waiting, ask, toast } from "./ui";
import type { Limit } from "./vps";

export const localSections = ({ room, me }: { room: Room; me?: Me }): Section[] => {
  if (hosted) return [];
  const all = [
    ...(room.data?.companion ? [{ value:"update",label:"Cập nhật Hub",icon:<RefreshCw/>,body:<WindowsUpdate/>,group:"Máy này" }] : []),
    { value: "sources", label: "Hội thoại trên máy này", icon: <AppWindow />, body: <Sources room={room} />, group: "Máy này" },
    { value: "tools", label: "Công cụ AI trên máy", icon: <Bot />, body: <Tools room={room} />, group: "Máy này" },
    { value: "disk", label: "Dung lượng", icon: <HardDrive />, body: <LocalStorage room={room} />, group: "Máy này" },
    { value: "pc", label: "Sao lưu và khởi động", icon: <DatabaseBackup />, body: <ThisPc room={room} me={me} />, group: "Máy này" },
  ];
  // The Windows program starts by itself, and all it holds is on the VPS too.
  return all.filter((s) => s.value !== (room.data?.companion ? "pc" : "disk"));
};

type UpdateInfo={at:number;version?:string;latestAt?:number;latest?:string;checked?:number;next:number;working:boolean;enabled:boolean;issue:string;phase:string};
function WindowsUpdate(){
  const {data,error,load}=usePolled<UpdateInfo>(useCallback(()=>hub("windowsUpdate"),[]),2500);
  const [sending,setSending]=useState(false);
  async function check(){
    setSending(true);
    try{await hub("windowsUpdate",{check:true});await load();}
    catch(e){toast((e as Error).message);}
    finally{setSending(false);}
  }
  const stamp=(at:number)=>new Date(at).toLocaleString("vi-VN",{dateStyle:"short",timeStyle:"medium"});
  const phase:Record<string,string>={idle:"Chưa kiểm tra",checking:"Đang kiểm tra…",downloading:"Đang tải và xác minh bản mới…",installing:"Đang cài đặt. Hub sẽ tự mở lại.",waiting:"Đã tải xong. Hub sẽ cài khi máy làm xong việc.",current:"Bạn đang dùng bản mới nhất."};
  if(!data)return error?<Notice tone="warn">{error}</Notice>:<Waiting lines={3}/>;
  return <Group title="Hub Windows" hint={data.enabled?"Hub tự kiểm tra mỗi 5 phút và chờ AI làm xong trước khi cài.":"Cần ghi nhớ đăng nhập để tự cập nhật."}>
    <Lines label="Phiên bản Hub Windows">
      <Line icon={<AppWindow/>} title={"Đang dùng "+(data.version||"bản "+stamp(data.at))} hint={"Phát hành "+stamp(data.at)} />
      <Line icon={<RefreshCw/>} title={data.latestAt?"Bản mới "+(data.latest||stamp(data.latestAt)):"Kiểm tra phiên bản"}
        hint={data.checked?"Lần kiểm tra gần nhất "+stamp(data.checked):undefined}>
        <Button busy={sending||data.working} disabled={!data.enabled||sending||data.working} onClick={()=>void check()}>Kiểm tra cập nhật ngay</Button>
      </Line>
    </Lines>
    <div role="status">{error||data.issue?<Notice tone="warn">{error||data.issue}</Notice>:phase[data.phase]}</div>
  </Group>;
}

/* AI programs on this PC */

type Tool = { id: string; current: string; latest: string; managed: boolean };
type Left = { id: string; limits: Limit[] };
const newer = (t: Tool) =>
  !!t.current && !!t.latest && t.latest.localeCompare(t.current.split("-")[0], undefined, { numeric: true }) > 0;

function Tools({ room }: { room: Room }) {
  const pc = usePc(room.project),
    { data, busy, act, ask: call } = pc;
  const [tools, show] = useState<Tool[]>(),
    [left, count] = useState<Left[]>([]),
    [error, fail] = useState(""),
    [keying, key] = useState(false);
  const seen = useRef(0);
  const look = useCallback(
    async (force = false) => {
      seen.current = Date.now();
      fail("");
      await Promise.all([
        call("versions").then(show),
        call("quotas", { force }).then((v) => count(v.agents)),
      ]).catch((e) => fail(e.message));
    },
    [call],
  );
  // Signing in ends in the browser. Its last word is the time to look again.
  const login = data?.loginStatus;
  useEffect(() => void look(), [look, login?.text]);
  // The owner comes back from another window, where a program was installed or used.
  useEffect(() => {
    const back = () => {
      if (Date.now() - seen.current > 60000) void look();
    };
    addEventListener("focus", back);
    return () => removeEventListener("focus", back);
  }, [look]);
  async function install(t: Tool) {
    const yes = await ask({
      title: (t.current ? "Cập nhật " : "Cài ") + title[t.id] + " " + t.latest + "?",
      text:
        "Hub tải một bản riêng, kiểm tra rồi dùng cho các lượt sau." +
        (t.current && !t.managed ? " Bản bạn đã cài trên máy vẫn giữ nguyên." : ""),
      action: t.current ? "Cập nhật" : "Cài",
    });
    if (!yes) return;
    await act(t.id, () => call("installCli", { id: t.id, version: t.latest }), title[t.id] + " " + t.latest + " đã sẵn sàng.");
    void look(true);
  }
  const working = !!busy || !!data?.installing;
  return (
    <>
      <Group title="Công cụ AI trên máy này" hint={
          room.data?.companion
            ? "Hub mở các chương trình này khi AI chạy trên máy. Tài khoản để trò chuyện nằm ở mục Tài khoản AI. Nút Đăng nhập ở đây dành cho khi bạn mở thẳng chương trình đó."
            : "Dùng khi việc chạy ngay trên máy này, bằng tài khoản đã đăng nhập ở đây."
        }>
        {error && (
          <Notice tone="bad" action={<Button size="s" onClick={() => void look(true)}>Thử lại</Button>}>
            {error}
          </Notice>
        )}
        {!tools ? (
          !error && <Waiting label="Đang kiểm tra các công cụ…" lines={4} />
        ) : (
          <Lines label="Công cụ AI trên máy này">
            {tools.map((t) => {
              const use = left.find((l) => l.id === t.id),
                limits = use?.limits.filter((l) => l.remaining !== null) || [],
                unknown = use && t.current && !limits.length && "Chưa có số liệu hạn mức. Nếu chưa đăng nhập, hãy bấm Đăng nhập.",
                word = login?.id === t.id ? login.text : unknown;
              return (
                <Line
                  key={t.id}
                  icon={<Mark id={t.id} />}
                  title={title[t.id]}
                  hint={
                    !t.current
                      ? "Chưa cài trên máy này"
                      : "Bản " + t.current + (newer(t) ? ", có bản mới " + t.latest : t.latest ? ", mới nhất" : "")
                  }
                  below={
                    (!!limits.length || word) && (
                      <div className="more">
                        {word && <small className="faint" role="status">{word}</small>}
                        {!!limits.length && (
                          <div className="twoColumns">
                            {limits.map((l) => {
                              const now = gauge(l);
                              return <Meter key={l.name} label={l.name} value={now.value} text={now.text} tone={now.tone} />;
                            })}
                          </div>
                        )}
                      </div>
                    )
                  }
                >
                  {t.latest && (!t.current || newer(t)) && (
                    <Button size="s" busy={busy === t.id} disabled={working} onClick={() => void install(t)}>
                      {t.current ? "Cập nhật" : "Cài"}
                    </Button>
                  )}
                  {t.current && (
                    <Button
                      size="s"
                      busy={busy === t.id + "/in"}
                      disabled={working}
                      onClick={() => void act(t.id + "/in", () => call("loginCli", { id: t.id }))}
                    >
                      {limits.length ? "Đăng nhập lại" : "Đăng nhập"}
                    </Button>
                  )}
                </Line>
              );
            })}
            <Line
              icon={<Mark id="gemini" />}
              title="Gemini"
              hint={data?.gemini ? "Đã có khóa API" + (data.model ? ", dùng " + data.model : "") : "Cần khóa API, tính phí theo lượt"}
            >
              <Button size="s" disabled={working || !data} onClick={() => key(true)}>
                {data?.gemini ? "Thay khóa" : "Thêm khóa"}
              </Button>
              {data?.gemini && (
                <Menu
                  size="s"
                  label="Tùy chọn · Gemini"
                  disabled={working}
                  items={[
                    { label: "Gỡ khóa khỏi máy này", danger: true, run: () => void act("key", () => call("gemini", { remove: true }), "Đã gỡ khóa Gemini.") },
                  ]}
                >
                  <Ellipsis />
                </Menu>
              )}
            </Line>
          </Lines>
        )}
      </Group>
      {room.data && !room.data.companion && data && <Extras room={room} pc={pc} />}
      {keying && data && <GeminiKey pc={pc} model={data.model} close={() => key(false)} />}
    </>
  );
}
function GeminiKey({ pc, model, close }: { pc: Pc; model: string; close: () => void }) {
  const [apiKey, type] = useState(""),
    [name, choose] = useState(model),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  async function save() {
    wait(true);
    fail("");
    try {
      await pc.ask("gemini", { model: name.trim(), apiKey: apiKey.trim() });
      await pc.load();
      toast("Đã lưu khóa Gemini trên máy này.");
      close();
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  return (
    <Dialog
      title="Khóa API của Gemini"
      close={close}
      locked={busy}
      foot={
        <>
          <Button onClick={close} disabled={busy}>
            Hủy
          </Button>
          <Button kind="primary" type="submit" form="gemini" busy={busy} disabled={!apiKey.trim()}>
            Lưu khóa
          </Button>
        </>
      }
    >
      <p>
        Tạo khóa ở{" "}
        <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">
          Google AI Studio
        </a>
        . Khóa chỉ lưu trên máy này. Google tính phí theo lượt dùng.
      </p>
      <form
        id="gemini"
        className="folderForm"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Secret label="Khóa API" what="khóa" autoComplete="off" value={apiKey} onChange={type} data-focus />
          <Input label="Tên model" hint="Để trống nếu không cần chọn riêng." value={name} placeholder="gemini-3.5-flash" spellCheck={false} onChange={choose} />
        {error && <Notice tone="bad">{error}</Notice>}
      </form>
    </Dialog>
  );
}
type Finder = { state: "missing" | "downloading" | "loading" | "ready" | "error"; indexed?: number; total?: number; downloaded?: number };
const findSaved = () => hub("semantic") as Promise<Finder>;
// Parts the older personal Hub can add to itself.
function Extras({ room, pc }: { room: Room; pc: Pc }) {
  const { data, busy, act, ask: call } = pc,
    { data: finder, load } = usePolled(findSaved, 3000);
  const { folder, capture, alias } = room.data!,
    [joined, join] = useState("");
  const linked = !!data!.linked || joined === room.project;
  // Writes what the AI programs read when they are opened in this folder.
  const link = async () => {
    await call("setup");
    join(room.project);
  };
  const next = "Mở lại dự án trong ứng dụng AI và cho phép kết nối.";
  const found: Record<Finder["state"], string> = {
    missing: "Tìm được tin cũ dù bạn dùng từ khác. Tải 135 MB, chạy ngay trên máy này.",
    downloading: "Đang tải, đã nhận " + Math.floor((finder?.downloaded || 0) / 1e6) + "/135 MB…",
    loading: "Đang mở…",
    ready: "Đang dùng. Đã đọc " + (finder?.indexed || 0) + "/" + (finder?.total || 0) + " mục.",
    error: "Chưa tải được. Kiểm tra mạng rồi thử lại.",
  };
  return (
    <Group title="Phần bổ sung">
      <Lines label="Phần bổ sung">
        {!data!.aiInstalled && (
          <Line icon={<PackagePlus />} title="Thành phần cho máy mới" hint="Cần để đọc tệp ZIP, tìm theo ý và nối các AI với Hub. Có thể mất vài phút.">
            <Button size="s" busy={busy === "parts"} disabled={!!busy} onClick={() => void act("parts", () => call("installAi"), "Đã cài xong.")}>
              Cài
            </Button>
          </Line>
        )}
        {finder && (
          <Line icon={<Search />} title="Tìm theo ý" hint={found[finder.state]} tone={finder.state === "error" ? "warn" : undefined}>
            {["missing", "error"].includes(finder.state) && (
              <Button size="s" disabled={!!busy} onClick={() => void act("finder", () => hub("installModel").then(load))}>
                {finder.state === "missing" ? "Tải về" : "Tải lại"}
              </Button>
            )}
          </Line>
        )}
        <Line
          icon={<FolderInput />}
          title={"AI mở trong thư mục của " + room.project}
          badge={folder && linked && <Badge tone="good">Đã nối</Badge>}
          hint={
            folder
              ? "Codex và Claude Code đọc được ghi nhớ và giao việc cho nhau qua Hub."
              : "Chọn thư mục của dự án trong mục Đồng bộ trước."
          }
          below={
            folder && (
              <Switch
                checked={capture}
                disabled={!!busy}
                onChange={(on) =>
                  void act(
                    "capture",
                    async () => {
                      await hub("bind", { project: room.project, folder, capture: on, alias });
                      if (on) await link();
                    },
                    on ? "Đang lưu. " + next : "Đã dừng lưu trong thư mục này.",
                  )
                }
                label="Lưu hội thoại ngay khi AI trả lời trong thư mục này"
                hint="Chỉ với ứng dụng bạn đã chọn lưu cả lịch sử cũ."
              />
            )
          }
        >
          {folder ? (
            <Button size="s" busy={busy === "setup"} disabled={!!busy} onClick={() => void act("setup", link, "Đã nối. " + next)}>
              {linked ? "Nối lại" : "Nối với Hub"}
            </Button>
          ) : (
            <Button size="s" onClick={() => (location.hash = "#settings/sync")}>
              Chọn thư mục
            </Button>
          )}
        </Line>
      </Lines>
    </Group>
  );
}

/* The personal Hub itself */

function ThisPc({ room, me }: { room: Room; me?: Me }) {
  const { data, error, act, ask: call, busy } = usePc(room.project);
  if (!data) return error ? <Notice tone="bad">{error}</Notice> : <Waiting lines={4} />;
  return (
    <>
      <Group title="Sao lưu và khôi phục">
        <Lines label="Sao lưu và khôi phục">
          {!data.member && <Recovery signed={!!me?.email} />}
          <Line
            icon={<DatabaseBackup />}
            title="Bản sao trên máy này"
            hint={
              "Hub tự sao lưu mỗi ngày" +
              (data.backup ? ", lần gần nhất " + moment(data.backup) : "") +
              "." +
              (data.member ? "" : " Mất máy thì mất bản này, còn Khôi phục qua VPS vẫn giữ được dữ liệu.")
            }
          >
            <Button size="s" busy={busy === "copy"} disabled={!!busy} onClick={() => void act("copy", () => hub("backup"), "Đã sao lưu trên máy này.")}>
              Sao lưu ngay
            </Button>
          </Line>
        </Lines>
      </Group>
      <Lines label="Khởi động">
        <li className="line">
          <Switch
            checked={data.startup}
            disabled={!!busy}
            onChange={(on) => void act("startup", () => call("startup", { on }))}
            label="Tự mở Hub khi đăng nhập Windows"
            hint="Đồng bộ và lưu hội thoại chạy ngay, không cần bạn mở Hub."
          />
        </li>
      </Lines>
    </>
  );
}
