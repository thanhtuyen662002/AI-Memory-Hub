// "Thành viên" in the settings: who else may use this Hub. For administrators.
import { useEffect, useRef, useState } from "react";
import { Ellipsis, ShieldCheck, UserRound } from "lucide-react";
import { api, useForm } from "./api";
import { useSecondStep } from "./security";
import { ask, Badge, Button, CopyBox, Empty, Fold, Input, Menu, Notice, toast, Waiting } from "../src/ui";
import { Group, Line, Lines } from "../src/settings-parts";
import { day } from "../src/hub";
import { weight } from "../src/vps";

// What can be done with somebody, by the state of the account.
const deeds = {
  cancel: {
    label: "Hủy lời mời",
    title: "Hủy lời mời cho",
    text: "Liên kết đã gửi không còn dùng được.",
    keep: "Giữ lại",
    done: "Đã hủy lời mời.",
  },
  block: {
    label: "Khóa",
    title: "Khóa",
    text: "Người này bị đăng xuất ở mọi nơi, các máy không nhận bộ nhớ chung nữa. Dữ liệu được giữ nguyên.",
    done: "Đã khóa tài khoản.",
  },
  empty: {
    label: "Xóa dữ liệu",
    title: "Xóa hết dữ liệu của",
    text:
      "Mọi dự án, ghi nhớ, tài liệu, bản tóm tắt và cuộc trò chuyện của người này bị xóa khỏi VPS và khỏi Hub trên các máy của họ. Không lấy lại được. " +
      "Tài khoản, mã nguồn và đăng nhập AI vẫn giữ nguyên.",
    done: "Đã xóa dữ liệu. Các máy của người này sẽ xóa khi mở Hub.",
  },
  // Nothing is lost by it, so nothing is asked.
  unblock: {
    label: "Mở khóa",
    done: "Đã mở khóa. Người này đăng nhập lại được bằng mật khẩu cũ.",
  },
};

export function Members({ me, mfa, turnedOn }) {
  const [data, set] = useState(),
    [error, fail] = useState(""),
    // One thing at a time. The name is that of the button that shows it.
    [busy, wait] = useState(""),
    [email, type] = useState(""),
    [link, show] = useState();
  const { form, busy: sending, fail: refuse, field, problem, run } = useForm(),
    second = useSecondStep(undefined, turnedOn),
    others = data?.people.filter((x) => x.role !== "admin"),
    still = !!busy || sending;
  async function load() {
    fail("");
    try {
      set(await api("admin"));
    } catch (e) {
      fail(e.message);
    }
  }
  useEffect(() => {
    if (mfa) void load();
  }, [mfa]);
  // A person has one link. A new one takes the place of an old one.
  async function invite(who) {
    const make = () => api("invite", { email: who, team: me.team });
    const { ticket } = await make().catch(async (e) => {
      if (e.status !== 409) throw e;
      await api("cancel", { email: who });
      return make();
    });
    const url = location.origin + "/#invite=" + ticket;
    show({ email: who, url });
    await navigator.clipboard.writeText(url).then(
      () => toast("Đã sao chép liên kết mời."),
      () => {}, // The box with the link has a button for it.
    );
    await load();
  }
  function submit(e) {
    e.preventDefault();
    const who = email.trim().toLowerCase();
    if (!who) return refuse("Hãy nhập email của người cần mời.", "email");
    if (who === me.email) return refuse("Đây là email của bạn.", "email");
    run(
      async () => {
        await invite(who);
        type("");
      },
      (e) => [400, 409].includes(e.status) && "email",
    );
  }
  async function act(name, job) {
    wait(name);
    try {
      await job();
    } catch (e) {
      toast(e.message, "bad");
      // The list is older than what the server knows.
      if (e.status) await load();
    } finally {
      wait("");
    }
  }
  async function change(op, x) {
    const { label, title, text, keep, done } = deeds[op];
    if (text && !(await ask({ title: title + " " + x.email + "?", text, action: label, cancel: keep, danger: true })))
      return;
    await act(op + x.email, async () => {
      await api(op, { email: x.email, ...(op === "empty" && { confirm: true }) });
      if (link?.email === x.email) show();
      toast(done);
      await load();
    });
  }
  if (!mfa)
    return (
      <Group title="Thành viên">
        <Empty icon={<ShieldCheck />} title="Chưa mời được người khác">
          <p>Người quản trị phải bật xác minh hai bước rồi mới mời và quản lý được thành viên.</p>
          <Button kind="primary" busy={second.busy} onClick={second.start}>
            Bật xác minh hai bước
          </Button>
        </Empty>
        {second.dialog}
      </Group>
    );
  return (
    <>
      <Group title="Mời thành viên" hint="Mỗi người có bộ nhớ và dự án riêng, tối đa 2 GB.">
        <form ref={form} className="inviteForm" onSubmit={submit} noValidate>
          <Input
            label="Email"
            type="email"
            autoComplete="off"
            maxLength={160}
            value={email}
            {...field("email", type)}
          />
          <Button type="submit" kind="primary" busy={sending} disabled={still}>
            Tạo liên kết mời
          </Button>
        </form>
        {problem}
        {link && <NewLink key={link.url} {...link} />}
      </Group>
      <Group title="Thành viên" hint={others?.length === 0 && "Chưa có thành viên nào khác."}>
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
        {!data && !error && <Waiting />}
        {!!others?.length && (
          <Lines>
            {others.map((x) => {
              const op = !x.active ? "cancel" : x.blocked ? "unblock" : "block",
                late = !x.active && x.expiry < Date.now();
              return (
                <Line
                  key={x.email}
                  icon={<UserRound />}
                  title={x.email}
                  badge={
                    x.active ? (
                      !!x.blocked && <Badge tone="bad">Đã khóa</Badge>
                    ) : (
                      <Badge tone={late ? "warn" : "info"}>{late ? "Liên kết hết hạn" : "Chờ kích hoạt"}</Badge>
                    )
                  }
                  hint={
                    x.active
                      ? [
                          x.mfa ? "Đã bật xác minh hai bước" : "Chưa bật xác minh hai bước",
                          x.storage && "đang dùng " + weight(x.storage.used) + (x.storage.limit ? " trên " + weight(x.storage.limit) : ""),
                        ].filter(Boolean).join(" · ")
                      : late
                        ? "Bấm Mời lại để có liên kết mới"
                        : "Liên kết dùng được đến " + day(x.expiry)
                  }
                >
                  {!x.active && (
                    <Button
                      size="s"
                      disabled={still}
                      busy={busy === x.email}
                      onClick={() => act(x.email, () => invite(x.email))}
                    >
                      Mời lại
                    </Button>
                  )}
                  <Button size="s" disabled={still} busy={busy === op + x.email} onClick={() => change(op, x)}>
                    {deeds[op].label}
                  </Button>
                  {!!x.active && (
                    <Menu
                      size="s"
                      label={"Tùy chọn · " + x.email}
                      disabled={still}
                      items={[{ label: deeds.empty.label, danger: true, run: () => void change("empty", x) }]}
                    >
                      <Ellipsis />
                    </Menu>
                  )}
                </Line>
              );
            })}
          </Lines>
        )}
      </Group>
      {data && (
        <Fold title="Hoạt động gần đây">
          <ul className="events">
            {data.events.map((x, i) => (
              <li key={i}>
                <span>
                  <b>{x.event}</b>
                  {x.target !== x.actor && " · " + x.target}
                </span>
                <small>
                  {x.actor} · {day(x.at)}
                </small>
              </li>
            ))}
          </ul>
        </Fold>
      )}
    </>
  );
}
function NewLink({ email, url }) {
  const box = useRef(null);
  // It may have been asked for in a row further down.
  useEffect(() => void box.current.scrollIntoView({ block: "nearest" }), []);
  return (
    <div ref={box} className="newLink">
      <Notice tone="good">
        Gửi liên kết này cho <b>{email}</b>. Hub không tự gửi email. Liên kết dùng một lần, trong 24 giờ.
      </Notice>
      <CopyBox label="Liên kết mời" value={url} />
    </div>
  );
}
