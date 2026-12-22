// The AI accounts on the VPS: who may work here, what is left, who steps in.
import { useEffect, useState } from "react";
import { CloudOff, Ellipsis, ExternalLink, KeyRound, LogIn, Pencil, Plus, Star, Trash2, UserRound } from "lucide-react";
import { backups, condition, gauge, known, low, paid, providers, usable } from "./account-words";
import { AgentName } from "./agent-tags";
import { clock } from "./hub";
import { Mark, title } from "./marks";
import { ModelChoice, modelOptions } from "./models";
import type { Room } from "./room-state";
import { Connect, NameDialog, tokenPage, type Start } from "./settings-connect";
import { Group, Line, Lines } from "./settings-parts";
import { openWeb } from "./this-pc";
import { hosted } from "./transport";
import { Badge, Button, Empty, Menu, Meter, Notice, Select, Switch, Waiting, ask } from "./ui";
import { useAct, type Profile, type VpsState } from "./vps";

export function Accounts({ room, vps, detail, go }: { room: Room; vps: VpsState; detail: string; go: (at: string) => void }) {
  const { data, error, load, ask: call } = vps;
  const { busy, error: failed, fail, act } = useAct(vps);
  const [connecting, connect] = useState<Start>(),
    [renaming, rename] = useState<Profile>(),
    [notes, note] = useState<Record<string, string>>({});
  // A link can open the guide.
  useEffect(() => {
    if (detail) connect({});
  }, [detail]);
  // The Hub asks the providers again when its numbers are older than a minute and a half.
  useEffect(() => {
    let timer = 0,
      alive = true;
    const look = async () => {
      let more = false;
      if (!document.hidden)
        try {
          const v = await call("cloudQuotas");
          more = v.refreshing;
          if (alive) note(Object.fromEntries(v.agents.map((a: { profileId: string; message: string }) => [a.profileId, a.message])));
          if (alive) await load();
        } catch {}
      if (alive) timer = window.setTimeout(look, more ? 2500 : 60000);
    };
    void look();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [call, load]);

  if (!data) return error ? <Lost error={error} /> : <Waiting lines={6} />;
  if (data.offline) return <Lost />;
  const list = providers.flatMap((agent) => data.profiles.filter((p) => p.agent === agent));
  const spare = backups(data);
  const add = (
    <Button kind="primary" icon={<Plus />} onClick={() => connect({})}>
      Kết nối tài khoản
    </Button>
  );
  async function remove(p: Profile) {
    const yes = await ask({
      title: "Gỡ " + p.name + " khỏi VPS?",
      text: (
        <>
          {p.method === "token" ? (
            <>
              Token trên VPS bị xóa. Muốn vô hiệu hóa hẳn, hãy thu hồi nó ở{" "}
              <a href={tokenPage} target="_blank" rel="noopener noreferrer">
                trang Access tokens
              </a>
              .
            </>
          ) : paid(p)
            ? "Khóa trên VPS bị xóa. Khóa vẫn dùng được ở nơi khác cho đến khi bạn xóa nó ở trang của nhà cung cấp."
            : "Phiên đăng nhập trên VPS bị xóa."}{" "}
          Mọi dự án thôi dùng tài khoản này. Cuộc trò chuyện và ghi nhớ vẫn còn.
        </>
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

  return (
    <>
      <Group
        title="Tài khoản AI"
        hint={
          list.length ? (
            <>
              Dùng chung cho mọi dự án. Công tắc và model bên dưới chỉ áp dụng cho <b>{room.project}</b>.
            </>
          ) : undefined
        }
        action={!!list.length && add}
      >
        {failed && (
          <Notice tone="bad" close={() => fail("")}>
            {failed}
          </Notice>
        )}
        {list.length ? (
          <Lines label="Tài khoản AI">
            {list.map((p) => {
              const now = condition(p);
              const twins = list.filter((x) => x.agent === p.agent && usable(x));
              const main = data.routes[p.agent]?.primary === p.id;
              return (
                <Line
                  key={p.id}
                  icon={<Mark id={p.agent} />}
                  title={<AgentName name={p.name} />}
                  badge={
                    <>
                      {twins.length > 1 && main && <Badge>Tài khoản chính</Badge>}
                      {!now.tone && low(p) && <Badge tone="warn">Sắp hết</Badge>}
                    </>
                  }
                  hint={title[p.agent] + " · " + now.text}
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
                  {now.fix === "token" && hosted && (
                    <Button size="s" icon={<KeyRound />} onClick={() => connect({ id: p.id, token: true })}>
                      Thay token
                    </Button>
                  )}
                  {now.fix === "token" && !hosted && (
                    <Button size="s" icon={<ExternalLink />} onClick={() => openWeb("#settings/accounts")}>
                      Thay trên web
                    </Button>
                  )}
                  <Menu
                    label={"Tùy chọn cho " + p.name}
                    disabled={busy === p.id}
                    items={[
                      { label: "Đổi tên", icon: <Pencil />, run: () => rename(p) },
                      twins.length > 1 &&
                        !main &&
                        usable(p) && {
                          label: "Đặt làm tài khoản chính",
                          hint: "Được chọn trước khi bạn không gọi tên ai",
                          icon: <Star />,
                          run: () =>
                            void act(p.id, () =>
                              call("route", {
                                agent: p.agent,
                                primary: p.id,
                                backup: spare.routesFor(spare.chosen).find((r) => r.agent === p.agent)?.backup || "",
                              }),
                            ),
                        },
                      hosted &&
                        p.method === "token" &&
                        !now.fix && {
                          label: "Thay token",
                          icon: <KeyRound />,
                          run: () => connect({ id: p.id, token: true }),
                        },
                      { label: "Gỡ khỏi VPS", icon: <Trash2 />, danger: true, apart: true, run: () => void remove(p) },
                    ]}
                  >
                    <Ellipsis />
                  </Menu>
                </Line>
              );
            })}
          </Lines>
        ) : (
          <Empty icon={<UserRound />} title="Chưa có tài khoản AI nào">
            <span>Kết nối tài khoản ChatGPT hoặc Google của bạn để AI làm việc trên VPS.</span>
            {add}
          </Empty>
        )}
      </Group>

      {!!spare.list.length && (
        <Group
          title="Dự phòng khi hết hạn mức"
          hint="Tính phí theo lượt. Chỉ dùng khi các tài khoản khác đã hết và bạn không gọi tên ai."
        >
          <Select
            label="Tài khoản dự phòng"
            hideLabel
            value={spare.chosen}
            disabled={busy === "spare"}
            options={[
              { value: "", label: "Không dùng", hint: "Hub dừng lại và báo cho bạn" },
              ...spare.list.map(({ p, agents }) => ({
                value: p.id,
                label: p.name,
                icon: <Mark id={p.agent} />,
                hint:
                  title[p.agent] +
                  ", tính phí theo lượt" +
                  (agents.length < spare.everyone ? ". Chỉ thay cho " + agents.map((a) => title[a]).join(", ") : ""),
              })),
            ]}
            onChange={(id) =>
              void act("spare", async () => {
                for (const r of spare.routesFor(id)) await call("route", r);
              })
            }
          />
        </Group>
      )}

      {!!list.length && (
        <Group title="Model và mức suy luận" hint="Dùng khi tài khoản để “Model tự động”.">
          <div className="modelBox">
            <ModelChoice key={room.project} room={room} />
          </div>
        </Group>
      )}

      {connecting && (
        <Connect
          vps={vps}
          start={connecting}
          close={() => {
            connect(undefined);
            if (detail) go("accounts");
          }}
        />
      )}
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
        <small>{limits.length ? "Số liệu lúc " + clock(p.checked || 0) + "." : note || "Chưa có số liệu hạn mức"}</small>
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
            options={modelOptions(p.agent, "Model tự động", "Người phụ trách chọn, hoặc theo mặc định bên dưới")}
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
    <span>{error || "Trò chuyện và tệp trên máy này vẫn dùng được."}</span>
    <span>Hub tự thử lại sau vài giây.</span>
  </Empty>
);
