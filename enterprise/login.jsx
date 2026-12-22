// What stands before the room: signing in, a new account, coming back to a
// remembered browser, and letting a PC in.
import { useEffect, useRef, useState } from "react";
import { derive, createVault, unlock, keepOnDevice, openOnDevice } from "./crypto.mjs";
import { api, Code, offline } from "./api";
import { Area, Button, Check, Input, Notice, Secret } from "../src/ui";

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
    throw Error("Không mở được dữ liệu của tài khoản này. Hãy liên hệ người quản lý máy chủ.");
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
          <img src="/hub.svg" alt="" />
          Memory Hub
        </p>
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}
const Wrong = ({ children }) => children && <Notice tone="bad">{children}</Notice>;
const Remember = ({ on, set }) => (
  <Check
    label="Ghi nhớ đăng nhập trên máy này"
    hint="Tự đăng xuất sau 30 ngày không dùng. Không chọn trên máy dùng chung."
    checked={on}
    onChange={set}
  />
);

export function Login({ email: known = "", remember: before = false, note, machine, enter }) {
  const [step, go] = useState("password"),
    [email, name] = useState(known),
    [text, type] = useState(""),
    [code, digits] = useState(""),
    [remember, keep] = useState(before),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  // What the password was turned into, for the second step.
  const keys = useRef(null);
  function show(next) {
    fail("");
    digits("");
    go(next);
  }
  async function sign(job) {
    wait(true);
    fail("");
    try {
      await job();
    } catch (e) {
      fail(e.message);
      // A refused code never works again. After a lost connection it still may.
      if (step === "code" && e.status) digits("");
    } finally {
      wait(false);
    }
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
    if (!who) return fail("Hãy nhập email.");
    if (!password) return fail("Hãy nhập mật khẩu.");
    sign(async () => {
      const { salt } = await api("salt", { email: who });
      keys.current = { who, salt, ...(await derive(password, salt, who)) };
      await login();
    });
  }
  const second = (given) => sign(() => login(given));
  if (step === "help")
    return (
      <Card title="Không đăng nhập được?">
        <section>
          <h2>Lần đầu sử dụng</h2>
          <p>Mở liên kết kích hoạt được gửi riêng cho bạn. Liên kết dùng một lần, trong 24 giờ.</p>
        </section>
        <section>
          <h2>Quên mật khẩu</h2>
          <p>
            Trang này không đặt lại được mật khẩu. Cuộc trò chuyện, dự án và tài khoản AI của bạn vẫn còn trên máy
            chủ. Hãy liên hệ người quản lý máy chủ.
          </p>
        </section>
        <Button autoFocus wide onClick={() => show("password")}>
          Quay lại
        </Button>
      </Card>
    );
  if (step === "code")
    return (
      <Card title="Nhập mã xác minh">
        <p>
          Mở ứng dụng xác thực trên điện thoại, lấy mã của <b>{keys.current.who}</b>.
        </p>
        <form
          className="authFields"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (code.length < 6) fail("Hãy nhập đủ 6 chữ số.");
            else second(code);
          }}
        >
          <Code autoFocus value={code} onChange={digits} full={second} readOnly={busy} />
          <Wrong>{error}</Wrong>
          <Button type="submit" kind="primary" wide busy={busy}>
            Xác nhận
          </Button>
        </form>
        <div className="authLinks">
          <Button kind="quiet" onClick={() => show("rescue")}>
            Mất điện thoại? Dùng mã khôi phục
          </Button>
          <Button kind="quiet" onClick={() => show("password")}>
            Quay lại
          </Button>
        </div>
      </Card>
    );
  if (step === "rescue")
    return (
      <Card title="Dùng mã khôi phục">
        <Notice tone="warn" quiet>
          Mã này tắt xác minh hai bước và đăng xuất mọi nơi khác, kể cả các máy đang đồng bộ.
        </Notice>
        <form
          className="authFields"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const given = code.toLowerCase().replace(/[^a-z0-9]/g, "");
            if (!/^[a-f0-9]{32}$/.test(given)) fail("Mã khôi phục có 32 ký tự, gồm số và chữ từ a đến f.");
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
            onChange={digits}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              e.currentTarget.form.requestSubmit();
            }}
          />
          <Wrong>{error}</Wrong>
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
      {machine && <Notice>Máy {machine.name} đang chờ kết nối. Đăng nhập để cho phép.</Notice>}
      <form className="authFields" onSubmit={first} noValidate>
        <Input
          autoFocus={!known}
          label="Email"
          type="email"
          name="email"
          autoComplete="username"
          maxLength={160}
          value={email}
          onChange={name}
        />
        <Secret
          autoFocus={!!known}
          label="Mật khẩu"
          name="password"
          autoComplete="current-password"
          maxLength={256}
          value={text}
          onChange={type}
        />
        <Remember on={remember} set={keep} />
        <Wrong>{error}</Wrong>
        <Button type="submit" kind="primary" wide busy={busy}>
          Đăng nhập
        </Button>
      </form>
      <div className="authLinks">
        <Button kind="quiet" onClick={() => show("help")}>
          Không đăng nhập được?
        </Button>
      </div>
    </Card>
  );
}

export function Activate({ ticket, enter, leave }) {
  const [info, set] = useState(),
    [text, type] = useState(""),
    [again, repeat] = useState(""),
    [remember, keep] = useState(false),
    [error, fail] = useState(),
    [busy, wait] = useState(true);
  async function run(job) {
    wait(true);
    fail();
    try {
      await job();
    } catch (e) {
      fail(e);
    } finally {
      wait(false);
    }
  }
  const load = () => run(async () => set(await api("invitation", { ticket })));
  useEffect(() => void load(), []);
  function submit(e) {
    e.preventDefault();
    if (text.length < 10) return fail(Error("Mật khẩu cần từ 10 ký tự."));
    if (text !== again) return fail(Error("Hai mật khẩu chưa khớp."));
    run(async () => {
      const { email, salt } = info,
        keys = { salt, ...(await derive(text, salt, email)) };
      const vault = await createVault(keys.wrap, email);
      const result = await api("activate", { ticket, email, proof: keys.proof, remember, ...vault });
      enter(await accept(keys, result));
    });
  }
  const back = (
    <Button wide onClick={() => leave(info?.email)}>
      Về trang đăng nhập
    </Button>
  );
  if (!info)
    return (
      <Card title="Kích hoạt tài khoản" late>
        {busy ? <p role="status">Đang kiểm tra liên kết…</p> : <Wrong>{error.message}</Wrong>}
        {/* A refused link stays refused. Only a lost connection is worth another try. */}
        {!busy && !error.status && (
          <Button kind="primary" wide onClick={load}>
            Thử lại
          </Button>
        )}
        {!busy && back}
      </Card>
    );
  return (
    <Card key="form" title="Kích hoạt tài khoản">
      <p>
        Đặt mật khẩu cho <b>{info.email}</b> và cất ở nơi an toàn. Trang này không đặt lại được mật khẩu đã quên.
      </p>
      <form className="authFields" onSubmit={submit} noValidate>
        <input hidden readOnly autoComplete="username" value={info.email} />
        <Secret
          autoFocus
          label="Mật khẩu"
          hint="Từ 10 ký tự."
          autoComplete="new-password"
          maxLength={256}
          value={text}
          onChange={type}
        />
        <Secret
          label="Nhập lại mật khẩu"
          autoComplete="new-password"
          maxLength={256}
          value={again}
          onChange={repeat}
        />
        <Remember on={remember} set={keep} />
        <Wrong>{error?.message}</Wrong>
        <Button type="submit" kind="primary" wide busy={busy}>
          Kích hoạt và đăng nhập
        </Button>
      </form>
      {error?.status && back}
    </Card>
  );
}

// Reopen a remembered browser. Keep trying while the server restarts.
export function Resume({ saved, enter, login }) {
  const [lost, lose] = useState(false);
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
        lose(true);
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
    <Card title={lost ? "Đang kết nối lại" : "Đang mở"} late>
      <p role="status">{lost ? offline.split(".")[0] + ". Đang thử lại…" : "Đang mở phòng làm việc…"}</p>
      {lost && (
        <Button wide onClick={() => login()}>
          Đăng nhập bằng mật khẩu
        </Button>
      )}
    </Card>
  );
}

// The Hub on a PC asks to be let in. The answer goes back to that PC only.
export function Connect({ me, machine, leave }) {
  const [error, fail] = useState(""),
    [busy, wait] = useState(false);
  async function allow() {
    wait(true);
    fail("");
    try {
      const { code } = await api("hub", { data: { op: "pairWindows", challenge: machine.challenge } });
      location.replace("http://127.0.0.1:" + machine.port + "/#connected=" + code + "." + machine.back);
    } catch (e) {
      fail(e.message);
      wait(false);
    }
  }
  return (
    <Card title={"Cho phép máy " + machine.name + " đồng bộ?"}>
      <p>
        Máy này sẽ nhận và gửi tệp, cuộc trò chuyện của tài khoản <b>{me.email}</b>.
      </p>
      <Notice tone="warn" quiet>
        Chỉ cho phép nếu bạn vừa bấm Đồng bộ trong Hub Windows trên máy này.
      </Notice>
      <Wrong>{error}</Wrong>
      <Button kind="primary" wide busy={busy} onClick={allow}>
        Cho phép
      </Button>
      <Button wide disabled={busy} onClick={leave}>
        Không cho phép
      </Button>
    </Card>
  );
}
