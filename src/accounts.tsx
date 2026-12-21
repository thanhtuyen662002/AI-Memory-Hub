import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  UserRound,
  LogOut,
  UserRoundPlus,
  X,
  Eye,
  EyeOff,
  ShieldCheck,
  KeyRound,
  Download,
  UsersRound,
} from "lucide-react";
import { token } from "./work";
import "./accounts.css";
type State = { member: boolean; email: string; locked: boolean };
type Member = {
  email: string;
  id: string;
  active: number;
  disabled: number;
  expires: number;
};
export async function request(op: string, extra: Record<string, string> = {}) {
  const res = await fetch("/hub/account", {
    method: "POST",
    headers: { "X-Hub-Session": token, "Content-Type": "application/json" },
    body: JSON.stringify({ op, ...extra }),
  });
  const v = await res.json();
  if (!res.ok) throw Error(v.error || "Không thể xác thực.");
  return v;
}
function Sign({ state, done }: { state: State; done: (s: State) => void }) {
  const [email, setEmail] = useState(state.email),
    [password, setPassword] = useState(""),
    [repeat, confirm] = useState(""),
    [reveal, show] = useState(false),
    [busy, setBusy] = useState(false),
    [error, fail] = useState("");
  const create = !state.email;
  return (
    <form
      className="accountForm"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        fail("");
        if (create && password !== repeat)
          return fail("Hai mật khẩu chưa khớp.");
        setBusy(true);
        try {
          done(
            await request(create ? "register" : "login", { email, password }),
          );
        } catch (e) {
          fail((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="roleMark">
        <ShieldCheck />
        {state.member ? "Thành viên" : "Quản trị viên"}
      </div>
      <h2>{create ? "Đăng ký quản trị viên" : "Đăng nhập"}</h2>
      <p>
        {create
          ? "Liên kết kho hiện tại với tài khoản của bạn để bắt đầu mời đồng nghiệp."
          : "Đăng nhập để mở kho cá nhân trên máy này."}
      </p>
      <label>
        Email
        <input
          type="email"
          maxLength={160}
          autoComplete="username"
          readOnly={!create}
          value={email}
          placeholder="ban@congty.vn"
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </label>
      <label>
        Mật khẩu
        <span className="passwordWrap">
          <input
            type={reveal ? "text" : "password"}
            placeholder="Từ 14 ký tự"
            minLength={14}
            maxLength={256}
            required
            autoComplete={create ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button
            type="button"
            aria-label={reveal ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
            onClick={() => show(!reveal)}
          >
            {reveal ? <EyeOff /> : <Eye />}
          </button>
        </span>
      </label>
      {create && (
        <>
          <label>
            Nhập lại mật khẩu
            <input
              type="password"
              minLength={14}
              maxLength={256}
              autoComplete="new-password"
              required
              value={repeat}
              onChange={(e) => confirm(e.target.value)}
            />
          </label>
          <small>
            Hãy lưu mật khẩu ở nơi an toàn. Hub chưa hỗ trợ đặt lại qua email.
          </small>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="btn primary" disabled={busy}>
        <KeyRound />
        {busy ? "Đang xác thực…" : create ? "Đăng ký" : "Đăng nhập"}
      </button>
    </form>
  );
}
function AccountPanel({
  state,
  close,
  change,
}: {
  state: State;
  close: () => void;
  change: (s: State) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [people, setPeople] = useState<Member[]>([]),
    [email, setEmail] = useState(""),
    [busy, setBusy] = useState(false),
    [error, fail] = useState(""),
    [message, note] = useState(""),
    [confirm, setConfirm] = useState("");
  const load = async () => setPeople((await request("list")).members);
  useEffect(() => {
    const box = dialog.current!;
    box.showModal();
    return () => box.close();
  }, []);
  useEffect(() => {
    if (state.email && !state.member) load().catch((e) => fail(e.message));
  }, [state.email]);
  async function action(op: string, id = "") {
    if (busy) return;
    setBusy(true);
    fail("");
    note("");
    setConfirm("");
    try {
      const r = await request(op, { email, id });
      if (op === "logout") {
        change({ ...state, locked: true });
        close();
        return;
      }
      if (op === "invite") {
        const url = URL.createObjectURL(
          new Blob([r.file], { type: "application/octet-stream" }),
        );
        const a = document.createElement("a");
        a.href = url;
        a.download =
          "Memory-Hub-" +
          email.split("@")[0].replace(/[^\w-]/g, "_") +
          ".aimember";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        note(
          "Đã tạo tệp mời cho " +
            email +
            ". Gửi riêng tệp này cho đúng người trong 24 giờ.",
        );
        setEmail("");
      }
      await load();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      className="peoplePanel"
      aria-label="Tài khoản và thành viên"
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="peopleInner">
        <button
          className="closePeople"
          aria-label="Đóng tài khoản"
          onClick={close}
        >
          <X />
        </button>
        {!state.email ? (
          <Sign state={state} done={change} />
        ) : (
          <>
            <div className="roleMark">
              <ShieldCheck />
              {state.member ? "Thành viên" : "Quản trị viên"}
            </div>
            <h2>{state.member ? "Tài khoản của tôi" : "Thành viên công ty"}</h2>
            <div className="meRow">
              <span className="avatar">
                {state.email.charAt(0).toUpperCase()}
              </span>
              <strong>{state.email}</strong>
              <button
                className="btn"
                disabled={busy}
                onClick={() => action("logout")}
              >
                <LogOut />
                Đăng xuất
              </button>
            </div>
            {state.member ? (
              <p>
                Hội thoại, bộ nhớ và cây kiến thức thuộc kho riêng của bạn. Đăng
                xuất sẽ dừng đồng bộ trên máy này.
              </p>
            ) : (
              <>
                <form
                  className="inviteForm"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void action("invite");
                  }}
                >
                  <label>
                    <UserRoundPlus />
                    Mời đồng nghiệp
                    <input
                      type="email"
                      maxLength={160}
                      required
                      placeholder="Email công ty"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </label>
                  <button className="btn primary" disabled={busy || !email}>
                    <Download />
                    Tải tệp mời
                  </button>
                </form>
                <p>
                  Mỗi người có kho riêng. Tệp mời chỉ dùng để đăng ký một lần và
                  kết nối các máy của chính người đó.
                </p>
                {message && (
                  <p className="accountOK" role="status">
                    {message}
                  </p>
                )}
                <h3>
                  <UsersRound />
                  Danh sách thành viên · {people.length}
                </h3>
                {!people.length && !error && <p>Chưa có lời mời nào.</p>}
                {people.map((u) => {
                  const op = !u.active
                    ? "cancel"
                    : u.disabled
                      ? "enable"
                      : "disable";
                  const label = !u.active
                    ? "Hủy lời mời"
                    : u.disabled
                      ? "Mở khóa"
                      : "Khóa";
                  return (
                    <div className="personRow" key={u.id}>
                      <div>
                        <b>{u.email}</b>
                        <small>
                          {u.active
                            ? u.disabled
                              ? "Đã khóa"
                              : "Đang hoạt động"
                            : u.expires < Date.now()
                              ? "Đã hết hạn"
                              : "Chờ đăng ký"}
                        </small>
                      </div>
                      {confirm === u.id ? (
                        <div>
                          <button
                            className="btn"
                            onClick={() => setConfirm("")}
                          >
                            Quay lại
                          </button>
                          <button
                            className="btn primary"
                            disabled={busy}
                            onClick={() => action(op, u.id)}
                          >
                            Xác nhận
                          </button>
                        </div>
                      ) : (
                        <button
                          className="btn"
                          disabled={busy}
                          onClick={() => setConfirm(u.id)}
                        >
                          {label}
                        </button>
                      )}
                    </div>
                  );
                })}
              </>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </dialog>
  );
}
export function Accounts({ children }: { children: ReactNode }) {
  const [state, change] = useState<State>(),
    [open, setOpen] = useState(false),
    [error, fail] = useState("");
  useEffect(() => {
    if (!token) return;
    let active = true;
    const refresh = async () => {
      try {
        const s = await request("state");
        if (active) {
          change(s);
          fail("");
          if (s.locked) setOpen(false);
        }
      } catch (e) {
        if (active) fail((e as Error).message);
      }
    };
    void refresh();
    const timer = setInterval(refresh, 8000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  if (!token) return children;
  if (!state || state.locked)
    return (
      <main className="signPage">
        <div>
          <div className="signBrand">
            <img src="/hub.svg" alt="" />
            Memory Hub
          </div>
          {state ? (
            <Sign state={state} done={change} />
          ) : error ? (
            <>
              <p role="alert">{error}</p>
              <button className="btn" onClick={() => location.reload()}>
                Thử lại
              </button>
            </>
          ) : (
            <p>Đang kết nối…</p>
          )}
        </div>
      </main>
    );
  return (
    <>
      {children}
      <button
        type="button"
        className="profileButton"
        aria-label="Tài khoản và thành viên"
        title="Tài khoản và thành viên"
        onClick={() => setOpen(true)}
      >
        {state.email ? state.email.charAt(0).toUpperCase() : <UserRound />}
      </button>
      {open && (
        <AccountPanel
          state={state}
          change={change}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}
