// The AI accounts on the VPS, or on this PC when the AIs work here: who may work here, what is left, who steps in.
import { useEffect, useState } from "react";
import { CloudOff, Ellipsis, ExternalLink, KeyRound, LogIn, LogOut, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { condition, gauge, known, lineup, low, paid, providers, usable } from "./account-words";
import { AgentName } from "./agent-tags";
import { clock } from "./hub";
import { Mark, title } from "./marks";
import { modelOptions } from "./models";
import type { Room } from "./room-state";
import { Connect, NameDialog, Offers, tokenPage, type Start } from "./settings-connect";
import { Group, Line, Lines } from "./settings-parts";
import { openWeb } from "./this-pc";
import { hosted } from "./transport";
import { Badge, Button, Empty, Menu, Meter, Notice, Select, Switch, Waiting, ask } from "./ui";
import { useAct, type Profile, type VpsState } from "./vps";

export function Accounts({ room, vps }: { room: Room; vps: VpsState }) {
  const { data, error, load, ask: call } = vps;
  const { busy, error: failed, fail, act } = useAct(vps);
  const [connecting, connect] = useState<Start>(),
    [renaming, rename] = useState<Profile>(),
    // Why an account has no numbers. Empty while the Hub looks.
    [notes, note] = useState<Record<string, string>>({});
  // Somebody who just signed in has none yet, so the Hub looks at once.
  const fresh = data?.profiles.filter((p) => p.state === "ready" && !paid(p) && !p.checked).map((p) => p.id).join() || "";
  // It asks the providers again when its numbers are older than a minute and a half.
  useEffect(() => {
    let timer = 0,
      alive = true;
    const look = async () => {
      let more = false;
      if (!document.hidden)
        try {
          const v = await call("cloudQuotas");
          more = v.refreshing;
          if (alive) note(more ? {} : Object.fromEntries(v.agents.map((a: { profileId: string; message: string }) => [a.profileId, a.message])));
          if (alive) await load();
        } catch {}
      if (alive) timer = window.setTimeout(look, more ? 2500 : 60000);
    };
    void look();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [call, load, fresh]);

  if (!data) return error ? <Lost error={error} /> : <Waiting lines={6} />;
  if (data.offline) return <Lost />;
  const { here } = data;
  const at = here ? "máy này" : "VPS";
  const list = providers.flatMap((agent) => data.profiles.filter((p) => p.agent === agent));
  const { main, spare, spares, several, fits, routes } = lineup(data);
  const send = async (first: Profile, backup?: Profile) => {
    for (const r of routes(first, backup)) await call("route", r);
  };
  async function remove(p: Profile) {
    const yes = await ask({
      title: "Gỡ " + p.name + " khỏi " + at + "?",
      text: (
        <p>
          {p.method === "token" ? (
            <>
              Token trên {at} bị xóa. Muốn vô hiệu hóa hẳn, hãy thu hồi nó ở{" "}
              <a href={tokenPage} target="_blank" rel="noopener noreferrer">
                trang Access tokens
              </a>
              .
            </>
          ) : paid(p)
            ? "Khóa trên " + at + " bị xóa. Khóa vẫn dùng được ở nơi khác cho đến khi bạn xóa nó ở trang của nhà cung cấp."
            : here && p.agent === "antigravity" && !p.apart
              ? "Hub thôi dùng tài khoản này. Antigravity trên máy vẫn đăng nhập."
              : "Phiên đăng nhập trên " + at + " bị xóa."}{" "}
          Mọi dự án thôi dùng tài khoản này. Cuộc trò chuyện và ghi nhớ vẫn còn.
        </p>
      ),
      action: "Gỡ tài khoản",
      danger: true,
    });
    if (yes) await act(p.id, () => call("drop", { id: p.id }), "Đã gỡ " + p.name + ".");
  }
  const change = (p: Profile, next: Partial<Profile>, values: object) => {
    vps.patch(p.id, next);
    void act("", () => call("account", { id: p.id, ...values }));
  };

  // Known by name from another machine. First of all on a machine without any.
  const missing = !!data.elsewhere?.length && (
    <Group title={here ? "Chưa đăng nhập trên máy này" : "Chưa đăng nhập trên VPS"} hint="Tài khoản bạn đã có ở nơi khác. Đăng nhập một lần ở đây là dùng được.">
      <Lines label={"Tài khoản chưa đăng nhập trên " + at}>
        {data.elsewhere.map((x) => (
          <Line key={x.key} icon={<Mark id={x.agent} />} title={<AgentName name={x.name} />} hint={title[x.agent] + " · Có trên " + x.at.join(", ")}>
            <Button size="s" icon={<LogIn />} aria-label={"Đăng nhập " + x.name} onClick={() => connect({ agent: x.agent, name: x.name, link: x.key })}>
              Đăng nhập
            </Button>
          </Line>
        ))}
      </Lines>
    </Group>
  );

  return (
    <>
      {!list.length && missing}
      <Group
        title={here ? "Tài khoản AI trên máy này" : "Tài khoản AI"}
        hint={
          list.length ? (
            <>
              {here && "Đăng nhập chỉ nằm ở máy này. "}Dùng chung cho mọi dự án. Công tắc và model chỉ áp dụng cho <b>{room.project}</b>.
            </>
          ) : (
            here
              ? "Máy này chưa có tài khoản nào. Chọn AI để đăng nhập. AI chạy ngay trên máy, còn ghi nhớ và trò chuyện vẫn dùng chung."
              : "Chưa có tài khoản nào. Chọn AI bạn muốn dùng để kết nối."
          )
        }
        action={
          !!list.length && (
            <Button kind="primary" icon={<Plus />} onClick={() => connect({})}>
              Kết nối tài khoản
            </Button>
          )
        }
      >
        {error && <Notice tone="warn">{error}</Notice>}
        {failed && (
          <Notice tone="bad" close={() => fail("")}>
            {failed}
          </Notice>
        )}
        {list.length ? (
          <Lines label="Tài khoản AI">
            {list.map((p) => {
              const now = condition(p);
              return (
                <Line
                  key={p.id}
                  icon={<Mark id={p.agent} />}
                  title={<AgentName name={p.name} />}
                  badge={
                    <>
                      {several && p === main && <Badge>Tài khoản chính</Badge>}
                      {!now.tone && low(p) && <Badge tone="warn">Sắp hết</Badge>}
                    </>
                  }
                  hint={
                    <>
                      {p.who !== undefined && !paid(p) && (
                        <span className="who">{p.who || (p.method === "token" ? "Access Token không cho biết email" : "Chưa biết email, AI này chưa ghi lại")}</span>
                      )}
                      {title[p.agent] + " · " + now.text}
                    </>
                  }
                  tone={now.tone}
                  below={
                    now.fix || p.state !== "ready" ? undefined : (
                      <Use p={p} note={notes[p.id]} project={room.project} change={change} />
                    )
                  }
                >
                  {now.fix === "wait" && (
                    <Button size="s" icon={<LogIn />} onClick={() => connect({ id: p.id })}>
                      Tiếp tục
                    </Button>
                  )}
                  {now.fix === "login" && (
                    <Button size="s" icon={<LogIn />} onClick={() => connect({ id: p.id })}>
                      Đăng nhập lại
                    </Button>
                  )}
                  {now.fix === "token" && (hosted || here) && (
                    <Button size="s" icon={<KeyRound />} onClick={() => connect({ id: p.id, token: true })}>
                      Thay token
                    </Button>
                  )}
                  {now.fix === "token" && !hosted && !here && (
                    <Button size="s" icon={<ExternalLink />} onClick={() => openWeb("#settings/accounts")}>
                      Thay trên web
                    </Button>
                  )}
                  <Menu
                    label={"Tùy chọn cho " + p.name}
                    disabled={busy === p.id}
                    items={[
                      { label: "Đổi tên", icon: <Pencil />, run: () => rename(p) },
                      p !== main &&
                        usable(p) &&
                        !paid(p) && {
                          label: "Đặt làm tài khoản chính",
                          hint:
                            spare && !fits(p, spare)
                              ? "Dự phòng " + spare.name + " sẽ tắt, vì " + title[spare.agent] + " không thay được cho " + title[p.agent]
                              : "Phụ trách cuộc trò chuyện mới khi bạn không gọi tên ai",
                          icon: <Star />,
                          run: () => void act(p.id, () => send(p, spare)),
                        },
                      (hosted || here) &&
                        p.method === "token" &&
                        !now.fix && {
                          label: "Thay token",
                          icon: <KeyRound />,
                          run: () => connect({ id: p.id, token: true }),
                        },
                      here && !hosted && p.method === "subscription" && p.state === "ready" && {
                        label: "Đăng xuất Claude Code", icon: <LogOut />,
                        run: () => void act(p.id, () => call("claudeLogout", { id: p.id }), "Đã đăng xuất " + p.name + "."),
                      },
                      { label: "Gỡ khỏi " + at, icon: <Trash2 />, danger: true, apart: true, run: () => void remove(p) },
                    ]}
                  >
                    <Ellipsis />
                  </Menu>
                </Line>
              );
            })}
          </Lines>
        ) : (
          <Offers here={here} pick={(agent) => connect({ agent })} />
        )}
      </Group>

      {!!list.length && missing}

      {main && !!spares.length && (
        <Group
          title="Dự phòng khi hết hạn mức"
          hint={
            <>
              Chỉ cho dự án <b>{room.project}</b>. Tính phí theo lượt, chỉ dùng khi các tài khoản khác đã hết và bạn không gọi tên ai.
            </>
          }
        >
          <Select
            label="Tài khoản dự phòng"
            hideLabel
            value={spare?.id || ""}
            disabled={busy === "spare"}
            options={[
              { value: "", label: "Không dùng", hint: "Hub dừng lại và báo cho bạn" },
              ...spares.map((p) => ({
                value: p.id,
                label: p.name,
                icon: <Mark id={p.agent} />,
                disabled: !fits(main, p),
                hint: fits(main, p)
                  ? title[p.agent] + ", tính phí theo lượt"
                  : title[p.agent] + " không thay được cho " + title[main.agent] + ". Đặt một tài khoản Codex làm chính trước.",
              })),
            ]}
            onChange={(id) => void act("spare", () => send(main, spares.find((p) => p.id === id)))}
          />
        </Group>
      )}

      {connecting && <Connect vps={vps} start={connecting} close={() => connect(undefined)} />}
      {renaming && (
        <NameDialog title="Đổi tên tài khoản" action="Lưu tên" p={renaming} vps={vps} close={() => rename(undefined)} />
      )}
    </>
  );
}

// What is left, and how this project uses the account.
function Use({ p, note, project, change }: {
  p: Profile;
  note?: string;
  project: string;
  change: (p: Profile, next: Partial<Profile>, values: object) => void;
}) {
  const on = p.enabled !== false,
    limits = known(p);
  return (
    <div className="accountMore">
      {on && !paid(p) && !!limits.length && (
        <div className="twoColumns">
          {limits.map((l) => {
            const now = gauge(l);
            return <Meter key={l.name} label={l.name} value={now.value} text={now.text} tone={now.tone} />;
          })}
        </div>
      )}
      {on && !paid(p) && (!limits.length || Date.now() - (p.checked || 0) > 900000) && (
        <small>{limits.length ? "Số liệu lúc " + clock(p.checked || 0) + "." : note || "Đang xem hạn mức…"}</small>
      )}
      <div className="twoColumns">
        <Switch
          checked={on}
          label="Dùng trong dự án này"
          onChange={(enabled) => change(p, { enabled }, { actionType: "toggle", enabled })}
        />
        {on && (
          <Select
            label={"Model của " + p.name + " trong " + project}
            hideLabel
            value={p.model || ""}
            options={modelOptions(p.agent, "Model theo dự án", "Như lựa chọn ở nút model cạnh ô nhắn tin")}
            onChange={(model) => change(p, { model }, { actionType: "model", model })}
          />
        )}
      </div>
    </div>
  );
}

// useVps asks again by itself after a few seconds.
export const Lost = ({ error }: { error?: string }) => (
  <Empty icon={<CloudOff />} title="Chưa kết nối được VPS">
    <span>{error || (hosted ? "Cuộc trò chuyện và ghi nhớ vẫn còn." : "Trò chuyện và tệp trên máy này vẫn dùng được.")}</span>
    <span>Hub tự thử lại sau vài giây.</span>
  </Empty>
);
