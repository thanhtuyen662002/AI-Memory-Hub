// "Bảo mật" in the settings: the password, the second step, and every browser
// and PC that is signed in.
import { useEffect, useId, useState } from "react";
import QRCode from "qrcode";
import { Copy, Download, Globe, KeyRound, LifeBuoy, Monitor, ShieldCheck, Smartphone } from "lucide-react";
import { changePassword } from "./crypto.mjs";
import { api, Code } from "./api";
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
const names = (list) => new Intl.ListFormat("vi").format(new Set(list.map(nameOf)));
// What a change of the password or of the second step does everywhere else.
function signsOut(when, others) {
  const web = others?.filter((x) => !isPC(x)),
    pcs = others?.filter(isPC);
  const effects = [
    web?.length !== 0 && (web ? names(web) : "các trình duyệt khác") + " bị đăng xuất",
    pcs?.length !== 0 && (pcs ? "máy " + names(pcs) : "các máy") + " ngừng đồng bộ cho đến khi được kết nối lại",
  ].filter(Boolean);
  return effects.length ? when + " " + effects.join(", ") + "." : "";
}

export function Security({ me, mfa, setMfa, showCode, changed }) {
  const [list, set] = useState(),
    [error, fail] = useState(""),
    [busy, wait] = useState(""),
    [setup, begin] = useState(),
    [changing, change] = useState(false);
  const others = list?.filter((x) => x.id !== me.sid);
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
    } finally {
      wait("");
    }
  }
  const enable = () =>
    run("on", async () => {
      const v = await api("setup");
      begin({ ...v, image: await QRCode.toDataURL(v.uri, { width: 400, margin: 3 }) });
    });
  async function disable() {
    if (
      !(await ask({
        title: "Tắt xác minh hai bước?",
        text:
          "Sau đó chỉ cần mật khẩu là vào được Hub, và mã khôi phục đã lưu không còn dùng được." +
          (me.role === "admin" ? " Bạn cũng không quản lý được thành viên cho đến khi bật lại." : ""),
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
        title: isPC(x) ? "Gỡ máy " + name + "?" : "Đăng xuất " + name + "?",
        text: isPC(x)
          ? "Máy này ngừng đồng bộ và không nhận việc nữa. Tệp đã có trên máy vẫn còn. Muốn dùng lại, bấm Đồng bộ trong Hub Windows trên máy đó."
          : "Nơi đó phải đăng nhập lại mới vào được Hub.",
        action: isPC(x) ? "Gỡ máy" : "Đăng xuất",
        danger: true,
      }))
    )
      return;
    await run(x.id, async () => {
      await api("revoke", { id: x.id });
      await load();
      toast(isPC(x) ? "Đã gỡ máy " + name + "." : "Đã đăng xuất " + name + ".");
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
            <Button aria-label="Đổi mật khẩu" disabled={!!busy} onClick={() => change(true)}>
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
              <Button disabled={!!busy} busy={busy === "off"} onClick={disable}>
                Tắt
              </Button>
            ) : (
              <Button kind="primary" disabled={!!busy} busy={busy === "on"} onClick={enable}>
                Bật
              </Button>
            )}
          </Line>
          {mfa && (
            <Line icon={<LifeBuoy />} title="Mã khôi phục" hint="Dùng một lần để vào khi mất điện thoại.">
              <Button disabled={!!busy} busy={busy === "rescue"} onClick={renew}>
                Tạo mã mới
              </Button>
            </Line>
          )}
        </Lines>
      </Group>
      <Group title="Nơi đang đăng nhập" hint="Thấy nơi lạ thì đăng xuất nơi đó, rồi đổi mật khẩu.">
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
                    <Button disabled={!!busy} busy={busy === x.id} onClick={() => remove(x)}>
                      {isPC(x) ? "Gỡ máy" : "Đăng xuất"}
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
      {setup && (
        <SecondStep
          setup={setup}
          others={others}
          close={() => begin()}
          done={(rescue) => {
            begin();
            setMfa(true);
            showCode(rescue);
            void load();
          }}
        />
      )}
    </>
  );
}

function NewPassword({ me, mfa, others, close, done }) {
  const [old, setOld] = useState(""),
    [next, setNext] = useState(""),
    [again, repeat] = useState(""),
    [code, digits] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const form = useId();
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (!old) return fail("Hãy nhập mật khẩu hiện tại.");
    if (next.length < 10) return fail("Mật khẩu mới cần từ 10 ký tự.");
    if (next === old) return fail("Mật khẩu mới phải khác mật khẩu hiện tại.");
    if (next !== again) return fail("Hai mật khẩu mới chưa khớp.");
    if (mfa && code.length < 6) return fail("Hãy nhập đủ 6 chữ số.");
    wait(true);
    fail("");
    try {
      const update = await changePassword(old, next, me, me.salt);
      await api("password", { ...update, code });
      done();
    } catch (e) {
      fail(e.message);
      if (e.status) digits("");
      wait(false);
    }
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
          <Button type="submit" form={form} kind="primary" busy={busy}>
            Đổi mật khẩu
          </Button>
        </>
      }
    >
      <Notice tone="warn" quiet>
        Đổi xong, bạn đăng nhập lại ở đây bằng mật khẩu mới. {signsOut("Đồng thời", others)}
      </Notice>
      <form id={form} className="authFields" onSubmit={submit} noValidate>
        <input hidden readOnly autoComplete="username" value={me.email} />
        <Secret
          data-focus
          label="Mật khẩu hiện tại"
          autoComplete="current-password"
          maxLength={256}
          value={old}
          onChange={setOld}
        />
        <Secret
          label="Mật khẩu mới"
          hint="Từ 10 ký tự."
          autoComplete="new-password"
          maxLength={256}
          value={next}
          onChange={setNext}
        />
        <Secret
          label="Nhập lại mật khẩu mới"
          autoComplete="new-password"
          maxLength={256}
          value={again}
          onChange={repeat}
        />
        {mfa && <Code value={code} onChange={digits} />}
        {error && <Notice tone="bad">{error}</Notice>}
      </form>
    </Dialog>
  );
}

function SecondStep({ setup, others, close, done }) {
  const [code, digits] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const form = useId(),
    effect = signsOut("Bật xong,", others);
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (code.length < 6) return fail("Hãy nhập đủ 6 chữ số.");
    const field = e.currentTarget.elements.code;
    wait(true);
    fail("");
    try {
      done((await api("confirm", { code })).rescue);
    } catch (e) {
      fail(e.message);
      if (e.status) digits("");
      wait(false);
      field.focus();
    }
  }
  return (
    <Dialog
      title="Bật xác minh hai bước"
      size="s"
      close={close}
      foot={
        <>
          <Button onClick={close}>Hủy</Button>
          <Button type="submit" form={form} kind="primary" busy={busy}>
            Bật xác minh
          </Button>
        </>
      }
    >
      {effect && (
        <Notice tone="warn" quiet>
          {effect}
        </Notice>
      )}
      <p>Quét mã này bằng ứng dụng xác thực trên điện thoại, như Google Authenticator.</p>
      <img className="qr" src={setup.image} alt="Mã QR cho ứng dụng xác thực" />
      <Fold title="Không quét được?">
        <CopyBox label="Nhập khóa này vào ứng dụng" value={setup.secret} />
      </Fold>
      <form id={form} className="authFields" onSubmit={submit} noValidate>
        <Code data-focus label="Mã 6 chữ số ứng dụng đang hiện" value={code} onChange={digits} />
        {error && <Notice tone="bad">{error}</Notice>}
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
        <Button wide icon={<Copy />} onClick={copy}>
          Sao chép
        </Button>
        <Button wide icon={<Download />} onClick={save}>
          Tải tệp
        </Button>
      </div>
    </Dialog>
  );
}
