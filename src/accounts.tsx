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
type State = {
  companion?: boolean;
  member: boolean;
  email: string;
  locked: boolean;
  switchTo?: string;
  vaultState?: "unpaired" | "ready" | "incomplete";
  merge?: "ready" | "pending" | "attention";
};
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
            placeholder="Từ 10 ký tự"
            minLength={10}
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
              minLength={10}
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
type RecoveryState = { enabled: boolean; revision: string };
function VaultRecovery() {
  const [expanded, expand] = useState(false),
    [state, setState] = useState<RecoveryState>(),
    [busy, wait] = useState(false),
    [mode, select] = useState<"save" | "remove">("save"),
    [message, note] = useState(""),
    [error, fail] = useState("");
  async function update(op: string, data: Record<string, string> = {}) {
    if (busy) return;
    wait(true);
    fail("");
    note("");
    try {
      const result = await request(op, data);
      setState(result);
      select("save");
      if (op === "recoverySave")
        note(
          "Đã xác minh và lưu bản khóa mã hóa. Trên laptop, chọn Trực tiếp với VPS → Kiểm tra VPS → Khôi phục kho chính.",
        );
      if (op === "recoveryRemove")
        note(
          "Đã xóa bản khóa khôi phục trên VPS. Các máy đã ghép vẫn đồng bộ.",
        );
    } catch (e) {
      fail((e as Error).message);
      setState(undefined);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="vaultRecovery">
      <button
        className="btn"
        aria-expanded={expanded}
        disabled={busy}
        onClick={() => {
          expand(!expanded);
          setState(undefined);
          fail("");
          note("");
          if (!expanded) void update("recoveryStatus");
        }}
      >
        <KeyRound />
        Khôi phục kho chính
      </button>
      {expanded && (
        <>
          {busy && <p role="status">Đang kiểm tra với VPS…</p>}
          {error && (
            <>
              <p role="alert">{error}</p>
              <button
                className="btn"
                onClick={() => void update("recoveryStatus")}
              >
                Kiểm tra lại
              </button>
            </>
          )}
          {message && (
            <p className="accountOK" role="status">
              {message}
            </p>
          )}
          {state && (
            <>
              <h3>
                {state.enabled
                  ? "Đã bật khôi phục qua VPS"
                  : "Chưa bật khôi phục qua VPS"}
              </h3>
              <p>
                Máy mới cần khóa SSH quản trị và mật khẩu khôi phục để dùng
                chung kho. Hub mã hóa khóa ngay trên PC. Hãy giữ mật khẩu riêng
                trong trình quản lý mật khẩu. Dùng mật khẩu ngẫu nhiên từ 10 ký
                tự, tránh khoảng trắng ở đầu và cuối.
              </p>
              {state.enabled && (
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() => {
                    select(mode === "remove" ? "save" : "remove");
                    note("");
                  }}
                >
                  {mode === "remove" ? "Quay lại" : "Tắt khôi phục"}
                </button>
              )}
              <form
                className="accountForm"
                key={mode + state.revision}
                autoComplete="off"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (busy) return;
                  const form = e.currentTarget,
                    values = new FormData(form);
                  const value = (name: string) =>
                    String(values.get(name) || "");
                  const adminPassword = value("adminPassword"),
                    password = value("password"),
                    repeat = value("repeat");
                  if (
                    mode === "save" &&
                    (password !== repeat ||
                      password === adminPassword ||
                      password.trim().length < 10)
                  ) {
                    fail(
                      "Mật khẩu khôi phục cần từ 10 ký tự, khác mật khẩu quản trị và khớp cả hai lần nhập.",
                    );
                    return;
                  }
                  form.reset();
                  void update(
                    mode === "save" ? "recoverySave" : "recoveryRemove",
                    {
                      revision: state.revision,
                      adminPassword,
                      ...(mode === "save"
                        ? { password, repeat }
                        : { confirm: "remove" }),
                    },
                  );
                }}
              >
                {mode === "remove" ? (
                  <p>
                    Thao tác này xóa bản khóa khôi phục trên VPS. Để ngừng đồng
                    bộ một máy đã ghép, hãy khóa mã máy trong danh sách thành
                    viên.
                  </p>
                ) : (
                  state.enabled && (
                    <p>
                      Đổi mật khẩu chỉ thay bản khôi phục trên VPS. Các bản đã
                      sao chép trước đó vẫn dùng mật khẩu cũ.
                    </p>
                  )
                )}
                <label>
                  Mật khẩu quản trị hiện tại
                  <input
                    type="password"
                    autoComplete="current-password"
                    required
                    minLength={10}
                    maxLength={256}
                    name="adminPassword"
                  />
                </label>
                {mode === "save" && (
                  <>
                    <label>
                      Mật khẩu khôi phục mới · từ 10 ký tự
                      <input
                        type="password"
                        autoComplete="new-password"
                        required
                        minLength={10}
                        maxLength={256}
                        name="password"
                      />
                    </label>
                    <label>
                      Nhập lại mật khẩu khôi phục
                      <input
                        type="password"
                        autoComplete="new-password"
                        required
                        minLength={10}
                        maxLength={256}
                        name="repeat"
                      />
                    </label>
                  </>
                )}
                <button className="btn primary" disabled={busy}>
                  {mode === "remove"
                    ? "Xác nhận tắt khôi phục"
                    : state.enabled
                      ? "Đổi mật khẩu khôi phục"
                      : "Bật khôi phục"}
                </button>
              </form>
            </>
          )}
        </>
      )}
    </section>
  );
}
type MergeResult = {
  attention?: boolean;
  token?: string;
  events: number;
  threads: number;
  notes: number;
  attachments: number;
  bytes: number;
  duplicates: number;
  deleted: number;
  skipped: number;
  conflicts: number;
  projects: string[];
  warnings: { project: string; title: string }[];
  pending?: boolean;
  batch?: string;
};
function MergeLaptop({
  pending,
  attention,
}: {
  pending: boolean;
  attention: boolean;
}) {
  const [expanded, expand] = useState(pending),
    [preview, show] = useState<MergeResult>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [complete, done] = useState(false),
    [awaiting, setAwaiting] = useState(pending);
  const live = useRef("");
  useEffect(
    () => () => {
      if (live.current)
        void request("mergeCancel", { token: live.current }).catch(() => {});
    },
    [],
  );
  useEffect(() => {
    if (pending) setAwaiting(true);
  }, [pending]);
  async function action(op: string, fields: Record<string, string> = {}) {
    if (busy) return;
    wait(true);
    fail("");
    done(false);
    try {
      const value: MergeResult = await request(op, fields);
      if (value.attention && !value.pending) {
        show(undefined);
        setAwaiting(false);
        fail(
          "Một số mục đã bị xóa hoặc thay đổi trên VPS. Kho laptop vẫn còn nguyên. Hãy xem trước lại.",
        );
        return;
      }
      live.current = value.token || "";
      if (op !== "mergeRetry") show(value);
      setAwaiting(!!value.pending);
      done(op !== "mergePreview" && !value.pending);
    } catch (e) {
      fail((e as Error).message);
      if (op !== "mergeRetry") show(undefined);
    } finally {
      wait(false);
    }
  }
  function cancel() {
    if (live.current)
      void request("mergeCancel", { token: live.current }).catch(() => {});
    live.current = "";
    show(undefined);
    fail("");
    done(false);
    expand(false);
  }
  return (
    <section className="vaultRecovery mergeLaptop">
      <button
        className="btn"
        disabled={busy}
        aria-expanded={expanded}
        onClick={() => (expanded ? cancel() : expand(true))}
      >
        Hợp nhất kho laptop
      </button>
      {attention && !expanded && (
        <p role="alert">
          Một số mục đã thay đổi trên VPS. Xem trước lại để đối chiếu.
        </p>
      )}
      {expanded && (
        <>
          <h3>Kho riêng laptop → Kho chính</h3>
          {busy && <p role="status">Đang kiểm tra dữ liệu và kết nối VPS…</p>}
          {error && <p role="alert">{error}</p>}
          {awaiting ? (
            <>
              <p role="status">
                Đã lưu trên máy. Hub tự gửi lại khi có mạng. Chưa xác nhận đủ dữ
                liệu trên VPS.
              </p>
              <button
                className="btn"
                disabled={busy}
                onClick={() => action("mergeRetry")}
              >
                Kiểm tra đồng bộ
              </button>
            </>
          ) : complete ? (
            <p className="accountOK" role="status">
              Đã hợp nhất và xác nhận trên VPS. Kho chính sẽ tự đồng bộ hai
              chiều với PC khi hai máy có mạng. Kho laptop gốc vẫn còn.
            </p>
          ) : !preview ? (
            <form
              className="accountForm"
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault();
                if (busy) return;
                const data = new FormData(e.currentTarget);
                e.currentTarget.reset();
                void action("mergePreview", {
                  laptopPassword: String(data.get("laptopPassword")),
                  primaryPassword: String(data.get("primaryPassword")),
                });
              }}
            >
              <p>
                Nhập hai mật khẩu máy để xem trước. Hub giữ nguyên kho laptop và
                sao lưu cả hai kho trước khi ghi.
              </p>
              <label>
                Mật khẩu kho riêng laptop
                <input
                  name="laptopPassword"
                  type="password"
                  autoComplete="off"
                  required
                  minLength={10}
                  maxLength={256}
                />
              </label>
              <label>
                Mật khẩu máy khi ghép kho chính
                <input
                  name="primaryPassword"
                  type="password"
                  autoComplete="off"
                  required
                  minLength={10}
                  maxLength={256}
                />
              </label>
              <button className="btn primary" disabled={busy}>
                Xem trước hợp nhất
              </button>
            </form>
          ) : (
            <>
              <p role="status">
                {preview.events
                  ? "Sẽ thêm " + preview.events + " mục vào kho chính."
                  : "Không có dữ liệu mới cần thêm."}
              </p>
              <dl>
                {[
                  ["Hội thoại có mục mới", preview.threads],
                  ["Ghi chú", preview.notes],
                  [
                    "Tệp đính kèm",
                    preview.attachments +
                      " · " +
                      (preview.bytes / 1024).toFixed(1) +
                      " KB",
                  ],
                  ["Mục trùng đã bỏ qua", preview.duplicates],
                  ["Hội thoại đã xóa ở kho chính", preview.deleted],
                  ["Bản xung đột giữ riêng", preview.conflicts],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              {!!preview.projects.length && (
                <p>Dự án nhận dữ liệu · {preview.projects.join(", ")}</p>
              )}
              {!!preview.warnings.length && (
                <details>
                  <summary>Xem bản xung đột</summary>
                  {preview.warnings.map((w, i) => (
                    <p key={i}>
                      {w.project} · {w.title}
                    </p>
                  ))}
                </details>
              )}
              <p>
                Giữ dữ liệu đã có và trạng thái duyệt ghi chú. Không chuyển mật
                khẩu, cấu hình AI, quyền chia sẻ hoặc quyền chạy việc. Không
                khôi phục hội thoại đã xóa.
              </p>
              {preview.token && (
                <>
                  <p>
                    Xác nhận trong 5 phút. Sau khi hợp nhất, Hub mặc định mở kho
                    chính. Thay đổi sau này trong kho riêng sẽ không tự nhập
                    lại.
                  </p>
                  <button
                    className="btn primary"
                    disabled={busy}
                    onClick={() =>
                      action("mergeCommit", { token: preview.token! })
                    }
                  >
                    Sao lưu và hợp nhất
                  </button>
                </>
              )}
            </>
          )}
          {preview?.batch && <p>Mã bản sao · {preview.batch}</p>}
          <button className="btn" disabled={busy} onClick={cancel}>
            {preview?.token ? "Hủy hợp nhất" : "Đóng"}
          </button>
        </>
      )}
    </section>
  );
}
function AccountPanel({
  state,
  close,
  change,
  switched,
}: {
  state: State;
  close: () => void;
  switched: () => void;
  change: (s: State) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pairUrl, setPairUrl] = useState("");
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
    const tab =
      op === "pairPrimary" ? window.open("about:blank", "_blank") : null;
    if (tab) tab.opener = null;
    try {
      const r = await request(op, { email, id });
      if (op === "pairPrimary") {
        if (!/^http:\/\/127\.0\.0\.1:\d+\/#\w{64}$/.test(r.url))
          throw Error("Không mở được cửa sổ ghép máy.");
        setPairUrl(r.url);
        tab?.location.replace(r.url);
        return;
      }
      if (op === "switchVault") {
        switched();
        return;
      }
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
      tab?.close();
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
            {state.merge && (
              <MergeLaptop
                pending={state.merge === "pending"}
                attention={state.merge === "attention"}
              />
            )}
            {state.vaultState === "unpaired" ? (
              <div className="vaultRecovery">
                <h3>Kho chính chưa được ghép</h3>
                <p>
                  Bạn đang dùng kho riêng laptop. Khi PC đã bật khôi phục hoặc
                  cấp quyền ghép, hãy mở trang ghép ở cửa sổ khác. Kho laptop
                  vẫn hoạt động.
                </p>
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() => action("pairPrimary")}
                >
                  Ghép kho chính
                </button>
                {pairUrl && (
                  <p>
                    <a href={pairUrl} target="_blank" rel="noopener noreferrer">
                      Mở lại trang ghép
                    </a>{" "}
                    · Nếu chưa có quyền, đóng trang đó để tiếp tục dùng kho
                    laptop.
                  </p>
                )}
              </div>
            ) : state.vaultState === "incomplete" ? (
              <p role="alert">
                Hồ sơ kho đích chưa đủ thông tin. Bạn có thể tiếp tục dùng kho
                hiện tại.
              </p>
            ) : (
              state.switchTo && (
                <div>
                  <p>
                    Đổi kho sẽ đóng phiên này và mở cửa sổ khác. Dữ liệu hai kho
                    được lưu riêng. Hãy lưu nội dung đang soạn trước khi đổi.
                  </p>
                  {confirm === "switch" ? (
                    <>
                      <button className="btn" onClick={() => setConfirm("")}>
                        Quay lại
                      </button>
                      <button
                        className="btn primary"
                        disabled={busy}
                        onClick={() => action("switchVault")}
                      >
                        Xác nhận đổi kho
                      </button>
                    </>
                  ) : (
                    <button
                      className="btn"
                      onClick={() => setConfirm("switch")}
                    >
                      Mở {state.switchTo}
                    </button>
                  )}
                </div>
              )
            )}
            {state.member ? (
              <p>
                {state.merge
                  ? "Bạn đang ở kho chính dùng chung với PC."
                  : state.vaultState === "unpaired"
                    ? "Bạn có thể tiếp tục làm việc và đồng bộ trong kho riêng."
                    : state.switchTo
                      ? "Để hợp nhất, mở kho chính rồi vào Tài khoản và thành viên → Hợp nhất kho laptop."
                      : "Hội thoại, bộ nhớ và cây kiến thức thuộc kho riêng của bạn."}{" "}
                Đăng xuất sẽ dừng đồng bộ trên máy này.
              </p>
            ) : (
              <>
                <VaultRecovery />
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
  const [switched, setSwitched] = useState(false);
  const [state, change] = useState<State>(),
    [open, setOpen] = useState(false),
    [error, fail] = useState("");
  useEffect(() => {
    if (!token || switched) return;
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
        if (active) {
          fail((e as Error).message);
          change(prev => prev?.companion ? {...prev,locked:true} : prev);
        }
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
  }, [switched]);
  if (switched)
    return (
      <main className="signPage">
        <div>
          <h2>Đã đóng phiên cũ</h2>
          <p role="status">
            Hub đang mở kho đã chọn trong cửa sổ mới. Nếu chưa thấy, mở lại
            Open-Hub.vbs.
          </p>
        </div>
      </main>
    );
  if (!token) return children;
  if (!state || state.locked)
    return (
      <main className="signPage">
        <div>
          <div className="signBrand">
            <img src="/hub.svg" alt="" />
            Memory Hub
          </div>
          {state?.companion ? (
            <p>Phiên Windows đã đóng hoặc mất kết nối. Mở lại Finora-Windows.cmd để tiếp tục. Hub chỉ yêu cầu ghép lại khi phiên đã bị thu hồi hoặc máy chưa được giữ kết nối.</p>
          ) : state ? (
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
          switched={() => setSwitched(true)}
          state={state}
          change={change}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}
