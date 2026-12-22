import React, {
  useState as state,
  useEffect as effect,
  useRef as ref,
} from "react";
import { createRoot } from "react-dom/client";
import { ArrowRight, Eye, EyeOff, ArrowLeft, LogOut } from "lucide-react";
import { AgentNetwork } from "../src/work";
import QRCode from "qrcode";
import {
  derive,
  createVault,
  unlock,
  seal,
  read,
  changePassword,
  keepOnDevice,
  openOnDevice,
} from "./crypto.mjs";
import { App } from "../src/main";
import { connectRoom } from "../src/transport";
import "./app.css";
let invitation = new URLSearchParams(location.hash.slice(1)).get("invite");
// The Hub on this PC asks to be connected. The answer only goes back to this PC.
let machine = location.hash.match(
  /^#connect=(\d{4,5})\.([a-f0-9]{64})\.([a-f0-9]{64})\.(.{0,160})$/,
);
if (machine && !(machine[1] >= 1024 && machine[1] <= 65535)) machine = null;
if (
  !/^#(work|tree|sources|hybrid|overview|simulate|server)(\/|$)/.test(
    location.hash,
  )
)
  history.replaceState(null, "", "/");
const date = (n) =>
  new Date(n).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
const id = () => crypto.randomUUID();
let session = null,
  dirty = false;
// Only a sealed copy lives here. The server holds the key that opens it.
const slot = "finora-device";
function remembered() {
  try {
    const v = JSON.parse(localStorage.getItem(slot));
    return v?.sid && v.email && v.body ? v : null;
  } catch {
    return null;
  }
}
function forget(sid) {
  // Another tab may have signed in again. Leave its newer copy alone.
  try {
    if (remembered()?.sid === sid) localStorage.removeItem(slot);
  } catch {}
}
function enter(me) {
  session = me;
  connectRoom(
    (op, args) =>
      ["windowsPackage", "codexInstaller"].includes(op)
        ? api(op, {}, me.sid)
        : api("hub", { data: { ...args, op } }, me.sid),
    me.remember,
  );
  invitation = null;
  root.render(machine ? <Connect me={me} /> : <Workspace me={me} />);
}
const offline = "Chưa kết nối được máy chủ. Hãy kiểm tra mạng và thử lại.";
async function api(op, args = {}, sid = session?.sid) {
  const r = await fetch("/v1", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Finora": "1",
      ...(sid ? { "X-Tab": sid } : {}),
    },
    body: JSON.stringify({ op, ...args }),
    signal: AbortSignal.timeout(op === "hub" ? 50000 : 25000),
  }).catch(() => {
    throw Error(offline);
  });
  if (r.status === 401 && sid && sid === session?.sid)
    exit("Phiên đã kết thúc. Hãy đăng nhập lại.");
  if (r.ok && ["windowsPackage","codexInstaller"].includes(op)) return r.blob();
  const v = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Object.assign(Error(v.error || offline), { status: r.status });
  return v;
}
function exit(text = "") {
  if (session) forget(session.sid);
  connectRoom();
  history.replaceState(null, "", "/");
  session = null;
  dirty = false;
  invitation = null;
  root.render(<Login key={id()} initial={text} />);
}
window.addEventListener("beforeunload", (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = true;
  }
});
window.addEventListener("pagehide", () => {
  if (session && !session.remember) exit();
});
function Brand() {
  return (
    <div className="finoraBrand">
      <img alt="" src="/hub.svg" />
      Memory Hub
    </div>
  );
}
function Connect({ me }) {
  const [error, fail] = state(""),
    [busy, wait] = state(false),
    [need, ask] = state(null);
  const [, port, back, challenge, label] = machine;
  let name = "Máy này";
  try {
    name = decodeURIComponent(label).replace(/[^\p{L}\p{N} _-]/gu, "").slice(0, 48) || name;
  } catch {}
  const leave = () => {
    machine = null;
    root.render(<Workspace me={me} />);
  };
  async function allow(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    wait(true);
    fail("");
    try {
      const { proof } = need
        ? await derive(form.get("password"), me.salt, me.email)
        : {};
      const v = await api(
        "hub",
        {
          data: {
            op: "pairWindows",
            challenge,
            proof,
            code: form.get("code")?.trim(),
          },
        },
        me.sid,
      );
      if (v.needPassword) return ask(v);
      location.replace("http://127.0.0.1:" + port + "/#connected=" + v.code + "." + back);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="finora authPage">
      <main className="authResume authConnect">
        <Brand />
        <h1>Cho phép máy {name} đồng bộ?</h1>
        <p>
          Máy này sẽ nhận và gửi tệp, hội thoại của tài khoản {me.email}. Chỉ
          cho phép nếu bạn vừa bấm Đồng bộ trong Hub Windows trên máy này.
        </p>
        <form onSubmit={allow}>
          {need && (
            <label>
              Nhập mật khẩu để xác nhận
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                autoFocus
                required
              />
            </label>
          )}
          {need?.needCode && (
            <label>
              Mã từ ứng dụng xác thực
              <input
                name="code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                autoComplete="one-time-code"
                required
              />
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="primary wide" disabled={busy}>
            {busy ? "Đang kết nối…" : "Cho phép"}
          </button>
          <button type="button" className="wide" disabled={busy} onClick={leave}>
            Không cho phép
          </button>
        </form>
      </main>
    </div>
  );
}
// Reopen a remembered device. Keep trying while the server restarts.
function Resume({ saved }) {
  const [text, say] = state("");
  effect(() => {
    let timer,
      ended = false;
    const attempt = async () => {
      let v;
      try {
        v = await api("resume", {}, saved.sid);
      } catch (e) {
        if (ended) return;
        if (e.status === 401 || e.status === 403) {
          forget(saved.sid);
          return root.render(<Login key={id()} initial={e.message} />);
        }
        say(offline.split(".")[0] + ". Đang thử lại…");
        timer = setTimeout(attempt, 3000);
        return;
      }
      if (ended) return;
      try {
        const keys = await openOnDevice(saved.body, v);
        if (!ended) enter({ ...v, ...keys, remember: true });
      } catch {
        forget(saved.sid);
        if (!ended)
          root.render(
            <Login key={id()} initial="Không mở được kho đã ghi nhớ. Hãy đăng nhập lại." />,
          );
      }
    };
    void attempt();
    return () => {
      ended = true;
      clearTimeout(timer);
    };
  }, []);
  return (
    <div className="finora authPage">
      <main className="authResume">
        <Brand />
        <p role="status">{text || "Đang mở kho…"}</p>
        {text && (
          <button
            type="button"
            className="link"
            onClick={() => root.render(<Login key={id()} />)}
          >
            Đăng nhập bằng mật khẩu
          </button>
        )}
      </main>
    </div>
  );
}
function Login({ initial }) {
  const [email, setEmail] = state(""),
    [error, fail] = state(initial),
    [busy, wait] = state(false),
    [info, set] = state(),
    [otp, second] = state(false),
    [remember, keep] = state(false),
    [visible, show] = state(false);
  const activate = !!invitation;
  effect(() => {
    if (activate)
      api("invitation", { ticket: invitation })
        .then((v) => {
          set(v);
          setEmail(v.email);
        })
        .catch((e) => fail(e.message));
  }, []);
  async function submit(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget),
      password = data.get("password"),
      name = email.trim().toLowerCase();
    if (activate && password !== data.get("confirm"))
      return fail("Hai mật khẩu chưa khớp.");
    wait(true);
    fail("");
    try {
      const { salt } = info || (await api("salt", { email: name }));
      const { proof, wrap } = await derive(password, salt, name);
      const result = await api(activate ? "activate" : "login", {
        email: name,
        proof,
        code: data.get("code")?.trim(),
        remember,
        ...(activate
          ? { ticket: invitation, ...(await createVault(wrap, name)) }
          : {}),
      });
      if (result.needCode) {
        second(true);
        return;
      }
      const keys = await unlock(wrap, result).catch(async () => {
        await api("logout", {}, result.sid);
        throw Error("Không mở được khóa kho. Hãy liên hệ quản trị viên.");
      });
      const { device, ...user } = result;
      let kept = false;
      try {
        localStorage.removeItem(slot);
        if (device) {
          const body = await keepOnDevice(wrap, result);
          localStorage.setItem(
            slot,
            JSON.stringify({ sid: user.sid, email: user.email, body }),
          );
          kept = true;
        }
      } catch {} // Storage may be blocked. The session still works until reload.
      enter({ ...user, ...keys, salt, remember: kept });
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="finora authPage">
      <main className="authCard">
        <aside>
          <Brand />
          <div className="authIntro">
            <AgentNetwork />
            <h1>
              Một phòng làm việc.
              <br />
              <strong>Nhiều trợ lý AI.</strong>
            </h1>
            <p>
              Giao việc cho Codex, Antigravity, Claude Code và Gemini. Tiếp tục
              dự án trên mọi thiết bị.
            </p>
          </div>
        </aside>
        <section>
          <form onSubmit={submit}>
            <small>FINORA</small>
            <h2>
              {activate
                ? "Kích hoạt tài khoản"
                : otp
                  ? "Xác minh hai bước"
                  : "Đăng nhập"}
            </h2>
            <p>
              {activate
                ? "Đặt mật khẩu từ 10 ký tự và lưu ở nơi an toàn. Bạn cần mật khẩu này để mở ghi chú riêng."
                : otp
                  ? "Nhập mã trên ứng dụng xác thực hoặc mã khôi phục một lần."
                  : "Nhập email và mật khẩu của tài khoản Finora."}
            </p>
            <label>
              Email
              <input
                type="email"
                name="email"
                placeholder="ten@congty.vn"
                autoComplete="username"
                maxLength={160}
                value={email}
                readOnly={activate}
                onChange={(e) => {
                  setEmail(e.target.value);
                  second(false);
                }}
                required
              />
            </label>
            <label htmlFor="finoraPassword">Mật khẩu</label>
            <div className="authSecret">
              <input
                id="finoraPassword"
                type={visible ? "text" : "password"}
                name="password"
                autoComplete={activate ? "new-password" : "current-password"}
                minLength={10}
                maxLength={256}
                placeholder={activate ? "Từ 10 ký tự" : ""}
                required
              />
              <button
                type="button"
                aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                title={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                onClick={() => show((v) => !v)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </button>
            </div>
            {activate && (
              <label>
                Nhập lại mật khẩu
                <input
                  type={visible ? "text" : "password"}
                  name="confirm"
                  autoComplete="new-password"
                  required
                />
              </label>
            )}
            {otp && (
              <label>
                Mã xác minh
                <input
                  autoFocus
                  name="code"
                  autoComplete="one-time-code"
                  maxLength={32}
                  required
                />
              </label>
            )}
            <label className="authRemember">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => keep(e.target.checked)}
              />
              <span>
                Ghi nhớ đăng nhập trên máy này
                <small>30 ngày. Không chọn trên máy dùng chung.</small>
              </span>
            </label>
            {error && <p role="alert">{error}</p>}
            <button
              className="primary wide"
              disabled={busy || (activate && !info)}
            >
              {busy
                ? "Đang mở kho…"
                : activate
                  ? "Kích hoạt và mở kho"
                  : "Đăng nhập"}
              <ArrowRight aria-hidden="true" />
            </button>
            {activate ? (
              <button type="button" className="link" onClick={() => exit()}>
                Về trang đăng nhập
              </button>
            ) : (
              <details>
                <summary>Lần đầu sử dụng?</summary>
                <p>
                  Mở liên kết riêng do quản trị viên gửi trong vòng 24 giờ. Sau
                  khi kích hoạt, dùng email và mật khẩu trên mọi máy.
                </p>
              </details>
            )}
          </form>
        </section>
      </main>
    </div>
  );
}
function Workspace({ me }) {
  const dialog = ref(null);
  const [page, go] = state("Kho cá nhân"),
    [records, setRows] = state([]),
    [status, setStatus] = state("Đang mở kho…"),
    [mfa, enabled] = state(me.mfa),
    [draft, edit] = state(null),
    [error, fail] = state(""),
    [busy, wait] = state(false),
    [conflict, copy] = state(false),
    [query, search] = state(""),
    [recipient, choose] = state(""),
    [people, peers] = state([]),
    [team, inbox] = state([]);
  const cursor = ref(0),
    data = ref(new Map()),
    loading = ref(false),
    tab = ref(page),
    last = ref(Date.now()),
    lastTeam = ref(0);
  tab.current = page;
  async function sync() {
    if (loading.current || session !== me) return;
    loading.current = true;
    try {
      for (;;) {
        const { items } = await api("sync", { after: cursor.current }, me.sid);
        if (session !== me) return;
        for (const x of items) {
          const body = await read(
            me.vault,
            ["record", me.email, x.id, x.rev],
            x.body,
          );
          data.current.set(x.id, { ...body, id: x.id, rev: x.rev, at: x.at });
          cursor.current = x.seq;
        }
        if (items.length) {
          setRows([...data.current.values()].sort((a, b) => b.at - a.at));
          edit((current) =>
            !dirty && current && data.current.get(current.id)?.rev > current.rev
              ? data.current.get(current.id)
              : current,
          );
        }
        if (items.length < 32) break;
      }
      if (Date.now() - lastTeam.current > 60000 || tab.current === "Nhóm") {
        const v = await api("team", {}, me.sid);
        peers(v.people);
        inbox(
          await Promise.all(
            v.items.map(async (x) => {
              try {
                const note = await read(
                  await me.peer(x.pub),
                  ["share", x.id, x.sender, me.email, me.team],
                  x.body,
                );
                if (
                  !["title", "text", "project"].every(
                    (k) => typeof note?.[k] === "string",
                  ) ||
                  note.title.length > 180 ||
                  note.text.length > 15000 ||
                  note.project.length > 80
                )
                  throw Error();
                return {
                  ...x,
                  note: {
                    title: note.title,
                    text: note.text,
                    project: note.project,
                  },
                };
              } catch {
                return {
                  ...x,
                  note: { title: "Không thể xác minh bản chia sẻ", text: "" },
                };
              }
            }),
          ),
        );
        lastTeam.current = Date.now();
      }
      setStatus("Đã đồng bộ");
      fail((lastError) => lastError === offline
        ? dirty ? "Đã kết nối lại. Hãy lưu các thay đổi của bạn." : ""
        : lastError);
    } catch (e) {
      setStatus(
        e.name === "OperationError"
          ? "Không xác minh được dữ liệu"
          : "Mất kết nối · Đang thử lại",
      );
    } finally {
      loading.current = false;
    }
  }
  effect(() => {
    const check = () =>
      dialog.current?.open
        ? sync()
        : api("sessions", {}, me.sid).catch(() => {});
    check();
    const touch = () => (last.current = Date.now());
    const disconnected = () => setStatus("Mất kết nối · Đang thử lại");
    const timer = setInterval(() => {
      if (!me.remember && Date.now() - last.current >= 1800000) {
        api("logout").catch(() => {});
        exit("Đã tự khóa sau 30 phút không hoạt động.");
      } else if (!document.hidden) check();
    }, 6000);
    const events = ["pointerdown", "keydown", "input", "scroll"];
    events.forEach((e) => window.addEventListener(e, touch));
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    window.addEventListener("offline", disconnected);
    return () => {
      clearInterval(timer);
      events.forEach((e) => window.removeEventListener(e, touch));
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
      window.removeEventListener("offline", disconnected);
    };
  }, []);
  const nav = [
    "Kho cá nhân",
    "Nhóm",
    "Bảo mật",
    ...(me.role === "admin" ? ["Thành viên"] : []),
  ];
  function open(item) {
    if (busy || (dirty && !confirm("Bỏ các thay đổi chưa lưu?"))) return false;
    dirty = false;
    edit(item);
    copy(false);
    fail("");
    choose("");
    return true;
  }
  function move(p, note = null) {
    if (!open(note)) return;
    go(p);
    tab.current = p;
    sync();
  }
  async function action(fn) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(e.message);
      if (e.status === 409) copy(true);
    } finally {
      wait(false);
    }
  }
  const change = (field) => (e) => {
    dirty = true;
    edit({ ...draft, [field]: e.target.value });
  };
  const note = () => ({
    title: draft.title.trim(),
    text: draft.text,
    project: draft.project.trim() || "Cá nhân",
  });
  async function save(asCopy = false) {
    const key = asCopy ? id() : draft.id,
      rev = asCopy ? 1 : draft.rev + 1;
    const body = note();
    if (!body.title || !body.text.trim())
      throw Error("Nhập tiêu đề và nội dung trước khi lưu.");
    if (asCopy) body.title = ("Bản sao · " + body.title).slice(0, 160);
    const encoded = await seal(me.vault, ["record", me.email, key, rev], body);
    await api("write", { id: key, rev, body: encoded }, me.sid);
    if (session !== me) return;
    dirty = false;
    copy(false);
    edit({ ...body, id: key, rev });
    search("");
    setStatus("Đã lưu");
    await sync();
  }
  const list = records.filter((n) =>
    [n.title, n.project, n.text]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  function blank(n = {}) {
    return { title: "", text: "", project: "Cá nhân", ...n, id: id(), rev: 0 };
  }
  const back = () => {
    if (open(null)) {
      dialog.current.close();
      go("Kho cá nhân");
    }
  };
  return (
    <>
      <App />
      <button
        className="profileButton"
        aria-label="Tài khoản và thành viên"
        title="Tài khoản và thành viên"
        onClick={() => {
          dialog.current.showModal();
          sync();
        }}
      >
        {me.email.charAt(0).toUpperCase()}
      </button>
      <dialog
        className="finora accountDesk"
        ref={dialog}
        aria-label="Tài khoản và thành viên"
        onCancel={(e) => {
          e.preventDefault();
          back();
        }}
      >
        <div className="shell">
          <aside>
            <Brand />
            <button className="backToWork" onClick={back}>
              <ArrowLeft /> Phòng làm việc
            </button>
            <nav>
              {nav.map((p) => (
                <button
                  key={p}
                  aria-current={page === p ? "page" : undefined}
                  onClick={() => move(p)}
                >
                  {p}
                </button>
              ))}
            </nav>
            <footer>
              <strong>{me.team}</strong>
              <div>{me.email}</div>
              <button
                onClick={() => {
                  if (open(null)) {
                    api("logout", {}, me.sid).catch(() => {});
                    exit();
                  }
                }}
              >
                <LogOut /> Đăng xuất
              </button>
            </footer>
          </aside>
          <main className="workspace">
            <header>
              <h1>{page}</h1>
              <span role="status">
                {dirty && ["Đã đồng bộ", "Đã lưu", "Đã gửi bản sao"].includes(status)
                  ? "Có thay đổi chưa lưu" : status}
              </span>
            </header>
            {error && <p role="alert">{error}</p>}
            {page === "Kho cá nhân" && (
              <div className={records.length ? "library" : "newLibrary"}>
                {records.length > 0 && (
                  <section className="listing">
                    <button
                      className="primary wide"
                      onClick={() => open(blank())}
                    >
                      ＋ Ghi chú mới
                    </button>
                    <input
                      type="search"
                      value={query}
                      placeholder="Tìm trong kho"
                      aria-label="Tìm trong kho"
                      onChange={(e) => search(e.target.value)}
                    />
                    {list.map((n) => (
                      <button
                        key={n.id}
                        className="item"
                        aria-current={draft?.id === n.id ? "true" : undefined}
                        onClick={() => open(n)}
                      >
                        <b>{n.title}</b>
                        <span>
                          {n.project} · {date(n.at)}
                        </span>
                      </button>
                    ))}
                    {!list.length && (
                      <p>
                        {query
                          ? "Không có kết quả."
                          : "Ghi chú của bạn sẽ hiện ở đây."}
                      </p>
                    )}
                  </section>
                )}
                <section className="panel">
                  {draft ? (
                    <>
                      <label>
                        Dự án
                        <input
                          disabled={busy}
                          value={draft.project}
                          maxLength={80}
                          onChange={change("project")}
                        />
                      </label>
                      <label>
                        Tiêu đề
                        <input
                          disabled={busy}
                          value={draft.title}
                          maxLength={160}
                          onChange={change("title")}
                        />
                      </label>
                      <label>
                        Nội dung
                        <textarea
                          disabled={busy}
                          aria-label="Nội dung"
                          value={draft.text}
                          maxLength={15000}
                          rows={12}
                          onChange={change("text")}
                        />
                      </label>
                      {draft.rev > 0 &&
                        data.current.get(draft.id)?.rev > draft.rev && (
                          <p role="alert">
                            Bản trên máy khác đã thay đổi. Bạn có thể lưu bản
                            sao.
                          </p>
                        )}
                      <div className="accountActions">
                        <button
                          className="primary"
                          disabled={busy}
                          onClick={() => action(() => save())}
                        >
                          Lưu ghi chú
                        </button>
                        {(conflict || draft.rev > 0) && (
                          <button
                            disabled={busy}
                            onClick={() => action(() => save(true))}
                          >
                            Lưu bản sao
                          </button>
                        )}
                        <span>
                          {dirty ? "Chưa lưu" : "Mã hóa trên trình duyệt"}
                        </span>
                      </div>
                      {!!people.length && draft.rev > 0 && !dirty && (
                        <div className="accountActions">
                          <select
                            aria-label="Chọn người nhận"
                            value={recipient}
                            onChange={(e) => choose(e.target.value)}
                          >
                            <option value="">Chọn người nhận</option>
                            {people.map((x) => (
                              <option key={x.email}>{x.email}</option>
                            ))}
                          </select>
                          <button
                            disabled={busy || !recipient}
                            onClick={() =>
                              action(async () => {
                                const pub = people.find(
                                    (x) => x.email === recipient,
                                  )?.pub,
                                  key = id();
                                if (
                                  !pub ||
                                  !confirm(
                                    "Gửi bản sao ghi chú cho " +
                                      recipient +
                                      "? Người nhận có thể giữ bản sao này.",
                                  )
                                )
                                  return;
                                await api(
                                  "share",
                                  {
                                    id: key,
                                    email: recipient,
                                    pub,
                                    body: await seal(
                                      await me.peer(pub),
                                      [
                                        "share",
                                        key,
                                        me.email,
                                        recipient,
                                        me.team,
                                      ],
                                      note(),
                                    ),
                                  },
                                  me.sid,
                                );
                                choose("");
                                setStatus("Đã gửi bản sao");
                              })
                            }
                          >
                            Gửi bản sao
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="noteEmpty">
                      <small>KHO RIÊNG · {records.length} GHI CHÚ</small>
                      <h2>
                        {records.length
                          ? "Chọn một ghi chú"
                          : "Bạn muốn ghi nhớ điều gì?"}
                      </h2>
                      <p>
                        Ghi chú được mã hóa tại đây và đồng bộ sau khi lưu. Bạn
                        có thể gửi riêng một bản sao cho đồng nghiệp cùng nhóm.
                      </p>
                      <button className="primary" onClick={() => open(blank())}>
                        Tạo ghi chú
                      </button>
                    </div>
                  )}
                </section>
              </div>
            )}
            {page === "Nhóm" && (
              <section>
                <h2>{me.team}</h2>
                <p>
                  {people.length} đồng nghiệp có thể nhận ghi chú. Chọn người
                  nhận trong ghi chú đã lưu để chia sẻ.
                </p>
                {!team.length && (
                  <div className="panel">
                    Chưa có ghi chú nào được gửi cho bạn.
                  </div>
                )}
                {team.map((x) => (
                  <article className="panel" key={x.id}>
                    <small>
                      {x.sender} · {date(x.at)}
                    </small>
                    <h3>{x.note.title}</h3>
                    <pre>{x.note.text}</pre>
                    <div className="accountActions">
                      <button
                        disabled={!x.note.text}
                        onClick={() => {
                          move("Kho cá nhân", blank(x.note));
                          dirty = true;
                        }}
                      >
                        Sao chép vào kho
                      </button>
                      <button
                        onClick={() =>
                          action(async () => {
                            if (confirm("Bỏ bản chia sẻ khỏi hộp thư?")) {
                              await api("dismiss", { id: x.id });
                              await sync();
                            }
                          })
                        }
                      >
                        Bỏ khỏi hộp thư
                      </button>
                    </div>
                  </article>
                ))}
              </section>
            )}
            {page === "Bảo mật" && (
              <Security {...{ me, mfa, enabled, action, busy }} />
            )}
            {page === "Thành viên" &&
              (mfa ? (
                <Admin {...{ me, action, busy, fail }} />
              ) : (
                <div className="panel">
                  <h2>Bảo vệ tài khoản quản trị</h2>
                  <p>Bật xác minh hai bước để mời và quản lý đồng nghiệp.</p>
                  <button className="primary" onClick={() => move("Bảo mật")}>
                    Đến Bảo mật
                  </button>
                </div>
              ))}
          </main>
        </div>
      </dialog>
    </>
  );
}

function sessionLabel(device = "") {
  if (device === "Finora Windows") return "Ứng dụng Finora Windows";
  const browser = /Edg/i.test(device)
    ? "Edge"
    : /Firefox|FxiOS/i.test(device)
      ? "Firefox"
      : /Chrome|CriOS/i.test(device)
        ? "Chrome"
        : /Safari/i.test(device)
          ? "Safari"
          : "Trình duyệt";
  const os = /Android/i.test(device)
    ? "Android"
    : /iPhone|iPad/i.test(device)
      ? "iOS"
      : /Windows/i.test(device)
        ? "Windows"
        : /Macintosh/i.test(device)
          ? "macOS"
          : /Linux/i.test(device)
            ? "Linux"
            : "";
  return [browser, os].filter(Boolean).join(" · ");
}
function Security({ me, mfa, enabled, action, busy }) {
  const [devices, list] = state([]),
    [setup, set] = state(),
    [rescue, save] = state("");
  const refresh = async () => list((await api("sessions")).items);
  effect(() => {
    action(refresh);
  }, []);
  return (
    <>
      <section className="panel">
        <h2>Xác minh hai bước</h2>
        {mfa ? (
          <p>Đã bật xác minh bằng ứng dụng.</p>
        ) : (
          <>
            <p>
              Quét mã QR bằng ứng dụng xác thực như Google Authenticator. Khi
              đăng nhập, bạn cần thêm mã 6 chữ số.
            </p>
            <button
              disabled={busy}
              onClick={() =>
                action(async () => {
                  const v = await api("setup");
                  set({
                    ...v,
                    img: await QRCode.toDataURL(v.uri, { width: 210 }),
                  });
                })
              }
            >
              {setup ? "Tạo lại mã QR" : "Bật xác minh hai bước"}
            </button>
          </>
        )}
        {setup && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const code = e.currentTarget.code.value;
              action(async () => {
                const v = await api("confirm", { code });
                save(v.rescue);
                set(null);
                enabled(true);
                await refresh();
              });
            }}
          >
            <img src={setup.img} alt="Mã QR xác thực" />
            <details>
              <summary>Nhập khóa thủ công</summary>
              <code>{setup.secret}</code>
            </details>
            <label>
              Mã xác minh
              <input
                name="code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                required
              />
            </label>
            <button disabled={busy} className="primary">
              Xác nhận mã
            </button>
          </form>
        )}
        {rescue && (
          <div className="notice">
            <b>Lưu mã khôi phục ngay</b>
            <p>
              Dùng một lần cùng mật khẩu nếu mất điện thoại. Mã này chỉ hiện lần
              này.
            </p>
            <code>{rescue}</code>
            <button onClick={() => save("")}>Đã lưu mã</button>
          </div>
        )}
      </section>
      <details className="panel">
        <summary>Đổi mật khẩu</summary>
        <p>
          Mật khẩu mới sẽ mở cùng kho trên mọi thiết bị. Bạn sẽ cần đăng nhập
          lại trên tất cả các máy.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            action(async () => {
              const old = fields.get("old"),
                next = fields.get("next");
              if (next === old || next !== fields.get("confirm"))
                throw Error(
                  "Hãy đặt mật khẩu khác mật khẩu cũ và nhập lại cho khớp.",
                );
              const update = await changePassword(old, next, me, me.salt);
              await api(
                "password",
                { ...update, code: fields.get("code") },
                me.sid,
              );
              exit("Đã đổi mật khẩu. Đăng nhập lại để mở kho.");
            });
          }}
        >
          <label>
            Mật khẩu hiện tại
            <input
              type="password"
              name="old"
              autoComplete="current-password"
              required
            />
          </label>
          <label>
            Mật khẩu mới
            <input
              type="password"
              name="next"
              autoComplete="new-password"
              minLength={10}
              maxLength={256}
              required
            />
          </label>
          <label>
            Nhập lại mật khẩu mới
            <input
              type="password"
              name="confirm"
              autoComplete="new-password"
              required
            />
          </label>
          {mfa && (
            <label>
              Mã từ ứng dụng xác thực
              <input
                name="code"
                pattern="[0-9]{6}"
                autoComplete="one-time-code"
                required
              />
            </label>
          )}
          <button className="primary" disabled={busy}>
            Lưu mật khẩu mới
          </button>
        </form>
      </details>
      <section className="panel">
        <h2>Phiên đăng nhập</h2>
        <p>
          Máy được ghi nhớ giữ đăng nhập 30 ngày. Trên máy khác, kho tự khóa sau
          30 phút không thao tác hoặc khi tải lại trang, tối đa 12 giờ. Nếu mất
          máy, chọn Thu hồi để kho đã ghi nhớ trên máy đó không mở được nữa.
        </p>
        {devices.map((d) => (
          <div className="line" key={d.id}>
            <div>
              {sessionLabel(d.device)}
              <div>
                Hoạt động lúc {date(d.seen)}
                {d.until ? " · Ghi nhớ đến " + date(d.until) : ""}
              </div>
            </div>
            {d.id === me.sid ? (
              <strong>Máy này</strong>
            ) : (
              <button
                disabled={busy}
                onClick={() =>
                  action(async () => {
                    await api("revoke", { id: d.id });
                    await refresh();
                  })
                }
              >
                Thu hồi
              </button>
            )}
          </div>
        ))}
      </section>
    </>
  );
}
function Admin({ me, action, busy, fail }) {
  const [v, list] = state({ people: [], events: [] }),
    [link, set] = state(""),
    [copied, copy] = state(false),
    [email, to] = state(""),
    [team, group] = state(me.team);
  const refresh = async () => list(await api("admin"));
  effect(() => {
    action(refresh);
  }, []);
  return (
    <>
      <section className="panel">
        <h2>Mời đồng nghiệp</h2>
        <form
          className="accountActions"
          onSubmit={(e) => {
            e.preventDefault();
            action(async () => {
              const r = await api("invite", { email, team });
              set(location.origin + "/#invite=" + r.ticket);
              copy(false);
              to("");
              await refresh();
            });
          }}
        >
          <label>
            Email công ty
            <input
              type="email"
              value={email}
              onChange={(e) => to(e.target.value)}
              required
            />
          </label>
          <label>
            Nhóm
            <input
              maxLength={48}
              value={team}
              onChange={(e) => group(e.target.value)}
              required
            />
          </label>
          <button className="primary" disabled={busy || !!link}>
            Tạo lời mời
          </button>
        </form>
        {link && (
          <div className="notice">
            <b>Liên kết dùng một lần · 24 giờ</b>
            <p>
              Gửi riêng cho đúng người nhận. Hub chưa tự gửi email. Người có
              liên kết có thể kích hoạt tài khoản.
            </p>
            <input
              aria-label="Liên kết mời"
              value={link}
              readOnly
              onFocus={(e) => e.target.select()}
            />
            <div className="accountActions">
              <button
                onClick={() =>
                  navigator.clipboard
                    .writeText(link)
                    .then(() => copy(true))
                    .catch(() =>
                      fail("Hãy chọn và sao chép liên kết thủ công."),
                    )
                }
              >
                {copied ? "Đã sao chép" : "Sao chép liên kết"}
              </button>
              <button onClick={() => set("")}>Đóng liên kết</button>
            </div>
          </div>
        )}
      </section>
      <section className="panel">
        <div className="accountActions">
          <h2>Danh sách thành viên</h2>
          <button disabled={busy} onClick={() => action(refresh)}>
            Làm mới
          </button>
        </div>
        {v.people.map((x) => {
          const op = !x.active ? "cancel" : x.blocked ? "unblock" : "block",
            label = {
              cancel: "Hủy lời mời",
              block: "Khóa",
              unblock: "Mở khóa",
            }[op];
          return (
            <div key={x.email} className="line">
              <div>
                <b>{x.email}</b>
                <div>
                  {x.team} ·{" "}
                  {x.role === "admin"
                    ? "Quản trị viên"
                    : !x.active
                      ? x.expiry < Date.now()
                        ? "Lời mời hết hạn"
                        : "Đợi kích hoạt"
                      : x.blocked
                        ? "Đã khóa"
                        : "Đang hoạt động"}
                  {x.mfa ? " · 2FA" : ""}
                </div>
              </div>
              {x.role !== "admin" && (
                <button
                  disabled={busy}
                  onClick={() =>
                    action(async () => {
                      if (confirm(label + " cho " + x.email + "?")) {
                        await api(op, { email: x.email });
                        if (op === "cancel") set("");
                        await refresh();
                      }
                    })
                  }
                >
                  {label}
                </button>
              )}
            </div>
          );
        })}
      </section>
      <details className="panel">
        <summary>Hoạt động gần đây</summary>
        {v.events.map((x, i) => (
          <p key={i}>
            {date(x.at)} · {x.actor} · {x.event} · {x.target}
          </p>
        ))}
      </details>
    </>
  );
}
const root = createRoot(document.getElementById("root"));
const saved = !invitation && remembered();
root.render(saved ? <Resume saved={saved} /> : <Login />);
