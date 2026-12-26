// The first page of the Windows program: is this PC in sync, and what waits here.
import logo from "../public/hub.svg?inline";
import { useCallback, useState } from "react";
import { ExternalLink, MessagesSquare, Settings2, ShieldCheck, Unplug } from "lucide-react";
import { clock, type Approval, type Me, type View } from "./hub";
import { title } from "./marks";
import type { Room } from "./room-state";
import { Line } from "./settings-parts";
import { WorkFolder } from "./settings-memory";
import { FolderCard, Problem, SyncFolder } from "./settings-sync";
import { pause, programs, resume } from "./sources";
import { decisions } from "./sync-words";
import { hub, openWeb, usePc, usePolled, useSync, type Pc, type Sync } from "./this-pc";
import { Button, IconButton, Notice, Switch, Waiting, toast } from "./ui";
import "./local.css";

export function Home({ room, me, go }: { room: Room; me?: Me; go: (hash: string) => void }) {
  const sync = useSync(room.project),
    pc = usePc(room.project),
    { data, error, load } = sync;
  const root = data?.local.root,
    memoryOnly = !!data?.local.memoryOnly,
    asked = room.data?.remoteRequests || [];
  // Only one thing on this page is the next thing to do.
  const need = root && decisions(root),
    calm = memoryOnly ||
      !!root?.folder && !root.issue && !need!.missing.length && !need!.choose.length && !need!.held.length && root.projects.some((p) => p.mirror);
  return (
    <main className="home">
      <div>
        <header>
          <img src={logo} alt="" />
          <div>
            <b>Hub Windows</b>
            <small>{[data?.local.name, me?.email].filter(Boolean).join(" · ")}</small>
          </div>
          <IconButton label="Cài đặt" onClick={() => go("#settings")}>
            <Settings2 />
          </IconButton>
        </header>
        <h1>{memoryOnly ? "Trò chuyện với AI trên máy này" : "Đồng bộ máy này"}</h1>
        {asked.map((r) => (
          <Request key={r.id} r={r} from={data?.devices.find((d) => d.id === r.from)?.name} />
        ))}
        <Problem room={room} />
        {!data ? (
          error ? (
            <Notice tone="bad" action={<Button size="s" onClick={() => void load()}>Thử lại</Button>}>
              {error}
            </Notice>
          ) : (
            <Waiting lines={4} />
          )
        ) : !root ? null : !root.folder ? (
          <section className="homeCard">
            {root.issue && <Notice tone="warn">{root.issue}</Notice>}
            <SyncFolder sync={sync} root={root} />
          </section>
        ) : memoryOnly ? (
          <WorkFolder sync={sync} root={root} />
        ) : (
          <FolderCard sync={sync} data={data} root={root} main={asked.length ? "none" : "choice"} />
        )}
        <Button wide kind={calm && !asked.length ? "primary" : "plain"} icon={<MessagesSquare />} onClick={() => go("#work")}>
          {memoryOnly ? "Mở phòng trò chuyện" : "Trò chuyện với AI trên máy này"}
        </Button>
        {data && root && (
          <ul className="lines" aria-label="Trên máy này">
            <Share sync={sync} />
            <Meaning sync={sync} />
            <Talks pc={pc} go={go} memoryOnly={memoryOnly} />
            {!memoryOnly && <Work sync={sync} pc={pc} go={go} />}
          </ul>
        )}
        {data?.local.update &&
          (data.local.update.issue ? (
            <Notice tone="warn">{data.local.update.issue}</Notice>
          ) : (
            <small className="faint">Hub tự cập nhật. Đang dùng bản {data.local.update.version && data.local.update.version+" · "}{new Date(data.local.update.at).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })}.</small>
          ))}
        <footer className="acts">
          <Button kind="quiet" icon={<ExternalLink />} onClick={() => openWeb()}>
            Mở Finora trên web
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
// Lets the AI programs that are opened directly in a project folder read the
// shared memory. It lies there as plain text, so the owner says yes on each PC.
function Share({ sync }: { sync: Sync }) {
  const { data, busy, act, call } = sync,
    { share, root } = data!.local;
  // Without a sync folder there is nothing to open an AI in.
  if (!share || (!share.on && (!root?.folder || root.issue))) return null;
  const names = joined((share.programs.length ? share.programs : programs).map((id) => title[id]));
  return (
    <li className="line">
      <Switch
        checked={share.on}
        disabled={!!busy}
        onChange={(on) =>
          void act(
            "share",
            () => call("share", { on }),
            on ? "AI mở trong thư mục dự án sẽ đọc bộ nhớ chung." : "Đã gỡ bộ nhớ chung khỏi các thư mục dự án.",
          )
        }
        label="Cho AI mở trực tiếp đọc bộ nhớ chung"
        hint={
          !share.on
            ? "Khi bạn mở " + names + " trong thư mục dự án, AI đọc được ghi nhớ và các cuộc trò chuyện của dự án đó. Nội dung nằm dạng chữ thường trên máy này."
            : share.issue ||
              (share.programs.length
                ? "Mở " + names + " trong thư mục dự án nào thì AI đọc bộ nhớ của dự án đó."
                : "Máy này chưa có Codex, Claude Code hoặc Antigravity.")
        }
      />
    </li>
  );
}
// The search by meaning runs on this PC alone, so each one needs it once.
function Meaning({ sync }: { sync: Sync }) {
  const { data, busy, act, call } = sync,
    m = data!.local.meaning;
  if (!m) return null;
  const good = "AI tìm được điều đã ghi, cả khi bạn hỏi bằng từ khác. ";
  return (
    <li className="line">
      <Switch
        checked={m.state !== "off"}
        disabled={!!busy}
        onChange={(on) =>
          void act("meaning", () => call("meaning", { on }), on ? "Hub đang chuẩn bị bộ tìm kiếm." : "Đã tắt và xóa bộ tìm kiếm khỏi máy này. Bộ nhớ vẫn còn đủ.")
        }
        label="Tìm bộ nhớ theo ý nghĩa"
        hint={
          m.state === "off"
            ? good + "Cần tải khoảng 145 MB, một lần cho máy này."
            : m.state === "missing"
              ? good + "Hub sắp tự tải khoảng 145 MB, một lần cho máy này."
              : m.state === "downloading"
                ? "Đang tải " + Math.min(145, Math.round((m.downloaded || 0) / 1e6)) + " / 145 MB. Bạn cứ làm việc bình thường."
                : m.state === "loading"
                  ? "Đang chuẩn bị bộ tìm kiếm."
                  : m.state === "error"
                    ? (m.issue || "Bộ tìm kiếm chưa chạy được.") + " Hub sẽ tự thử lại. Trong lúc đó AI vẫn tìm theo từ."
                    : m.working && m.indexed < m.total
                      ? "Đang đọc bộ nhớ: " + m.indexed + " / " + m.total + "."
                      : good + "Chạy ngay trên máy này, không gửi gì đi đâu."
        }
      />
    </li>
  );
}
// Copies new messages of the AI programs on this PC into the shared history.
function Talks({ pc, go, memoryOnly }: { pc: Pc; go: (hash: string) => void; memoryOnly: boolean }) {
  const { data, busy, act, ask } = pc;
  const all = data?.sources.filter((s) => programs.includes(s.id)) || [],
    on = all.filter((s) => s.enabled);
  // One that is turned on again goes on where it was.
  const places = [...new Set((on.length ? on : all).map((s) => s.project || "Cá nhân"))];
  // What else there is: held in no project, or started by another program.
  const rest = all.some((s) => s.wide) ? "Phiên ngoài các thư mục đó vào " + joined(places) + "." : "Phiên tự động và phiên ngoài dự án không được lưu.";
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
            ? "Đang lưu " + joined(on.map((s) => title[s.id])) + " khi bạn mở trong thư mục dự án. " + rest
            : "Chép tin mới của " + joined(programs.map((id) => title[id])) + " khi bạn mở trong thư mục dự án, để mọi AI dùng lại được. " + (memoryOnly ? "Các máy khác nhận bản tóm tắt. " : "") + rest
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
function Work({ sync, pc, go }: { sync: Sync; pc: Pc; go: (hash: string) => void }) {
  const { data, busy, act, call } = sync,
    { local, devices } = data!,
    root = local.root!;
  const here = root.projects.filter((p) => p.folder),
    // This PC knows it without the network.
    count = local.allowed ?? devices.find((d) => d.id === local.device)?.projects.length ?? 0,
    // The open project may be new and not allowed yet while others are.
    on = (!!local.folder && local.allow) || count > 0,
    // Without a project folder there is nothing an AI could read.
    ready = !root.issue && !!here.length,
    // Nobody here could answer.
    nobody = ready && pc.data?.programs?.length === 0,
    why = nobody
      ? "Máy này chưa có AI nào. Cài một AI trước."
      : ready
        ? ""
        : root.issue
          ? "Chọn lại thư mục đồng bộ trước."
          : root.folder
            ? "Chưa có dự án nào trên máy này."
            : "Chọn thư mục đồng bộ trước.",
    some = !why && count > 0 && count < here.length;
  const tools = nobody && (
    <Button size="s" onClick={() => go("#settings/tools")}>
      Mở Công cụ AI
    </Button>
  );
  const turn = (allow: boolean) =>
    void act(
      "work",
      async () => {
        for (const p of here) await call("configure", { project: p.name, allow, folder: p.folder });
      },
      allow ? "Máy này nhận việc từ web." : "Máy này không nhận việc từ web nữa.",
    );
  // A switch that cannot be used helps nobody. The row says what is missing instead.
  if (why && !on)
    return (
      <Line title="Nhận việc từ web" hint={why}>
        {tools}
      </Line>
    );
  return (
    <li className="line">
      <Switch
        checked={on}
        disabled={!!busy}
        onChange={turn}
        label="Nhận việc từ web"
        hint={
          why ||
          (some
            ? "Đang nhận cho " + count + " trong " + here.length + " dự án."
            : on
              ? "Trên web, mở Cài đặt, mục Dự án & tệp, rồi chọn máy này ở phần Nơi AI làm việc."
              : "AI trên máy này đọc thư mục dự án để trả lời câu hỏi bạn gửi từ web. AI không sửa tệp.")
        }
      />
      {tools ||
        (some && (
          <Button size="s" busy={busy === "work"} disabled={!!busy} onClick={() => turn(true)}>
            Bật cho cả {here.length} dự án
          </Button>
        ))}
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
