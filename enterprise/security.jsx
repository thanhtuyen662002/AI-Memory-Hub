// "Bảo mật" in the settings: the password, the second step, and every browser
// and PC that is signed in.
import { useEffect, useId, useState } from "react";
import QRCode from "qrcode";
import { Copy, Download, Globe, KeyRound, LifeBuoy, Monitor, ShieldCheck, Smartphone } from "lucide-react";
import { changePassword } from "./crypto.mjs";
import { api, Code, useForm } from "./api";
import { ask, Badge, Button, CopyBox, Dialog, Fold, Notice, Secret, toast, Waiting } from "../src/ui";
import { Group, Line, Lines } from "../src/settings-parts";
import { download, relative } from "../src/hub";

const isPC = (x) => x.device === "Finora Windows";
const isPhone = (x) => /Android|iPhone|iPad/i.test(x.device);
function nameOf({ device = "", name }) {
  if (device === "Finora Windows") return name || "Hub Windows";
  const find = (list) => list.find(([pattern]) => pattern.test(device))?.[1];
  const browser = find([
    [/Edg/i, "Edge"],
    [/Firefox|FxiOS/i, "Firefox"],
    [/Chrome|CriOS/i, "Chrome"],
    [/Safari/i, "Safari"],
  ]);
  const system = find([
    [/Android/i, "Android"],
    [/iPhone/i, "iPhone"],
    [/iPad/i, "iPad"],
    [/Windows/i, "Windows"],
    [/Macintosh/i, "Mac"],
    [/Linux/i, "Linux"],
  ]);
  return (browser || "Trình duyệt") + (system ? " trên " + system : "");
}
// A new password or second step ends every other session, those of the PCs too.
function stops(others) {
  const pcs = others?.filter(isPC);
  if (pcs?.length === 0) return "";
  const which = pcs ? "Máy " + new Intl.ListFormat("vi").format(new Set(pcs.map(nameOf))) : "Các máy";
  return which + " không nhận bộ nhớ chung cho đến khi được kết nối lại.";
}

export function Security({ me, mfa, setMfa, turnedOn, showCode, changed }) {
  const [list, set] = useState(),
    [error, fail] = useState(""),
    [busy, wait] = useState(""),
    [changing, change] = useState(false);
  const others = list?.filter((x) => x.id !== me.sid),
    second = useSecondStep(others, (rescue) => {
      turnedOn(rescue);
      void load();
    }),
    still = !!busy || second.busy;
  async function load() {
    fail("");
    try {
      const v = await api("sessions");
      set(v.items);
      setMfa(v.mfa);
    } catch (e) {
      fail(e.message);
    }
  }
  useEffect(() => void load(), []);
  // One thing at a time. `name` is the button that shows it.
  async function run(name, job) {
    wait(name);
    try {
      await job();
    } catch (e) {
      toast(e.message, "bad");
      // This page is older than what the server knows.
      if (e.status) await load();
    } finally {
      wait("");
    }
  }
  async function disable() {
    if (
      !(await ask({
        title: "Tắt xác minh hai bước?",
        text:
          "Sau đó chỉ cần mật khẩu là vào được Hub, và mã khôi phục đã lưu không còn dùng được." +
          (me.role === "admin"
            ? " Bạn cũng không quản lý được thành viên và phần mềm AI trên máy chủ cho đến khi bật lại."
            : ""),
        action: "Tắt xác minh hai bước",
        danger: true,
      }))
    )
      return;
    await run("off", async () => {
      await api("mfaOff");
      setMfa(false);
      toast("Đã tắt xác minh hai bước.");
    });
  }
  async function renew() {
    if (
      await ask({
        title: "Tạo mã khôi phục mới?",
        text: "Mã đã lưu trước đây không còn dùng được.",
        action: "Tạo mã mới",
      })
    )
      await run("rescue", async () => showCode((await api("rescue")).rescue));
  }
  async function remove(x) {
    const name = nameOf(x);
    if (
      !(await ask({
        title: "Đăng xuất " + name + "?",
        text: isPC(x)
          ? "Máy này không nhận bộ nhớ chung nữa. Tệp và cuộc trò chuyện trên máy vẫn còn. Muốn dùng lại, bấm Kết nối máy này trong Hub Windows trên máy này."
          : "Nơi đó phải đăng nhập lại mới vào được Hub.",
        action: "Đăng xuất",
        danger: true,
      }))
    )
      return;
    await run(x.id, async () => {
      await api("revoke", { id: x.id });
      await load();
      toast("Đã đăng xuất " + name + ".");
    });
  }
  return (
    <>
      {me.rescued && !mfa && (
        <Notice tone="warn">
          Bạn vừa dùng mã khôi phục nên xác minh hai bước đã tắt và mọi nơi khác đã bị đăng xuất. Hãy bật lại xác minh
          hai bước.
        </Notice>
      )}
      <Group title="Cách đăng nhập">
        <Lines>
          <Line icon={<KeyRound />} title="Mật khẩu" hint="Đổi mật khẩu sẽ đăng xuất mọi nơi.">
            <Button size="s" aria-label="Đổi mật khẩu" disabled={still} onClick={() => change(true)}>
              Đổi
            </Button>
          </Line>
          <Line
            icon={<ShieldCheck />}
            title="Xác minh hai bước"
            badge={<Badge tone={mfa ? "good" : undefined}>{mfa ? "Đang bật" : "Đang tắt"}</Badge>}
            hint="Khi đăng nhập, cần thêm mã 6 chữ số trên điện thoại."
          >
            {mfa ? (
              <Button size="s" disabled={still} busy={busy === "off"} onClick={disable}>
                Tắt
              </Button>
            ) : (
              <Button size="s" kind="primary" disabled={still} busy={second.busy} onClick={second.start}>
                Bật
              </Button>
            )}
          </Line>
          {mfa && (
            <Line icon={<LifeBuoy />} title="Mã khôi phục" hint="Dùng một lần để vào khi mất điện thoại.">
              <Button size="s" disabled={still} busy={busy === "rescue"} onClick={renew}>
                Tạo mã mới
              </Button>
            </Line>
          )}
        </Lines>
      </Group>
      <Group title="Nơi đang đăng nhập" hint="Thấy nơi lạ thì đổi mật khẩu ngay.">
        {error && (
          <Notice
            tone="bad"
            action={
              <Button size="s" onClick={load}>
                Thử lại
              </Button>
            }
          >
            {error}
          </Notice>
        )}
        {list ? (
          <Lines>
            {[...list.filter((x) => x.id === me.sid), ...others].map((x) => {
              const here = x.id === me.sid,
                now = Date.now() - x.seen < 120000;
              return (
                <Line
                  key={x.id}
                  icon={isPC(x) ? <Monitor /> : isPhone(x) ? <Smartphone /> : <Globe />}
                  title={nameOf(x)}
                  badge={here && <Badge tone="info">Trình duyệt này</Badge>}
                  hint={
                    here
                      ? x.until
                        ? "Tự đăng xuất sau 30 ngày không dùng"
                        : "Tự khóa sau 30 phút không dùng"
                      : (x.name ? "Hub Windows · " : "") +
                        (now ? (isPC(x) ? "Đang kết nối" : "Đang mở") : "Dùng lần cuối " + relative(x.seen))
                  }
                >
                  {!here && (
                    <Button size="s" disabled={still} busy={busy === x.id} onClick={() => remove(x)}>
                      Đăng xuất
                    </Button>
                  )}
                </Line>
              );
            })}
          </Lines>
        ) : (
          !error && <Waiting />
        )}
      </Group>
      {changing && (
        <NewPassword me={me} mfa={mfa} others={others} close={() => change(false)} done={changed} />
      )}
      {second.dialog}
    </>
  );
}

function NewPassword({ me, mfa, others, close, done }) {
  const [old, setOld] = useState(""),
    [next, setNext] = useState(""),
    [again, repeat] = useState(""),
    [code, digits] = useState("");
  const id = useId(),
    { form, busy, fail, field, problem, run } = useForm();
  function submit(e) {
    e.preventDefault();
    if (!old) return fail("Hãy nhập mật khẩu hiện tại.", "old");
    if (next.length < 10) return fail("Mật khẩu mới cần từ 10 ký tự.", "next");
    if (next === old) return fail("Mật khẩu mới phải khác mật khẩu hiện tại.", "next");
    if (next !== again) return fail("Hai mật khẩu mới chưa khớp.", "again");
    if (mfa && code.length < 6) return fail("Hãy nhập đủ 6 chữ số.", "code");
    let update;
    run(
      async () => {
        // Only the current password opens the data of the account.
        update = await changePassword(old, next, me, me.salt);
        await api("password", { ...update, code });
        done();
      },
      (e) => {
        if (!update) return "old";
        if (e.status) digits("");
        return e.status === 403 && "code";
      },
    );
  }
  return (
    <Dialog
      title="Đổi mật khẩu"
      size="s"
      close={close}
      locked={!!(old || next)}
      foot={
        <>
          <Button onClick={close}>Hủy</Button>
          <Button type="submit" form={id} kind="primary" busy={busy}>
            Đổi mật khẩu
          </Button>
        </>
      }
    >
      <Notice tone="warn" quiet>
        Đổi xong, mọi nơi phải đăng nhập lại bằng mật khẩu mới, kể cả ở đây. {stops(others)}
      </Notice>
      <form id={id} ref={form} className="authFields" onSubmit={submit} noValidate>
        <input hidden readOnly autoComplete="username" value={me.email} />
        <Secret
          data-focus
          label="Mật khẩu hiện tại"
          autoComplete="current-password"
          maxLength={256}
          value={old}
          {...field("old", setOld)}
        />
        <Secret
          label="Mật khẩu mới"
          hint="Từ 10 ký tự."
          autoComplete="new-password"
          maxLength={256}
          value={next}
          {...field("next", setNext)}
        />
        <Secret
          label="Nhập lại mật khẩu mới"
          autoComplete="new-password"
          maxLength={256}
          value={again}
          {...field("again", repeat)}
        />
        {mfa && <Code value={code} {...field("code", digits)} />}
        {problem}
      </form>
    </Dialog>
  );
}

// Turning the second step on, for every page that offers it. `done` gets the
// recovery code.
export function useSecondStep(others, done) {
  const [setup, begin] = useState(),
    [busy, wait] = useState(false);
  async function start() {
    wait(true);
    try {
      const v = await api("setup");
      begin({ ...v, image: await QRCode.toDataURL(v.uri, { width: 400, margin: 3 }) });
    } catch (e) {
      // Turned on in another tab meanwhile.
      const on = e.status === 409;
      if (on) done();
      toast(e.message, on ? "good" : "bad");
    } finally {
      wait(false);
    }
  }
  return {
    busy,
    start,
    dialog: setup && (
      <SecondStep
        setup={setup}
        others={others}
        close={() => begin()}
        done={(rescue) => {
          begin();
          done(rescue);
        }}
      />
    ),
  };
}
// A phone cannot scan its own screen.
const onPhone = matchMedia("(pointer: coarse)").matches;
function SecondStep({ setup, others, close, done }) {
  const [code, digits] = useState("");
  const id = useId(),
    { form, busy, fail, field, problem, run } = useForm();
  function submit(e) {
    e.preventDefault();
    if (code.length < 6) return fail("Hãy nhập đủ 6 chữ số.", "code");
    run(
      async () => done((await api("confirm", { code })).rescue),
      (e) => {
        if (e.status) digits("");
        return e.status === 400 && "code";
      },
    );
  }
  const picture = <img className="qr" src={setup.image} alt="Mã QR cho ứng dụng xác thực" />,
    secret = <CopyBox label="Nhập khóa này vào ứng dụng" value={setup.secret} />;
  return (
    <Dialog
      title="Bật xác minh hai bước"
      size="s"
      close={close}
      foot={
        <>
          <Button onClick={close}>Hủy</Button>
          <Button type="submit" form={id} kind="primary" busy={busy}>
            Bật xác minh
          </Button>
        </>
      }
    >
      {others?.length !== 0 && (
        <Notice tone="warn" quiet>
          Bật xong, mọi nơi khác phải đăng nhập lại. {stops(others)}
        </Notice>
      )}
      {onPhone ? (
        <>
          <p>Bạn cần một ứng dụng xác thực trên điện thoại, như Google Authenticator.</p>
          {secret}
          <Fold title="Quét mã QR">{picture}</Fold>
        </>
      ) : (
        <>
          <p>Quét mã này bằng ứng dụng xác thực trên điện thoại, như Google Authenticator.</p>
          {picture}
          <Fold title="Không quét được?">{secret}</Fold>
        </>
      )}
      <form id={id} ref={form} className="authFields" onSubmit={submit} noValidate>
        <Code data-focus label="Mã 6 chữ số ứng dụng đang hiện" value={code} {...field("code", digits)} />
        {problem}
      </form>
    </Dialog>
  );
}

// Shown once. It stays until the person says that the code is written down.
export function RescueCode({ code, email, close }) {
  const lines = code.match(/.{16}/g).map((x) => x.match(/.{4}/g).join(" "));
  async function copy() {
    try {
      await navigator.clipboard.writeText(lines.join(" "));
      toast("Đã sao chép mã khôi phục.");
    } catch {
      toast("Trình duyệt không cho sao chép. Hãy tải tệp hoặc chép tay.", "warn");
    }
  }
  const save = () =>
    download(
      "ma-khoi-phuc-memory-hub.txt",
      [
        "Mã khôi phục Memory Hub",
        "Tài khoản: " + email,
        "Tạo ngày: " + new Date().toLocaleDateString("vi-VN"),
        "",
        ...lines,
        "",
        "Dùng một lần, cùng mật khẩu, khi mất điện thoại.",
        "Cất ở nơi an toàn, không để chung với mật khẩu.",
        "",
      ].join("\r\n"),
      "text/plain",
    );
  return (
    <Dialog
      title="Lưu mã khôi phục"
      size="s"
      locked
      close={async () => {
        if (
          await ask({
            title: "Đóng khi chưa lưu mã?",
            text: "Mã này không hiện lại. Mất điện thoại mà không có mã thì bạn không vào được Hub.",
            action: "Vẫn đóng",
            danger: true,
          })
        )
          close();
      }}
      foot={
        <Button kind="primary" onClick={close}>
          Tôi đã lưu mã
        </Button>
      }
    >
      <p>Nếu mất điện thoại, dùng mã này cùng mật khẩu để vào Hub. Mã chỉ hiện lần này và dùng được một lần.</p>
      <pre className="rescueCode">{lines.join("\n")}</pre>
      <div className="authPair">
        <Button data-focus wide icon={<Copy />} onClick={copy}>
          Sao chép
        </Button>
        <Button wide icon={<Download />} onClick={save}>
          Tải tệp
        </Button>
      </div>
    </Dialog>
  );
}
