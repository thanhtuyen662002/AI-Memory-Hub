// How the VPS is doing, and the AI programs it runs.
import { useEffect, useState } from "react";
import { Server as ServerIcon } from "lucide-react";
import type { Me } from "./hub";
import { Mark, title } from "./marks";
import { Lost } from "./settings-accounts";
import { Group, Line, Lines } from "./settings-parts";
import { usePolled } from "./this-pc";
import { hosted, remote } from "./transport";
import { Button, Meter, Notice, Waiting } from "./ui";
import { installed, installing, said, useAct, weight, type Vps, type VpsState } from "./vps";

type State = { ram: number; available: number; disk: number; free: number; uptime: number };
async function state(): Promise<State> {
  const v = hosted
    ? await remote("infra").catch((e) => {
        throw Error(said(e));
      })
    : await fetch("/api/status")
        .then((r) => r.json())
        .catch(() => ({}));
  if (!v.server) throw Error("Máy chủ chưa trả lời.");
  return v.server;
}
function running(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  return hours >= 24
    ? Math.floor(hours / 24) + " ngày" + (hours % 24 ? " " + (hours % 24) + " giờ" : "")
    : hours
      ? hours + " giờ"
      : Math.max(1, Math.floor(seconds / 60)) + " phút";
}

export function Server({ vps, me, go, memoryOnly }: { vps: VpsState; me?: Me; go: (at: string) => void; memoryOnly?: boolean }) {
  const { data: s, error } = usePolled(state, 15000);
  const { data, error: lost } = vps;
  return (
    <>
      <Group title="VPS">{s ? <Health s={s} memoryOnly={memoryOnly} /> : error ? <Lost error={error} /> : <Waiting />}</Group>
      {memoryOnly ? null : data && !data.offline ? (
        <>
          {lost && <Notice tone="warn">{lost}</Notice>}
          <Programs vps={vps} data={data} me={me} go={go} />
        </>
      ) : data || lost ? (
        <Group title="Phần mềm AI">
          <Notice tone="warn">Phần chạy AI chưa trả lời. Hub tự thử lại sau vài giây.</Notice>
        </Group>
      ) : (
        <Waiting lines={4} />
      )}
    </>
  );
}
function Health({ s, memoryOnly }: { s: State; memoryOnly?: boolean }) {
  const memory = (100 * s.available) / s.ram,
    disk = (100 * s.free) / s.disk;
  const [text, advice] =
    disk <= 10
      ? ["Sắp hết chỗ trên ổ đĩa", memoryOnly ? "Dọn bớt chỗ trên VPS, nếu không ghi nhớ mới có thể không lưu được." : "Xóa bớt tệp và cuộc trò chuyện cũ, nếu không việc mới có thể không lưu được."]
      : memory <= 10
        ? ["Sắp hết bộ nhớ", memoryOnly ? "Trang có thể mở chậm." : "Việc mới có thể chậm. Đợi các lượt đang chạy xong rồi giao tiếp."]
        : ["Đang chạy bình thường", ""];
  return (
    <Lines label="VPS">
      <Line
        icon={<ServerIcon />}
        title={text}
        hint={advice || "Chạy liên tục " + running(s.uptime)}
        tone={advice ? "warn" : undefined}
        below={
          <div className="twoColumns">
            <Meter
              label="Bộ nhớ"
              value={memory}
              tone={memory <= 10 ? "warn" : undefined}
              text={"còn " + weight(s.available) + " trên " + weight(s.ram)}
            />
            <Meter
              label="Ổ đĩa"
              value={disk}
              tone={disk <= 10 ? "warn" : undefined}
              text={"còn " + weight(s.free) + " trên " + weight(s.disk)}
            />
          </div>
        }
      />
    </Lines>
  );
}

function Programs({ vps, data, me, go }: { vps: VpsState; data: Vps; me?: Me; go: (at: string) => void }) {
  const { ask, load } = vps,
    { busy, error, fail, act } = useAct(vps);
  const [looked, look] = useState(false);
  // Their makers name the newest version. Asked once per visit.
  useEffect(() => {
    void ask("versions")
      .then(load)
      .catch(() => {})
      .then(() => look(true));
  }, [ask, load]);
  const working = data.cli.some((c) => c.message === installing);
  const manager = me?.parts?.some((s) => s.value === "members");
  return (
    <Group
      title="Phần mềm AI trên VPS"
      hint={
        data.admin
          ? "Hub kiểm tra bản mới rồi mới thay bản cũ."
          : manager
            ? "Bật xác minh hai bước trong mục Bảo mật để cập nhật từ đây."
            : "Quản trị viên cập nhật các phần mềm này trên web."
      }
      action={
        manager && !data.admin && <Button onClick={() => go("security")}>Mở Bảo mật</Button>
      }
    >
      {error && (
        <Notice tone="bad" close={() => fail("")}>
          {error}
        </Notice>
      )}
      <Lines label="Phần mềm AI trên VPS">
        {data.cli.map((c) => {
          const newer = !!c.latest && c.latest !== c.current,
            busyNow = c.message === installing,
            failed = newer && !!c.message && !busyNow && c.message !== installed;
          return (
            <Line
              key={c.id}
              icon={<Mark id={c.id} />}
              title={title[c.id]}
              hint={
                busyNow
                  ? "Đang cài bản " + c.latest + "…"
                  : failed
                    ? c.message
                    : (c.current ? "Bản " + c.current : "Chưa cài") +
                      (newer ? ", có bản mới " + c.latest : c.latest ? ", mới nhất" : looked ? "" : ", đang xem có bản mới không…")
              }
              tone={failed ? "warn" : undefined}
            >
              {newer && data.admin && (
                <Button
                  size="s"
                  busy={busyNow || busy === c.id}
                  disabled={working || !!busy}
                  onClick={() => void act(c.id, () => ask("upgrade", { agent: c.id, version: c.latest }))}
                >
                  {c.current ? "Cập nhật" : "Cài"}
                </Button>
              )}
            </Line>
          );
        })}
      </Lines>
    </Group>
  );
}
