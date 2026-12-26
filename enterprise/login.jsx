// What stands before the room: signing in, a new account, coming back to a
// remembered browser, and letting a PC in.
import logo from "../public/hub.svg?inline";
import { useEffect, useRef, useState } from "react";
import { derive, createVault, unlock, keepOnDevice, openOnDevice } from "./crypto.mjs";
import { api, Code, useForm } from "./api";
import { Area, Button, Check, Fold, Input, Notice, Secret } from "../src/ui";

// Only a sealed copy lives here. The server holds the key that opens it.
const slot = "finora-device";
export function remembered() {
  try {
    const v = JSON.parse(localStorage.getItem(slot));
    return v?.sid && v.email && v.body ? v : null;
  } catch {
    return null;
  }
}
export function forget(sid) {
  // Another tab may have signed in again. Leave its newer copy alone.
  try {
    if (remembered()?.sid === sid) localStorage.removeItem(slot);
  } catch {}
}
// The server's answer becomes a session once it proves to belong to this password.
async function accept({ salt, wrap }, result) {
  await unlock(wrap, result).catch(async () => {
    await api("logout", {}, result.sid);
    throw Error("Không mở được dữ liệu của tài khoản này. Hãy liên hệ người quản trị Hub.");
  });
  const { device, ...user } = result;
  let kept = false;
  try {
    localStorage.removeItem(slot);
    if (device) {
      const body = await keepOnDevice(wrap, result);
      localStorage.setItem(slot, JSON.stringify({ sid: user.sid, email: user.email, body }));
      kept = true;
    }
  } catch {} // Storage may be blocked. The session still works until reload.
  return { ...user, salt, remember: kept };
}

// `late`: comes up after a moment, so a quick answer does not flash a card.
function Card({ title, late, children }) {
  const [slow] = useState(late);
  return (
    <main className={"auth" + (slow ? " late" : "")}>
      <div className="authCard">
        <p className="authBrand">
          <img src={logo} alt="" />
          Memory Hub
        </p>
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}
const Remember = ({ on, set }) => (
  <Check
    label="Ghi nhớ đăng nhập trên máy này"
    hint="Tự đăng xuất sau 30 ngày không dùng. Không chọn trên máy dùng chung."
    checked={on}
    onChange={set}
  />
);
// The name comes from the PC and may be missing.
const pc = ({ name }) => (name ? <b>{name}</b> : "này");

export function Login({ email: known = "", remember: before = false, note, machine, enter }) {
  const [step, go] = useState("password"),
    [email, name] = useState(known),
    [text, type] = useState(""),
    [code, digits] = useState(""),
    [remember, keep] = useState(before);
  const { form, busy, fail, field, problem, run } = useForm();
  // What the password was turned into, for the second step.
  const keys = useRef(null);
  function show(next) {
    fail();
    digits("");
    go(next);
  }
  async function login(given) {
    const { who, proof } = keys.current;
    const result = await api("login", { email: who, proof, code: given, remember });
    if (result.needCode) show("code");
    else enter(await accept(keys.current, result));
  }
  function first(e) {
    e.preventDefault();
    // A password manager may fill the fields without telling the page.
    const data = new FormData(e.currentTarget),
      who = data.get("email").trim().toLowerCase(),
      password = data.get("password");
    name(data.get("email"));
    type(password);
    if (!who) return fail("Hãy nhập email.", "email");
    if (!password) return fail("Hãy nhập mật khẩu.", "password");
    run(
      async () => {
        const { salt } = await api("salt", { email: who });
        keys.current = { who, salt, ...(await derive(password, salt, who)) };
        await login();
      },
      (e) => ({ 400: "email", 403: "password" })[e.status],
    );
  }
  // The field has the name of its step.
  const second = (given) =>
    run(
      () => login(given),
      (e) => {
        // A refused code never works again. After a lost connection it still may.
        if (step === "code" && e.status) digits("");
        return e.status === 403 && step;
      },
    );
  if (step === "code")
    return (
      <Card title="Nhập mã xác minh">
        <p>
          Mở ứng dụng xác thực trên điện thoại, lấy mã của <b>{keys.current.who}</b>.
        </p>
        <form
          ref={form}
          className="authFields"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (code.length < 6) fail("Hãy nhập đủ 6 chữ số.", "code");
            else second(code);
          }}
        >
          <Code autoFocus value={code} full={second} readOnly={busy} {...field("code", digits)} />
          {problem}
          <Button type="submit" kind="primary" wide busy={busy}>
            Xác nhận
          </Button>
        </form>
        <div className="authLinks">
          <Button kind="quiet" onClick={() => show("password")}>
            Quay lại
          </Button>
          <Button kind="quiet" onClick={() => show("rescue")}>
            Mất điện thoại?
          </Button>
        </div>
      </Card>
    );
  if (step === "rescue")
    return (
      <Card title="Dùng mã khôi phục">
        <Notice tone="warn" quiet>
          Mã này tắt xác minh hai bước và đăng xuất mọi nơi khác, kể cả các máy đang kết nối.
        </Notice>
        <form
          ref={form}
          className="authFields"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const given = code.toLowerCase().replace(/[^a-z0-9]/g, "");
            if (!/^[a-f0-9]{32}$/.test(given))
              fail("Mã khôi phục có 32 ký tự, gồm số và chữ từ a đến f.", "rescue");
            else second(given);
          }}
        >
          <Area
            autoFocus
            rows={2}
            label="Mã khôi phục"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={code}
            {...field("rescue", digits)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              e.currentTarget.form.requestSubmit();
            }}
          />
          {problem}
          <Button type="submit" kind="primary" wide busy={busy}>
            Dùng mã và đăng nhập
          </Button>
        </form>
        <div className="authLinks">
          <Button kind="quiet" onClick={() => show("code")}>
            Quay lại
          </Button>
        </div>
      </Card>
    );
  return (
    <Card title="Đăng nhập">
      {note && <Notice tone={note.tone}>{note.text}</Notice>}
      {machine && <Notice>Máy {pc(machine)} đang chờ kết nối. Đăng nhập để cho phép.</Notice>}
      <form ref={form} className="authFields" onSubmit={first} noValidate>
        <Input
          autoFocus={!known}
          label="Email"
          type="email"
          autoComplete="username"
          maxLength={160}
          value={email}
          {...field("email", name)}
        />
        <Secret
          autoFocus={!!known}
          label="Mật khẩu"
          autoComplete="current-password"
          maxLength={256}
          value={text}
          {...field("password", type)}
        />
        <Remember on={remember} set={keep} />
        {problem}
        <Button type="submit" kind="primary" wide busy={busy}>
          Đăng nhập
        </Button>
      </form>
      <Fold title="Không đăng nhập được?">
        <div className="authHelp">
          <p>
            <b>Lần đầu sử dụng:</b> mở liên kết kích hoạt được gửi riêng cho bạn. Liên kết dùng một lần, trong 24 giờ.
          </p>
          <p>
            <b>Quên mật khẩu:</b> trang này không đặt lại được. Hãy liên hệ người quản trị Hub. Cuộc trò chuyện, dự án
            và tài khoản AI của bạn vẫn còn.
          </p>
        </div>
      </Fold>
    </Card>
  );
}

export function Activate({ ticket, enter, leave }) {
  const [info, set] = useState(),
    [error, refuse] = useState();
  async function load() {
    refuse();
    try {
      set(await api("invitation", { ticket }));
    } catch (e) {
      refuse(e);
    }
  }
  useEffect(() => void load(), []);
  if (info && !error) return <FirstPassword {...{ ticket, info, enter, refuse }} />;
  // A refused link stays refused. Anything else is worth another try.
  const over = error?.status === 403;
  return (
    <Card title="Kích hoạt tài khoản" late={!error}>
      {error ? <Notice tone="bad">{error.message}</Notice> : <p role="status">Đang kiểm tra liên kết…</p>}
      {error && !over && (
        <Button kind="primary" wide onClick={load}>
          Thử lại
        </Button>
      )}
      {error && (
        <Button kind={over ? "primary" : "plain"} wide onClick={() => leave(info?.email)}>
          Về trang đăng nhập
        </Button>
      )}
    </Card>
  );
}
function FirstPassword({ ticket, info: { email, salt }, enter, refuse }) {
  const [text, type] = useState(""),
    [again, repeat] = useState(""),
    [remember, keep] = useState(false);
  const { form, busy, fail, field, problem, run } = useForm();
  function submit(e) {
    e.preventDefault();
    if (text.length < 10) return fail("Mật khẩu cần từ 10 ký tự.", "password");
    if (text !== again) return fail("Hai mật khẩu chưa khớp.", "again");
    run(async () => {
      const keys = { salt, ...(await derive(text, salt, email)) };
      const vault = await createVault(keys.wrap, email);
      try {
        const result = await api("activate", { ticket, email, proof: keys.proof, remember, ...vault });
        enter(await accept(keys, result));
      } catch (e) {
        // Used or cancelled meanwhile. No password helps then.
        if (e.status === 403) refuse(e);
        throw e;
      }
    });
  }
  return (
    <Card title="Kích hoạt tài khoản">
      <p>
        Đặt mật khẩu cho <b>{email}</b> và cất ở nơi an toàn. Trang này không đặt lại được mật khẩu đã quên.
      </p>
      <form ref={form} className="authFields" onSubmit={submit} noValidate>
        <input hidden readOnly autoComplete="username" value={email} />
        <Secret
          autoFocus
          label="Mật khẩu"
          hint="Từ 10 ký tự."
          autoComplete="new-password"
          maxLength={256}
          value={text}
          {...field("password", type)}
        />
        <Secret
          label="Nhập lại mật khẩu"
          autoComplete="new-password"
          maxLength={256}
          value={again}
          {...field("again", repeat)}
        />
        <Remember on={remember} set={keep} />
        {problem}
        <Button type="submit" kind="primary" wide busy={busy}>
          Kích hoạt tài khoản
        </Button>
      </form>
    </Card>
  );
}

// Reopen a remembered browser. Keep trying while the server restarts.
export function Resume({ saved, enter, login }) {
  const [lost, lose] = useState();
  useEffect(() => {
    let timer,
      over = false;
    const attempt = async () => {
      let v;
      try {
        v = await api("resume", {}, saved.sid);
      } catch (e) {
        if (over) return;
        if (e.status === 401 || e.status === 403) {
          forget(saved.sid);
          return login(e.message);
        }
        lose(e);
        timer = setTimeout(attempt, 3000);
        return;
      }
      if (over) return;
      try {
        // A copy that does not open is not from this account and this browser.
        await openOnDevice(saved.body, v);
        const { device, ...user } = v;
        if (!over) enter({ ...user, remember: true });
      } catch {
        forget(saved.sid);
        if (!over) login("Không mở lại được phiên đã ghi nhớ. Hãy đăng nhập lại.");
      }
    };
    void attempt();
    return () => {
      over = true;
      clearTimeout(timer);
    };
  }, []);
  return (
    <Card title={lost ? "Đang kết nối lại" : "Đang mở phòng làm việc…"} late>
      {lost && <p role="status">Chưa kết nối được máy chủ. Trang này tự thử lại.</p>}
      {/* It answers, so the password may work where the kept session does not. */}
      {lost?.status && (
        <Button wide onClick={() => login()}>
          Đăng nhập bằng mật khẩu
        </Button>
      )}
    </Card>
  );
}

// The Hub on a PC asks to be let in. The answer goes back to that PC only.
export function Connect({ me, machine, leave }) {
  const { busy, problem, run } = useForm();
  const allow = () =>
    run(async () => {
      const { code } = await api("hub", { data: { op: "pairWindows", challenge: machine.challenge } });
      location.replace("http://127.0.0.1:" + machine.port + "/#connected=" + code + "." + machine.back);
      // Busy until this page is gone.
      await new Promise(() => {});
    });
  return (
    <Card title="Cho phép máy này kết nối?">
      <p>
        Máy {pc(machine)} sẽ dùng chung bộ nhớ của tài khoản <b>{me.email}</b>.
      </p>
      <Notice tone="warn" quiet>
        Chỉ cho phép nếu bạn vừa bấm Kết nối máy này trong Hub Windows trên máy này.
      </Notice>
      {problem}
      <Button kind="primary" wide busy={busy} onClick={allow}>
        Cho phép
      </Button>
      <Button wide disabled={busy} onClick={leave}>
        Không cho phép
      </Button>
    </Card>
  );
}
