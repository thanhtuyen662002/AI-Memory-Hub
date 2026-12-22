// Settings that only a Hub on a PC has.
import { useCallback, useEffect, useState } from "react";
import {
  Bot,
  DatabaseBackup,
  Ellipsis,
  FileKey2,
  FolderInput,
  Laptop,
  MessagesSquare,
  Monitor,
  PackagePlus,
  RefreshCw,
  Search,
  UserRound,
} from "lucide-react";
import { gauge } from "./account-words";
import { download, type Me } from "./hub";
import { Mark, title } from "./marks";
import type { Room } from "./room-state";
import type { Section } from "./settings";
import { Group, Line, Lines } from "./settings-parts";
import { Sources } from "./sources";
import { account, hub, usePc, usePolled, useSync, type Pc } from "./this-pc";
import { hosted } from "./transport";
import { Button, Dialog, Fold, Input, Menu, Meter, Notice, Secret, Segmented, Switch, Waiting, ask, toast } from "./ui";
import type { Limit } from "./vps";

export const localSections = ({ room, me }: { room: Room; me?: Me }): Section[] =>
  hosted
    ? []
    : [
        { value: "sources", label: "Hội thoại trên máy này", icon: <MessagesSquare />, body: <Sources room={room} />, group: "Máy này" },
        { value: "tools", label: "Công cụ AI trên máy", icon: <Bot />, body: <Tools room={room} />, group: "Máy này" },
        { value: "pc", label: "Máy và sao lưu", icon: <Laptop />, body: <ThisPc room={room} me={me} />, group: "Máy này" },
      ];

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
    [checking, check] = useState(true),
    [error, fail] = useState(""),
    [keying, key] = useState(false);
  const look = useCallback(
    async (force = false) => {
      check(true);
      fail("");
      await Promise.all([
        call("versions").then(show),
        call("quotas", { force }).then((v) => count(v.agents)),
      ]).catch((e) => fail(e.message));
      check(false);
    },
    [call],
  );
  // Signing in ends in the browser. Its last word is the time to look again.
  const login = data?.loginStatus;
  useEffect(() => void look(), [look, login?.text]);
  async function install(t: Tool) {
    const yes = await ask({
      title: (t.current ? "Cập nhật " : "Cài ") + title[t.id] + " " + t.latest + "?",
      text: "Hub tải một bản riêng, kiểm tra rồi dùng cho các lượt sau. Bản bạn đã cài trên máy vẫn giữ nguyên.",
      action: t.current ? "Cập nhật" : "Cài",
    });
    if (!yes) return;
    await act(t.id, () => call("installCli", { id: t.id, version: t.latest }), title[t.id] + " " + t.latest + " đã sẵn sàng.");
    void look(true);
  }
  const working = !!busy || !!data?.installing;
  return (
    <>
      <Group
        title="Công cụ AI trên máy này"
        hint="Dùng khi việc chạy ngay trên máy này, bằng tài khoản đã đăng nhập ở đây."
        action={
          <Button icon={<RefreshCw />} busy={checking && !!tools} disabled={working} onClick={() => void look(true)}>
            Kiểm tra
          </Button>
        }
      >
        {error && <Notice tone="bad">{error}</Notice>}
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
          <Button kind="primary" busy={busy} disabled={!apiKey.trim()} onClick={() => void save()}>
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
      <Secret label="Khóa API" what="khóa" autoComplete="off" value={apiKey} onChange={type} />
      <Fold title="Chọn model khác">
        <Input label="Tên model" value={name} placeholder="gemini-3.5-flash" spellCheck={false} onChange={choose} />
      </Fold>
      {error && <Notice tone="bad">{error}</Notice>}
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
    [naming, name] = useState(false);
  const bind = (next: object) => hub("bind", { project: room.project, folder, capture, alias, ...next });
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
                  void act("capture", () => bind({ capture: on }), on ? "Đang lưu hội thoại trong thư mục này." : "Đã dừng lưu trong thư mục này.")
                }
                label="Lưu hội thoại ngay khi AI trả lời trong thư mục này"
                hint="Chỉ với ứng dụng bạn đã chọn lưu cả lịch sử cũ. Bật xong hãy bấm Nối với Hub một lần nữa."
              />
            )
          }
        >
          {folder ? (
            <Button
              size="s"
              busy={busy === "setup"}
              disabled={!!busy}
              onClick={() =>
                void act("setup", () => call("setup"), "Đã nối. Mở lại dự án trong ứng dụng AI và cho phép kết nối.")
              }
            >
              Nối với Hub
            </Button>
          ) : (
            <Button size="s" onClick={() => (location.hash = "#settings/sync")}>
              Chọn thư mục
            </Button>
          )}
        </Line>
        <Line
          icon={<UserRound />}
          title={"Tên tài khoản: " + alias}
          hint={"Ghi cạnh hội thoại bạn nhập vào " + room.project + ", để phân biệt khi có nhiều tài khoản."}
        >
          <Button size="s" onClick={() => name(true)}>
            Đổi tên
          </Button>
        </Line>
      </Lines>
      {naming && (
        <Rename
          title="Tên tài khoản của dự án"
          label="Tên tài khoản"
          hint="Chỉ để phân loại hội thoại. AI vẫn dùng tài khoản đang đăng nhập."
          max={50}
          name={alias}
          save={(alias) => bind({ alias })}
          close={() => name(false)}
        />
      )}
    </Group>
  );
}

/* The PC itself */

function ThisPc({ room, me }: { room: Room; me?: Me }) {
  const sync = useSync(room.project),
    pc = usePc(room.project),
    { data, error, act, call, busy } = sync;
  const [naming, name] = useState(false),
    [adding, add] = useState(false);
  if (!data || !pc.data || !room.data) return error || pc.error ? <Notice tone="bad">{error || pc.error}</Notice> : <Waiting lines={4} />;
  const { local } = data,
    personal = !room.data.companion;
  return (
    <>
      <Group title="Máy này">
        <Lines label="Máy này">
          <Line icon={<Monitor />} title={local.name} hint="Tên hiện trên web và trên các máy khác của bạn.">
            <Button size="s" onClick={() => name(true)}>
              Đổi tên
            </Button>
          </Line>
          <Line icon={<DatabaseBackup />} title="Bản sao lưu" hint="Hub tự sao lưu mỗi ngày trên máy này. Bản sao được mã hóa.">
            <Button size="s" busy={busy === "copy"} disabled={!!busy} onClick={() => void act("copy", () => hub("backup"), "Đã sao lưu trên máy này.")}>
              Sao lưu ngay
            </Button>
            <Menu
              size="s"
              label="Tùy chọn · Bản sao lưu"
              items={[{ label: "Mở thư mục sao lưu", run: () => void act("copies", () => pc.ask("folder", { id: "backups" })) }]}
            >
              <Ellipsis />
            </Menu>
          </Line>
          {personal && (
            <li className="line">
              <Switch
                checked={pc.data.startup}
                disabled={!!pc.busy}
                onChange={(on) => void pc.act("startup", () => pc.ask("startup", { on }))}
                label="Tự mở Hub khi đăng nhập Windows"
              />
            </li>
          )}
          {personal && (
            <li className="line">
              <Switch
                checked={local.allow}
                disabled={!!busy || (!local.folder && !local.allow)}
                onChange={(allow) => void act("allow", () => call("configure", { allow, folder: local.folder }))}
                label={"Nhận việc cho " + room.project + " từ các máy của bạn"}
                hint={
                  local.folder
                    ? "Trước khi sửa tệp hoặc chạy kiểm thử, Hub vẫn hỏi bạn trên máy này."
                    : "Chọn thư mục của dự án trong mục Đồng bộ trước."
                }
              />
            </li>
          )}
        </Lines>
      </Group>
      {personal && (
        <Group title="Thêm máy Windows khác" hint="Chỉ dành cho máy của chính bạn. Máy mới dùng chung cuộc trò chuyện, ghi nhớ và dự án với máy này.">
          {local.member ? (
            <Lines>
              <Line icon={<FileKey2 />} title="Tệp kết nối" hint="Trên máy mới, mở Open-Hub.vbs trong thư mục ops của gói Windows, chọn Dùng tệp kết nối rồi nhập mật khẩu bạn dùng để đăng nhập Hub này.">
                <Button size="s" busy={busy === "file"} disabled={!!busy} onClick={() => void act("file", () => account("deviceFile").then(saveFile), "Đã tải tệp kết nối.")}>
                  Tải tệp
                </Button>
              </Line>
            </Lines>
          ) : (
            <div className="acts">
              <Button icon={<Laptop />} onClick={() => add(true)}>
                Thêm máy
              </Button>
            </div>
          )}
        </Group>
      )}
      {naming && (
        <Rename
          title="Đổi tên máy"
          label="Tên máy"
          max={48}
          name={local.name}
          save={(next) => call("configure", { name: next }).then(sync.load)}
          close={() => name(false)}
        />
      )}
      {adding && <AddPc pc={pc} signed={!!me?.email} close={() => add(false)} />}
    </>
  );
}
const saveFile = ({ file }: { file: string }) => download("Hub-may-ca-nhan.aimember", file);
function Rename({ title, label, hint, max, name: old, save, close }: {
  title: string;
  label: string;
  hint?: string;
  max: number;
  name: string;
  save: (name: string) => Promise<unknown>;
  close: () => void;
}) {
  const [name, type] = useState(old),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  async function done() {
    wait(true);
    fail("");
    try {
      await save(name.trim());
      close();
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  return (
    <Dialog
      title={title}
      size="s"
      close={close}
      locked={busy}
      foot={
        <>
          <Button onClick={close} disabled={busy}>
            Hủy
          </Button>
          <Button kind="primary" type="submit" form="rename" busy={busy} disabled={!name.trim()}>
            Lưu tên
          </Button>
        </>
      }
    >
      <form
        id="rename"
        onSubmit={(e) => {
          e.preventDefault();
          void done();
        }}
      >
        <Input label={label} hint={hint} maxLength={max} value={name} error={error} onChange={type} data-focus />
      </form>
    </Dialog>
  );
}
type Way = "vps" | "file" | "pack";
// Three ways to let another PC of the same person in. Each has its own password.
function AddPc({ pc, signed, close }: { pc: Pc; signed: boolean; close: () => void }) {
  const [way, take] = useState<Way>(signed ? "vps" : "pack"),
    [password, type] = useState(""),
    [again, repeat] = useState(""),
    [done, finish] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  async function start() {
    if (password !== again) return fail("Hai mật khẩu chưa khớp.");
    wait(true);
    fail("");
    try {
      if (way === "pack") {
        const { data } = await pc.ask("pair", { pass: password });
        download("Memory-Hub.aimh", data);
        finish("Trên máy mới, mở Open-Hub.vbs trong thư mục ops của gói Windows, chọn Dùng tệp kết nối, chọn tệp Memory-Hub.aimh rồi nhập mật khẩu vừa đặt.");
      } else {
        const v = await account(way === "vps" ? "prepareDirect" : "companion", { password });
        if (way === "file") saveFile(v);
        finish(
          way === "vps"
            ? "Trong 24 giờ tới, trên máy mới, mở Open-Hub.vbs trong thư mục ops của gói Windows, chọn Trực tiếp với VPS, bấm Kiểm tra VPS, chọn mã " +
                v.device +
                " rồi nhập mật khẩu vừa đặt. Mã chỉ dùng một lần."
            : "Trên máy mới, mở Open-Hub.vbs trong thư mục ops của gói Windows, chọn Dùng tệp kết nối, chọn tệp Hub-may-ca-nhan.aimember rồi nhập mật khẩu vừa đặt.",
        );
      }
      type("");
      repeat("");
    } catch (e) {
      fail((e as Error).message);
    }
    wait(false);
  }
  if (done)
    return (
      <Dialog title="Làm tiếp trên máy mới" close={close} foot={<Button kind="primary" onClick={close}>Xong</Button>}>
        <p>{done}</p>
        {way !== "vps" && (
          <Notice tone="warn" quiet>
            Giữ tệp và mật khẩu ở hai nơi khác nhau. Ai có cả hai sẽ đọc được dữ liệu của bạn.
          </Notice>
        )}
      </Dialog>
    );
  return (
    <Dialog
      title="Thêm máy Windows"
      close={close}
      locked={busy}
      foot={
        <>
          <Button onClick={close} disabled={busy}>
            Hủy
          </Button>
          <Button kind="primary" type="submit" form="addPc" busy={busy} disabled={password.length < 10 || !again}>
            {way === "vps" ? "Cho phép ghép" : "Tải tệp"}
          </Button>
        </>
      }
    >
      <Segmented
        cards
        showLabel
        label="Cách ghép"
        value={way}
        onChange={take}
        options={[
          { value: "vps", label: "Qua VPS", hint: "Máy mới đã có khóa quản trị VPS", disabled: !signed },
          { value: "file", label: "Bằng tệp kết nối", hint: "Chép một tệp nhỏ sang máy mới", disabled: !signed },
          { value: "pack", label: "Bằng gói đầy đủ", hint: "Có cả khóa giải mã. Máy mới cần khóa SSH" },
        ]}
      />
      {!signed && (
        <Notice action={<Button size="s" onClick={() => (location.hash = "#settings/people")}>Tạo tài khoản</Button>}>
          Hai cách đầu cần có tài khoản quản trị trên Hub này.
        </Notice>
      )}
      <form
        id="addPc"
        className="folderForm"
        onSubmit={(e) => {
          e.preventDefault();
          void start();
        }}
      >
        <Secret label="Mật khẩu cho máy mới" hint="Từ 10 ký tự, khác mật khẩu của tài khoản." autoComplete="new-password" maxLength={256} value={password} onChange={type} />
        <Secret label="Nhập lại mật khẩu" autoComplete="new-password" maxLength={256} value={again} error={error} onChange={repeat} />
      </form>
    </Dialog>
  );
}
