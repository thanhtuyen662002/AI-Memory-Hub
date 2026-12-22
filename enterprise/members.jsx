// "Thành viên" in the settings: who else may use this Hub. For administrators.
import { useEffect, useState } from "react";
import { ShieldCheck, UserRound } from "lucide-react";
import { api } from "./api";
import { ask, Badge, Button, CopyBox, Empty, Fold, Input, Notice, toast, Waiting } from "../src/ui";
import { Group, Line, Lines } from "../src/settings-parts";
import { day } from "../src/hub";

// What can be done with somebody, by the state of the account.
const deeds = {
  cancel: {
    label: "Hủy lời mời",
    text: "Liên kết đã gửi không còn dùng được.",
    done: "Đã hủy lời mời.",
  },
  block: {
    label: "Khóa",
    text: "Người này bị đăng xuất ở mọi nơi, các máy ngừng đồng bộ và các lượt AI đang chạy dừng lại. Dữ liệu được giữ nguyên.",
    done: "Đã khóa tài khoản.",
  },
  unblock: {
    label: "Mở khóa",
    text: "Người này đăng nhập lại được bằng mật khẩu cũ.",
    done: "Đã mở khóa tài khoản.",
  },
};

export function Members({ me, mfa, goSecurity }) {
  const [data, set] = useState(),
    [error, fail] = useState(""),
    [busy, wait] = useState(""),
    [email, type] = useState(""),
    [wrong, refuse] = useState(""),
    [link, show] = useState();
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
  async function run(name, job, failed) {
    wait(name);
    try {
      await job();
    } catch (e) {
      failed(e.message);
    } finally {
      wait("");
    }
  }
  function invite(e) {
    e.preventDefault();
    const who = email.trim().toLowerCase();
    refuse("");
    if (!who) return refuse("Hãy nhập email của người cần mời.");
    run(
      "invite",
      async () => {
        const { ticket } = await api("invite", { email: who, team: me.team });
        const url = location.origin + "/#invite=" + ticket;
        show({ email: who, url });
        type("");
        await navigator.clipboard.writeText(url).then(
          () => toast("Đã sao chép liên kết mời."),
          () => {}, // The box with the link has a button for it.
        );
        await load();
      },
      refuse,
    );
  }
  async function act(op, x) {
    const { label, text, done } = deeds[op];
    if (!(await ask({ title: label + " " + x.email + "?", text, action: label, danger: op !== "unblock" }))) return;
    await run(
      x.email,
      async () => {
        await api(op, { email: x.email });
        if (link?.email === x.email) show();
        toast(done);
        await load();
      },
      (text) => toast(text, "bad"),
    );
  }
  if (!mfa)
    return (
      <Group title="Thành viên">
        <Empty icon={<ShieldCheck />} title="Cần bật xác minh hai bước trước">
          <p>Người quản trị phải bật xác minh hai bước rồi mới mời và quản lý được người khác.</p>
          <Button kind="primary" onClick={goSecurity}>
            Mở Bảo mật
          </Button>
        </Empty>
      </Group>
    );
  const others = data?.people.filter((x) => x.role !== "admin");
  return (
    <>
      <Group title="Mời thành viên" hint="Mỗi người có cuộc trò chuyện, dự án và tài khoản AI riêng.">
        {link ? (
          <>
            <Notice tone="good">
              Gửi liên kết này cho <b>{link.email}</b>. Hub không tự gửi email. Liên kết dùng một lần, trong 24 giờ.
            </Notice>
            <CopyBox label="Liên kết mời" value={link.url} />
            <div>
              <Button onClick={() => show()}>Xong</Button>
            </div>
          </>
        ) : (
          <form className="inviteForm" onSubmit={invite} noValidate>
            <Input
              label="Email"
              type="email"
              autoComplete="off"
              maxLength={160}
              error={wrong}
              value={email}
              onChange={type}
            />
            <Button type="submit" kind="primary" busy={busy === "invite"} disabled={!!busy}>
              Tạo liên kết mời
            </Button>
          </form>
        )}
      </Group>
      <Group title="Thành viên">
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
        {!data ? (
          !error && <Waiting />
        ) : others.length ? (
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
                      ? x.mfa
                        ? "Đã bật xác minh hai bước"
                        : "Chưa bật xác minh hai bước"
                      : late
                        ? "Hủy lời mời này rồi mời lại"
                        : "Liên kết dùng được đến " + day(x.expiry)
                  }
                >
                  <Button disabled={!!busy} busy={busy === x.email} onClick={() => act(op, x)}>
                    {deeds[op].label}
                  </Button>
                </Line>
              );
            })}
          </Lines>
        ) : (
          <Empty icon={<UserRound />} title="Chưa có thành viên nào khác">
            <p>Nhập email ở trên để tạo liên kết mời.</p>
          </Empty>
        )}
      </Group>
      {data && (
        <Fold title="Hoạt động gần đây">
          <ul className="events">
            {data.events.map((x, i) => (
              <li key={i}>
                <b>{x.event}</b>
                {x.target !== x.actor && " · " + x.target}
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
