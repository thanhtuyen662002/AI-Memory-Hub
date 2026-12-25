// Who may open the Hub on this PC: sign-in for the older personal Hub, and the
// page that stays when the Windows program has closed.
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeftRight, Combine, Download, ExternalLink, FileKey2, Laptop as Computer, UserRound, UserRoundPlus } from "lucide-react";
import { download, token, type Me } from "./hub";
import { forgetDrafts } from "./room-state";
import { Group, Line, Lines } from "./settings-parts";
import { account, openWeb } from "./this-pc";
import { Badge, Button, Dialog, Empty, Fold, Input, Notice, Overlays, Secret, Waiting, ask, toast } from "./ui";

type State = {
  // The Windows program of the website. People and devices are managed there.
  companion?: boolean;
  build?: number;
  member: boolean;
  email: string;
  locked: boolean;
  // A laptop can hold data of its own next to the data it shares with the PC.
  // The part that is not open now.
  switchTo?: "main" | "own";
  vaultState?: "unpaired" | "ready" | "incomplete";
  merge?: "ready" | "pending" | "attention";
};
type Change = (next: State) => void;
// A PC of the owner signs in with an address that Hub made up from a code.
// The text of a message is kept over a reload. A dialog and a field are not.
const typing = () => !!document.querySelector("dialog[open], [role=dialog], [role=alertdialog]") || !!(document.activeElement as HTMLInputElement | null)?.matches?.("input");
const code = (email: string) => /^(may|laptop)-(.+)@device\.local$/.exec(email)?.[2];

export function Accounts({ children }: { children: (me: Me) => ReactNode }) {
  const [state, set] = useState<State>(),
    [error, fail] = useState(""),
    [refused, refuse] = useState(false),
    [moved, leave] = useState(false);
  // Asked every few seconds. The page only hears of a change.
  const change: Change = useCallback(
    (next) => set((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next)),
    [],
  );
  useEffect(() => {
    if (!token || moved) return;
    let alive = true,
      first = true,
      misses = 0,
      build: number | undefined,
      again: ReturnType<typeof setTimeout>;
    const look = async () => {
      try {
        const next: State = await account("state");
        if (!alive) return;
        // The Windows program starts on its own page, also right after pairing.
        // A reload keeps the place the owner had gone to.
        if (first && next.companion && !history.state?.over && /^(#work|#settings\/sync)?$/.test(location.hash))
          history.replaceState(null, "", "#home");
        if (first) build = next.build;
        // Hub Windows has updated itself. This page is the old one, but what is
        // being typed stays, and a dialog is finished first.
        else if (next.build !== build && !typing()) return location.reload();
        first = false;
        misses = 0;
        refuse(false);
        fail("");
        change(next);
      } catch (e) {
        if (!alive) return;
        const no = (e as { status?: number }).status === 403;
        refuse(no);
        fail((e as Error).message);
        // One lost answer is normal, so it is asked once more. A refusal is not.
        if (++misses > 1 || no)
          set((old) => (old?.companion ? { ...old, locked: true } : old));
        else again = setTimeout(look, 1500);
      }
    };
    void look();
    const t = setInterval(look, 8000);
    addEventListener("focus", look);
    return () => {
      alive = false;
      clearInterval(t);
      clearTimeout(again);
      removeEventListener("focus", look);
    };
  }, [moved, change]);

  const me = useMemo<Me | undefined>(() => {
    if (!state) return;
    const { companion, member, email } = state,
      pc = code(email);
    async function out() {
      const yes = await ask(
        companion
          ? {
              title: "Ngắt kết nối máy này?",
              text: "Máy không nhận bộ nhớ chung nữa. Tệp và cuộc trò chuyện trên máy vẫn còn. Muốn dùng lại, mở Hub Windows trong menu Start rồi cho phép máy này trên web.",
              action: "Ngắt kết nối",
              danger: true,
            }
          : {
              title: "Đăng xuất khỏi Hub trên máy này?",
              text: member
                ? "Máy ngừng đồng bộ cho đến khi bạn đăng nhập lại. Mọi thứ đã lưu vẫn còn."
                : "Máy ngừng nhận việc từ các máy khác cho đến khi bạn đăng nhập lại. Mọi thứ đã lưu vẫn còn.",
              action: "Đăng xuất",
            },
      );
      if (!yes) return;
      try {
        await account("logout");
        forgetDrafts();
        change({ ...state!, locked: true });
      } catch (e) {
        toast((e as Error).message, "bad");
      }
    }
    return {
      email: pc ? "Máy " + pc : email,
      out: { label: companion ? "Ngắt kết nối máy này" : "Đăng xuất", run: () => void out() },
      parts: companion
        ? []
        : [
            {
              value: "people",
              label: member ? "Tài khoản" : "Tài khoản và thành viên",
              icon: <UserRound />,
              body: <People state={state} change={change} leave={() => leave(true)} />,
            },
          ],
    };
  }, [state, change]);

  // The time of this page is over, and asking again does not help.
  if (!token || (refused && !state))
    return (
      <Page title="Mở Hub từ máy này">
        <p>
          Địa chỉ này không tự mở được Hub. Mở <b>Hub Windows</b> trên màn hình chính hoặc trong menu Start. Không thấy mục đó thì mở
          lại tệp bạn đã dùng để mở Hub: <b>Finora-Windows.cmd</b> hoặc <b>Open-Hub.vbs</b>.
        </p>
      </Page>
    );
  if (moved)
    return (
      <Page title="Hub mở ở cửa sổ khác">
        <p>Dữ liệu bạn chọn mở trong một cửa sổ mới. Nếu chưa thấy, mở lại Open-Hub.vbs.</p>
      </Page>
    );
  if (!state)
    return (
      <Page title={error ? "Chưa mở được Hub" : "Đang mở Hub"}>
        {error ? (
          <Notice tone="bad" action={<Button size="s" onClick={() => location.reload()}>Thử lại</Button>}>
            {error}
          </Notice>
        ) : (
          <Waiting />
        )}
      </Page>
    );
  if (state.locked && state.companion)
    return (
      <Page title="Hub Windows đã đóng">
        <p>
          Nếu trình duyệt vừa mở một trang mới, hãy dùng trang đó. Nếu không, mở <b>Hub Windows</b> trong menu Start. Tệp và
          cuộc trò chuyện vẫn còn.
        </p>
        <Button wide icon={<ExternalLink />} onClick={() => openWeb()}>
          Mở Finora trên web
        </Button>
      </Page>
    );
  if (state.locked) return <SignIn state={state} done={change} />;
  return children(me!);
}

function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="gate">
      <div className="gateCard">
        <p className="gateBrand">
          {/* Drawn here, because a program that has closed cannot send a picture. */}
          <svg viewBox="0 0 40 40" aria-hidden="true">
            <rect width="40" height="40" rx="12" fill="var(--accent)" />
            <g fill="none" stroke="var(--on-accent)" strokeWidth="2.5" strokeLinejoin="round">
              <path d="M7 25.5 20 33l13-7.5M7 19.5 20 27l13-7.5" />
              <path d="M6 13.5 20 6l14 7.5L20 21z" fill="var(--on-accent)" stroke="none" />
            </g>
          </svg>
          Memory Hub
        </p>
        <h1>{title}</h1>
        {children}
      </div>
      <Overlays />
    </main>
  );
}
// Sends a form once and keeps what was typed when it fails.
function useSend() {
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function send(job: () => Promise<unknown>) {
    wait(true);
    fail("");
    try {
      await job();
    } catch (e) {
      fail((e as Error).message);
    }
    wait(false);
  }
  return { busy, error, fail, send };
}
const submitted = (run: () => void) => (e: FormEvent) => {
  e.preventDefault();
  run();
};
function SignIn({ state, done }: { state: State; done: Change }) {
  const [password, type] = useState(""),
    { busy, error, send } = useSend();
  const pc = code(state.email);
  return (
    <Page title="Đăng nhập">
      {pc && <p>Nhập mật khẩu máy mà bạn đặt khi ghép máy này.</p>}
      <form
        className="folderForm"
        onSubmit={submitted(() => void send(async () => done(await account("login", { email: state.email, password }))))}
      >
        {!pc && <Input label="Email" type="email" autoComplete="username" readOnly value={state.email} />}
        <Secret label={pc ? "Mật khẩu máy" : "Mật khẩu"} autoComplete="current-password" maxLength={256} autoFocus value={password} error={error} onChange={type} />
        <Button type="submit" kind="primary" wide busy={busy} disabled={!password}>
          Đăng nhập
        </Button>
      </form>
    </Page>
  );
}

/* Settings: the account, the people, and the data of a laptop */

type Person = { id: string; email: string; active: number; disabled: number; expires: number };
function People({ state, change, leave }: { state: State; change: Change; leave: () => void }) {
  if (!state.email) return <Register change={change} />;
  const pc = code(state.email);
  return (
    <>
      <Group title={state.member ? "Tài khoản của bạn" : "Quản trị viên"}>
        <Lines>
          <Line
            icon={pc ? <Computer /> : <UserRound />}
            title={pc ? "Máy này của bạn" : state.email}
            hint={
              pc
                ? "Đăng nhập bằng mật khẩu máy mà bạn đặt khi ghép."
                : state.member
                  ? "Cuộc trò chuyện và ghi nhớ trong Hub này là của riêng bạn."
                  : "Bạn mời được người khác và ghép thêm máy."
            }
          />
        </Lines>
      </Group>
      {(state.switchTo || state.merge) && <Laptop state={state} leave={leave} />}
      {!state.member && <Members />}
    </>
  );
}
function Register({ change }: { change: Change }) {
  const [email, name] = useState(""),
    [password, type] = useState(""),
    [again, repeat] = useState(""),
    { busy, error, fail, send } = useSend();
  function save() {
    if (password.length < 10) return fail("Mật khẩu cần từ 10 ký tự.");
    if (password !== again) return fail("Hai mật khẩu chưa khớp.");
    void send(async () => {
      change(await account("register", { email: email.trim(), password }));
      toast("Đã tạo tài khoản quản trị.");
    });
  }
  return (
    <Group
      title="Tạo tài khoản quản trị"
      hint="Có tài khoản, bạn khóa được Hub trên máy này, mời người khác và ghép thêm máy. Dữ liệu đang có vẫn giữ nguyên."
    >
      <form className="folderForm narrow" onSubmit={submitted(save)}>
        <Input label="Email" type="email" autoComplete="username" maxLength={160} required value={email} onChange={name} />
        <Secret
          label="Mật khẩu"
          hint="Từ 10 ký tự. Hub không đặt lại được mật khẩu, hãy lưu ở nơi an toàn."
          autoComplete="new-password"
          maxLength={256}
          value={password}
          onChange={type}
        />
        <Secret label="Nhập lại mật khẩu" autoComplete="new-password" maxLength={256} value={again} error={error} onChange={repeat} />
        <div className="acts">
          <Button type="submit" kind="primary" busy={busy} disabled={!email.trim() || !password || !again}>
            Tạo tài khoản
          </Button>
        </div>
      </form>
    </Group>
  );
}
function Members() {
  const [people, list] = useState<Person[]>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(""),
    [inviting, invite] = useState(false);
  const load = useCallback(() => account("list").then((v) => list(v.members), (e) => fail(e.message)), []);
  useEffect(() => void load(), [load]);
  async function act(p: Person, op: "cancel" | "enable" | "disable") {
    const pc = code(p.email);
    const yes =
      op === "enable" ||
      (await ask(
        op === "cancel"
          ? {
              title: pc ? "Hủy mã ghép " + pc + "?" : "Hủy lời mời cho " + p.email + "?",
              text: pc ? "Máy mới không ghép được bằng mã này nữa." : "Tệp mời đã gửi sẽ không dùng được nữa.",
              action: pc ? "Hủy mã ghép" : "Hủy lời mời",
              cancel: "Giữ lại",
              danger: true,
            }
          : {
              title: "Khóa " + (pc ? "máy " + pc : p.email) + "?",
              text: pc
                ? "Máy đó bị đăng xuất và ngừng đồng bộ. Dữ liệu trên máy vẫn còn, bạn mở khóa lại được."
                : "Người này bị đăng xuất và ngừng đồng bộ. Dữ liệu của họ vẫn còn, bạn mở khóa lại được.",
              action: "Khóa",
              danger: true,
            },
      ));
    if (!yes) return;
    wait(p.id);
    fail("");
    try {
      await account(op, { id: p.id });
    } catch (e) {
      fail((e as Error).message);
    }
    await load();
    wait("");
  }
  return (
    <Group
      title="Người và máy khác"
      hint="Mỗi người có dữ liệu riêng. Máy bạn ghép thêm cũng nằm trong danh sách này."
      action={
        <Button icon={<UserRoundPlus />} onClick={() => invite(true)}>
          Mời người
        </Button>
      }
    >
      {error && <Notice tone="bad">{error}</Notice>}
      {!people ? (
        !error && <Waiting />
      ) : people.length ? (
        <Lines label="Người và máy khác">
          {people.map((p) => {
            const pc = code(p.email),
              late = !p.active && p.expires < Date.now();
            return (
              <Line
                key={p.id}
                icon={pc ? <Computer /> : <UserRound />}
                title={pc ? "Máy " + pc : p.email}
                badge={p.active && p.disabled ? <Badge tone="warn">Đã khóa</Badge> : undefined}
                hint={
                  p.active
                    ? p.disabled
                      ? "Không vào được cho đến khi bạn mở khóa"
                      : "Đang dùng"
                    : (pc ? "Mã ghép" : "Lời mời") + (late ? " đã hết hạn" : " đang chờ được dùng")
                }
              >
                <Button
                  size="s"
                  busy={busy === p.id}
                  disabled={!!busy}
                  onClick={() => void act(p, !p.active ? "cancel" : p.disabled ? "enable" : "disable")}
                >
                  {!p.active ? (pc ? "Hủy mã ghép" : "Hủy lời mời") : p.disabled ? "Mở khóa" : "Khóa"}
                </Button>
              </Line>
            );
          })}
        </Lines>
      ) : (
        <Empty icon={<UserRoundPlus />} title="Chưa mời ai">
          <span>Mời đồng nghiệp để họ dùng Hub với dữ liệu riêng của mình.</span>
        </Empty>
      )}
      {inviting && <Invite load={load} close={() => invite(false)} />}
    </Group>
  );
}
function Invite({ load, close }: { load: () => Promise<unknown>; close: () => void }) {
  const [email, name] = useState(""),
    [sent, done] = useState(""),
    { busy, error, send } = useSend();
  const save = () =>
    void send(async () => {
      const to = email.trim();
      const { file } = await account("invite", { email: to });
      download("Memory-Hub-" + to.split("@")[0].replace(/[^\w-]/g, "_") + ".aimember", file);
      done(to);
      await load();
    });
  if (sent)
    // The key makes it a new button, which takes the keyboard.
    return (
      <Dialog title="Đã tạo tệp mời" close={close} foot={<Button key="done" kind="primary" autoFocus onClick={close}>Xong</Button>}>
        <p>
          Gửi riêng tệp vừa tải cho <b>{sent}</b> trong 24 giờ. Người đó mở Open-Hub.vbs trong thư mục ops của gói Windows, chọn
          Dùng tệp kết nối rồi đặt mật khẩu của mình.
        </p>
      </Dialog>
    );
  return (
    <Dialog
      title="Mời người dùng Hub"
      size="s"
      close={close}
      locked={busy}
      foot={
        <>
          <Button onClick={close} disabled={busy}>
            Hủy
          </Button>
          <Button kind="primary" type="submit" form="invite" icon={<Download />} busy={busy} disabled={!email.trim()}>
            Tải tệp mời
          </Button>
        </>
      }
    >
      <form id="invite" onSubmit={submitted(save)}>
        <Input label="Email" type="email" maxLength={160} required autoComplete="off" value={email} error={error} onChange={name} data-focus />
      </form>
    </Dialog>
  );
}

type RecoveryState = { enabled: boolean; revision: string };
// A copy of the key on the VPS, sealed with a password of its own. The row asks
// for the state itself, because it matters before the owner opens anything.
export function Recovery({ signed }: { signed: boolean }) {
  const [state, set] = useState<RecoveryState>(),
    [open, show] = useState(false),
    { busy, error, send } = useSend();
  const load = () => send(async () => set(await account("recoveryStatus")));
  useEffect(() => {
    if (signed) void load();
  }, [signed]);
  const on = !!state?.enabled;
  return (
    <Line
      icon={<FileKey2 />}
      title="Khôi phục qua VPS"
      badge={on ? <Badge tone="good">Đang bật</Badge> : state && <Badge tone="warn">Chưa bật</Badge>}
      hint={
        signed
          ? "Lấy lại toàn bộ dữ liệu trên một máy mới, bằng khóa VPS và một mật khẩu riêng."
          : "Lấy lại toàn bộ dữ liệu trên một máy mới. Cần có tài khoản quản trị."
      }
    >
      {signed ? (
        <Button size="s" onClick={() => show(true)}>
          {on ? "Thay đổi" : "Thiết lập"}
        </Button>
      ) : (
        <Button size="s" onClick={() => (location.hash = "#settings/people")}>
          Tạo tài khoản
        </Button>
      )}
      {open && (
        <RecoveryDialog
          state={state}
          set={set}
          close={() => show(false)}
          waiting={
            error ? (
              <Notice tone="bad" action={<Button size="s" busy={busy} onClick={() => void load()}>Thử lại</Button>}>
                {error}
              </Notice>
            ) : (
              <Waiting label="Đang hỏi VPS…" />
            )
          }
        />
      )}
    </Line>
  );
}
function RecoveryDialog({ state, set, waiting, close }: {
  state?: RecoveryState;
  set: (next: RecoveryState) => void;
  // Until the VPS has answered.
  waiting: ReactNode;
  close: () => void;
}) {
  const [mode, go] = useState<"" | "save" | "remove">(""),
    [mine, own] = useState(""),
    [password, type] = useState(""),
    [again, repeat] = useState(""),
    { busy, error, fail, send } = useSend();
  function save(revision: string) {
    if (mode !== "remove") {
      if (password.trim().length < 10) return fail("Mật khẩu khôi phục cần từ 10 ký tự.");
      if (password === mine) return fail("Mật khẩu khôi phục phải khác mật khẩu quản trị.");
      if (password !== again) return fail("Hai mật khẩu khôi phục chưa khớp.");
    }
    void send(async () => {
      set(
        await (mode === "remove"
          ? account("recoveryRemove", { revision, adminPassword: mine, confirm: "remove" })
          : account("recoverySave", { revision, adminPassword: mine, password, repeat: again })),
      );
      toast({ "": "Đã bật khôi phục qua VPS.", save: "Đã đổi mật khẩu khôi phục.", remove: "Đã tắt khôi phục qua VPS." }[mode]);
      go("");
      own("");
      type("");
      repeat("");
    });
  }
  const form = state && (mode || !state.enabled);
  return (
    <Dialog
      title="Khôi phục qua VPS"
      close={close}
      locked={busy}
      foot={
        form && (
          <>
            <Button disabled={busy} onClick={() => (mode ? go("") : close())}>
              {mode ? "Quay lại" : "Hủy"}
            </Button>
            <Button
              kind={mode === "remove" ? "danger" : "primary"}
              type="submit"
              form="recovery"
              busy={busy}
              disabled={!mine || (mode !== "remove" && (!password || !again))}
            >
              {mode === "remove" ? "Tắt khôi phục" : state.enabled ? "Đổi mật khẩu" : "Bật khôi phục"}
            </Button>
          </>
        )
      }
    >
      {!state ? (
        waiting
      ) : form ? (
        <form id="recovery" className="folderForm" onSubmit={submitted(() => save(state.revision))}>
          <p>
            {mode === "remove"
              ? "Bản khóa trên VPS bị xóa, nên không lấy lại được dữ liệu trên máy mới nữa. Các máy đã ghép vẫn đồng bộ."
              : "Hub mã hóa khóa dữ liệu ngay trên máy này rồi mới gửi lên VPS. Quên mật khẩu khôi phục thì không ai mở được."}
          </p>
          <Secret label="Mật khẩu quản trị" autoComplete="current-password" maxLength={256} value={mine} onChange={own} data-focus autoFocus />
          {mode !== "remove" && (
            <>
              <Secret
                label="Mật khẩu khôi phục mới"
                hint="Từ 10 ký tự, khác mật khẩu quản trị. Hãy cất trong trình quản lý mật khẩu."
                autoComplete="new-password"
                maxLength={256}
                value={password}
                onChange={type}
              />
              <Secret label="Nhập lại mật khẩu khôi phục" autoComplete="new-password" maxLength={256} value={again} onChange={repeat} />
            </>
          )}
          {error && <Notice tone="bad">{error}</Notice>}
        </form>
      ) : (
        <>
          <p>
            Khi cần: trên máy mới, mở Open-Hub.vbs trong thư mục ops của gói Windows, chọn Dùng khóa VPS, bấm Kiểm tra VPS rồi chọn
            Khôi phục dữ liệu chung.
          </p>
          <div className="acts">
            <Button autoFocus onClick={() => go("save")}>
              Đổi mật khẩu khôi phục
            </Button>
            <Button onClick={() => go("remove")}>Tắt khôi phục</Button>
          </div>
        </>
      )}
    </Dialog>
  );
}

const pairing = /^http:\/\/127\.0\.0\.1:\d+\/#\w{64}$/;
// A laptop that started on its own keeps that data apart until it is merged.
function Laptop({ state, leave }: { state: State; leave: () => void }) {
  const [link, keep] = useState(""),
    [merging, merge] = useState(false),
    { busy, error, send } = useSend();
  const other = state.switchTo === "main" ? "dữ liệu chung" : "dữ liệu riêng của laptop";
  function pair() {
    // Opened by the click itself, or the browser would block it.
    const tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    void send(async () => {
      try {
        const { url } = await account("pairPrimary");
        if (!pairing.test(url)) throw Error("Không mở được cửa sổ ghép máy.");
        keep(url);
        tab?.location.replace(url);
      } catch (e) {
        tab?.close();
        throw e;
      }
    });
  }
  async function change() {
    const yes = await ask({
      title: "Mở " + other + "?",
      text: "Trang này đóng lại và Hub mở một cửa sổ khác. Hai phần dữ liệu được lưu riêng. Nội dung đang gõ sẽ mất.",
      action: "Mở " + other,
    });
    if (yes)
      void send(async () => {
        await account("switchVault");
        forgetDrafts();
        leave();
      });
  }
  return (
    <Group title="Dữ liệu trên laptop này">
      {error && <Notice tone="bad">{error}</Notice>}
      <Lines label="Dữ liệu trên laptop này">
        {state.vaultState === "unpaired" && (
          <Line
            icon={<ArrowLeftRight />}
            title="Chưa ghép với dữ liệu chung"
            hint="Bạn đang dùng dữ liệu riêng của laptop. Ghép để dùng chung cuộc trò chuyện và ghi nhớ với máy chính."
          >
            {link && (
              <Button size="s" onClick={() => window.open(link, "_blank", "noopener,noreferrer")}>
                Mở lại trang ghép
              </Button>
            )}
            <Button size="s" busy={busy} onClick={pair}>
              Ghép
            </Button>
          </Line>
        )}
        {state.vaultState === "incomplete" && (
          <Line icon={<ArrowLeftRight />} title={"Chưa mở được " + other} hint="Phần dữ liệu đó thiếu thông tin. Phần đang mở vẫn dùng bình thường." tone="warn" />
        )}
        {state.vaultState === "ready" && state.switchTo && (
          <Line icon={<ArrowLeftRight />} title={"Đang mở " + (other === "dữ liệu chung" ? "dữ liệu riêng của laptop" : "dữ liệu chung")} hint={"Hub trên laptop này còn giữ " + other + "."}>
            <Button size="s" busy={busy} onClick={() => void change()}>
              Mở {other}
            </Button>
          </Line>
        )}
        {state.merge && (
          <Line
            icon={<Combine />}
            title="Gộp dữ liệu riêng vào dữ liệu chung"
            hint={
              state.merge === "pending"
                ? "Đang gửi lên VPS. Hub tự gửi tiếp khi có mạng."
                : state.merge === "attention"
                  ? "Có mục đã đổi trên VPS. Hãy xem lại trước khi gộp."
                  : "Xem trước rồi mới gộp. Dữ liệu riêng của laptop vẫn giữ nguyên."
            }
            tone={state.merge === "attention" ? "warn" : undefined}
          >
            <Button size="s" onClick={() => merge(true)}>
              {state.merge === "pending" ? "Kiểm tra" : "Xem trước"}
            </Button>
          </Line>
        )}
      </Lines>
      {merging && <Merge pending={state.merge === "pending"} close={() => merge(false)} />}
    </Group>
  );
}
type Found = {
  token?: string;
  events: number;
  threads: number;
  notes: number;
  attachments: number;
  bytes: number;
  duplicates: number;
  deleted: number;
  conflicts: number;
  projects: string[];
  warnings: { project: string; title: string }[];
  pending?: boolean;
  attention?: boolean;
};
function Merge({ pending, close }: { pending: boolean; close: () => void }) {
  const [step, go] = useState<"ask" | "seen" | "sending" | "done">(pending ? "sending" : "ask"),
    [found, show] = useState<Found>(),
    [mine, own] = useState(""),
    [shared, other] = useState(""),
    { busy, error, send } = useSend();
  // A preview holds data on this PC until it is used or dropped.
  const held = useRef("");
  useEffect(
    () => () => {
      if (held.current) void account("mergeCancel", { token: held.current }).catch(() => {});
    },
    [],
  );
  const run = (op: "mergePreview" | "mergeCommit" | "mergeRetry", values = {}) =>
    void send(async () => {
      let v: Found;
      try {
        v = await account(op, values);
      } catch (e) {
        // A preview that failed to go through is not valid any more.
        if (op === "mergeCommit") {
          held.current = "";
          go("ask");
        }
        throw e;
      }
      held.current = v.token || "";
      if (v.attention && !v.pending) {
        go("ask");
        throw Error("Có mục đã bị xóa hoặc đổi trên VPS. Dữ liệu riêng vẫn còn nguyên. Hãy xem trước lại.");
      }
      if (op !== "mergeRetry") show(v);
      own("");
      other("");
      go(v.pending ? "sending" : op === "mergePreview" ? "seen" : "done");
    });
  const facts: [string, number][] = found
    ? [
        ["Cuộc trò chuyện có phần mới", found.threads],
        ["Ghi nhớ", found.notes],
        ["Tệp đính kèm" + (found.bytes > 1024 ? ", " + Math.round(found.bytes / 1024).toLocaleString("vi-VN") + " KB" : ""), found.attachments],
        ["Đã có sẵn, bỏ qua", found.duplicates],
        ["Đã xóa ở dữ liệu chung, bỏ qua", found.deleted],
        ["Khác nhau, giữ cả hai bản", found.conflicts],
      ]
    : [];
  const nothing = step === "seen" && !found?.token;
  return (
    <Dialog
      title="Gộp dữ liệu của laptop"
      close={close}
      locked={busy}
      foot={
        step === "ask" ? (
          <>
            <Button onClick={close} disabled={busy}>
              Hủy
            </Button>
            <Button kind="primary" type="submit" form="merge" busy={busy} disabled={!mine || !shared}>
              Xem trước
            </Button>
          </>
        ) : step === "seen" && !nothing ? (
          <>
            <Button onClick={close} disabled={busy}>
              Hủy
            </Button>
            <Button kind="primary" busy={busy} onClick={() => run("mergeCommit", { token: held.current })}>
              Sao lưu và gộp {found!.events} mục
            </Button>
          </>
        ) : step === "sending" ? (
          <>
            <Button onClick={close}>Đóng</Button>
            <Button kind="primary" busy={busy} onClick={() => run("mergeRetry")}>
              Kiểm tra lại
            </Button>
          </>
        ) : (
          <Button kind="primary" onClick={close}>
            Đóng
          </Button>
        )
      }
    >
      {step === "ask" && (
        <form
          id="merge"
          className="folderForm"
          onSubmit={submitted(() => run("mergePreview", { laptopPassword: mine, primaryPassword: shared }))}
        >
          <p>Nhập hai mật khẩu máy để xem trước. Hub sao lưu cả hai phần trước khi ghi.</p>
          <Secret label="Mật khẩu của dữ liệu riêng trên laptop" autoComplete="off" maxLength={256} value={mine} onChange={own} data-focus />
          <Secret label="Mật khẩu máy khi ghép dữ liệu chung" autoComplete="off" maxLength={256} value={shared} onChange={other} />
        </form>
      )}
      {step === "seen" && (
        <>
          <p>
            {nothing
              ? "Không có gì mới để gộp."
              : "Sẽ thêm " + found!.events + " mục" + (found!.projects.length ? " vào " + found!.projects.join(", ") : "") + "."}
          </p>
          <dl className="facts">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {!!found!.warnings.length && (
            <Fold title={"Xem " + found!.warnings.length + " cuộc trò chuyện khác nhau"}>
              <ul className="fileList titles">
                {found!.warnings.map((w, i) => (
                  <li key={i}>
                    <span>{w.title}</span>
                    <small>{w.project}</small>
                  </li>
                ))}
              </ul>
            </Fold>
          )}
          {!nothing && (
            <Notice quiet>
              Bản xem trước dùng được trong 5 phút. Sau khi gộp, Hub mở dữ liệu chung mỗi lần khởi động. Thay đổi sau này trong dữ
              liệu riêng không tự gộp nữa. Mật khẩu, tài khoản AI và quyền nhận việc không được chép sang.
            </Notice>
          )}
        </>
      )}
      {step === "sending" && <Notice>Đã lưu trên máy này. Hub tự gửi lên VPS khi có mạng.</Notice>}
      {step === "done" && <Notice tone="good">Đã gộp và VPS đã xác nhận. Dữ liệu riêng của laptop vẫn còn.</Notice>}
      {error && <Notice tone="bad">{error}</Notice>}
    </Dialog>
  );
}
