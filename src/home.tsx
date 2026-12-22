// The first page of the Windows program: is this PC in sync, and what waits here.
import { useCallback, useState } from "react";
import { ExternalLink, FolderOpen, FolderSync, MessagesSquare, RefreshCw, Settings2, ShieldCheck, Unplug } from "lucide-react";
import { clock, type Approval, type Me, type View } from "./hub";
import { title } from "./marks";
import type { Room } from "./room-state";
import { Line, Lines } from "./settings-parts";
import { FirstFolder, State, syncNow } from "./settings-sync";
import { pause, programs, resume } from "./sources";
import { decisions, overall } from "./sync-words";
import { hub, openWeb, usePc, usePolled, useSync, type Pc, type Sync } from "./this-pc";
import { Button, IconButton, Notice, Switch, Waiting, toast } from "./ui";
import "./local.css";

export function Home({ room, me, go }: { room: Room; me?: Me; go: (hash: string) => void }) {
  const sync = useSync(room.project),
    pc = usePc(room.project),
    { data, error, busy, act, call, load } = sync;
  const root = data?.local.root,
    offline = !!data?.offline,
    asked = room.data?.remoteRequests || [];
  const need = root && decisions(root),
    urgent = !!need && need.missing.length + need.choose.length + need.held.length > 0,
    stuck = !!root?.folder && !offline && (urgent || !!root.issue);
  return (
    <main className="home">
      <div>
        <header>
          <img src="/hub.svg" alt="" />
          <div>
            <b>Hub Windows</b>
            <small>{[data?.local.name, me?.email].filter(Boolean).join(" · ")}</small>
          </div>
          <IconButton label="Cài đặt" onClick={() => go("#settings")}>
            <Settings2 />
          </IconButton>
        </header>
        <h1>Đồng bộ máy này</h1>
        {asked.map((r) => (
          <Request key={r.id} r={r} from={data?.devices.find((d) => d.id === r.from)?.name} />
        ))}
        {!data ? (
          error ? (
            <Notice tone="bad" action={<Button size="s" onClick={() => void load()}>Thử lại</Button>}>
              {error}
            </Notice>
          ) : (
            <Waiting lines={4} />
          )
        ) : !root?.folder ? (
          root && (
            <section className="homeCard">
              {root.issue && <Notice tone="warn">{root.issue}</Notice>}
              <FirstFolder sync={sync} root={root} />
            </section>
          )
        ) : (
          <Lines label="Đồng bộ máy này">
            <li className="line">
              <State say={overall(root, offline)}>
                {stuck ? (
                  <Button kind="primary" onClick={() => go("#settings/sync")}>
                    {root.issue ? "Chọn lại thư mục" : "Xem và chọn"}
                  </Button>
                ) : (
                  <Button icon={<RefreshCw />} busy={busy === "now"} disabled={offline || !!busy} onClick={() => void syncNow(sync)}>
                    Đồng bộ ngay
                  </Button>
                )}
              </State>
            </li>
            <Line icon={<FolderSync />} title="Thư mục đồng bộ" hint={<span className="filePath">{root.folder}</span>}>
              {!root.issue && (
                <Button size="s" icon={<FolderOpen />} disabled={!!busy} onClick={() => void act("open", () => call("rootOpen"))}>
                  Mở
                </Button>
              )}
            </Line>
          </Lines>
        )}
        <Button wide kind={root?.folder && !stuck && !asked.length ? "primary" : "plain"} icon={<ExternalLink />} onClick={() => openWeb()}>
          Mở Finora trên web
        </Button>
        {data && root && (
          <ul className="lines" aria-label="Trên máy này">
            <Talks pc={pc} go={go} />
            <Work sync={sync} />
          </ul>
        )}
        <footer className="acts">
          <Button kind="quiet" icon={<MessagesSquare />} onClick={() => go("#work")}>
            Trò chuyện với AI trên máy này
          </Button>
          {me && (
            <Button kind="quiet" icon={<Unplug />} onClick={me.out.run}>
              {me.out.label}
            </Button>
          )}
        </footer>
      </div>
    </main>
  );
}
const joined = (list: string[]) => list.join(", ").replace(/, ([^,]*)$/, " và $1");
// Copies new messages of the AI programs on this PC into the shared history.
function Talks({ pc, go }: { pc: Pc; go: (hash: string) => void }) {
  const { data, busy, act, ask } = pc;
  const all = data?.sources.filter((s) => programs.includes(s.id)) || [],
    on = all.filter((s) => s.enabled);
  const places = [...new Set(on.map((s) => s.project))];
  const turn = (next: boolean) =>
    void act(
      "talks",
      async () => {
        for (const s of next ? all.filter((s) => !s.enabled) : on)
          if (!next) await pause(pc, s);
          else if (s.project) await resume(pc, s);
          else await ask("watch", { project: "Cá nhân", id: s.id, mode: "new", alias: "Chính" });
      },
      next ? "Đang lưu tin mới từ các ứng dụng AI trên máy này." : "Đã dừng lưu. Những gì đã lưu vẫn còn.",
    );
  return (
    <li className="line">
      <Switch
        checked={on.length > 0}
        disabled={!data || !!busy}
        onChange={turn}
        label="Lưu hội thoại trên máy này"
        hint={
          on.length
            ? "Đang lưu " + joined(on.map((s) => title[s.id])) + " vào " + joined(places as string[]) + "."
            : "Chép tin mới của " + joined(programs.map((id) => title[id])) + " vào dự án Cá nhân, để mọi AI dùng lại được."
        }
      />
      {on.length > 0 && (
        <Button size="s" onClick={() => go("#settings/sources")}>
          Chọn ứng dụng và nơi lưu
        </Button>
      )}
    </li>
  );
}
// Off until the owner says yes here. The website cannot turn it on.
function Work({ sync }: { sync: Sync }) {
  const { data, busy, act, call } = sync,
    { local, devices } = data!;
  const here = local.root!.projects.filter((p) => p.folder),
    count = devices.find((d) => d.id === local.device)?.projects.length || 0,
    // The open project may be new and not allowed yet while others are.
    on = (!!local.folder && local.allow) || count > 0;
  const turn = (allow: boolean) =>
    void act(
      "work",
      async () => {
        for (const p of here) await call("configure", { project: p.name, allow, folder: p.folder });
      },
      allow ? "Máy này nhận việc từ web." : "Máy này không nhận việc từ web nữa.",
    );
  return (
    <li className="line">
      <Switch
        checked={on}
        disabled={!!busy || !here.length}
        onChange={turn}
        label="Nhận việc từ web"
        hint={
          here.length
            ? "Từ web, bạn giao được việc cho AI trên máy này. Trước khi sửa tệp hoặc chạy kiểm thử, Hub hỏi bạn ở trang này."
            : "Chọn thư mục đồng bộ trước."
        }
      />
      {on && count > 0 && count < here.length && (
        <Button size="s" busy={busy === "work"} disabled={!!busy} onClick={() => turn(true)}>
          Đang nhận cho {count} dự án, bật cả {here.length}
        </Button>
      )}
    </li>
  );
}
type Asked = { id: string; project: string; from: string };
// Work that was sent here waits for a yes on this very PC.
function Request({ r, from }: { r: Asked; from?: string }) {
  const [busy, wait] = useState(""),
    [error, fail] = useState("");
  const { data } = usePolled(
    useCallback(async () => {
      const v: View = await hub("view", { project: r.project, task: r.id });
      return {
        need: (v.approval || v.running?.approval) as Approval | undefined,
        text: v.rows.findLast((e) => e.type === "user")?.text || "",
      };
    }, [r.id, r.project]),
  );
  const need = data?.need;
  if (!need) return null;
  async function answer(yes: boolean) {
    wait(yes ? "yes" : "no");
    fail("");
    try {
      const at = { project: r.project, task: r.id };
      await (yes ? hub("grant", { ...at, id: need!.id, confirmed: true }) : hub("stop", at));
      toast(yes ? "Đã duyệt. AI đang làm trên máy này." : "Đã từ chối. Không có gì thay đổi trên máy này.", yes ? "good" : "info");
    } catch (e) {
      fail((e as Error).message);
      wait("");
    }
  }
  return (
    <section className="approve" aria-label="Cần bạn duyệt">
      <header>
        <ShieldCheck aria-hidden="true" />
        <div>
          <h2>Cho AI làm việc này trên máy?</h2>
          <p>
            {from ? "Từ " + from : "Từ Finora trên web"}, dự án {r.project}
          </p>
        </div>
      </header>
      <div className="approveBody">
        <blockquote tabIndex={0}>{data.text}</blockquote>
        <ul>
          {need.write && (
            <li>
              {need.paths?.length ? "Sửa " + need.paths.length + " tệp trong " : "Codex được tạo, sửa và xóa tệp trong "}
              <span className="filePath">{need.folder}</span>
              {!!need.paths?.length && (
                <ul className="fileList">
                  {need.paths.map((path) => (
                    <li key={path}>{path}</li>
                  ))}
                </ul>
              )}
            </li>
          )}
          {need.test && (
            <li>
              Chạy lệnh <span className="filePath">node --test</span> trong{" "}
              {need.write ? "thư mục đó" : <span className="filePath">{need.folder}</span>}
            </li>
          )}
        </ul>
        {error && <Notice tone="bad">{error}</Notice>}
      </div>
      <footer>
        <span className="faint">{need.until ? "Hết hạn lúc " + clock(need.until) + "." : "Tự hết hạn sau 5 phút."}</span>
        <Button busy={busy === "no"} disabled={!!busy} onClick={() => void answer(false)}>
          Không làm
        </Button>
        <Button kind="primary" busy={busy === "yes"} disabled={!!busy} onClick={() => void answer(true)}>
          Duyệt
        </Button>
      </footer>
    </section>
  );
}
