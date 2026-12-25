// Conversations with other AI programs on this PC, copied into a project.
import { useState } from "react";
import { Check as Tick, CloudUpload, Globe2, Settings2, UserRound } from "lucide-react";
import { Rename } from "./local-dialogs";
import { Mark, title } from "./marks";
import type { Room } from "./room-state";
import { Group, Line, Lines } from "./settings-parts";
import { moment } from "./sync-words";
import { hub, usePc, type Pc, type Source } from "./this-pc";
import { Button, CopyBox, Dialog, Fold, IconButton, Input, Notice, Segmented, Select, Switch, Waiting, toast, type Tone } from "./ui";

// Programs that keep their conversations in files on this PC.
export const programs = ["codex", "claudecode", "antigravity"];
const sites = ["openai", "claude", "gemini"];
// The Hub can also read what these show in their Windows window.
const windows = ["openai", "claude"];
const called = (id: string) => (id === "claude" ? "Claude" : title[id]);
const count = (n: number) => n.toLocaleString("vi-VN");

// Goes on where it stopped, when it has been used before.
export const resume = (pc: Pc, s: Source) => pc.ask("watch", { project: s.project, id: s.id, mode: "resume" });
export const pause = (pc: Pc, s: Source) => pc.ask("watch", { id: s.id, mode: "off" });

function told(s: Source): { text: string; tone?: Tone } {
  if (s.enabled) {
    if (s.busy) return { text: "Đang đọc " + count(s.processed) + "/" + count(s.files || 0) + " tệp…" };
    if (s.issue) return { text: s.issue, tone: "warn" };
    // A site only sends what the extension reads, so the last time matters there.
    const last = sites.includes(s.id)
      ? s.webAt
        ? ", nhận từ trang web " + moment(s.webAt)
        : ""
      : s.checked
        ? ", xem lại " + moment(s.checked)
        : "";
    return { text: (s.wide === false && !sites.includes(s.id) ? "Đang lưu · " : "Lưu vào " + s.project + " · ") + count(s.added) + " tin" + last };
  }
  if (s.files === null) return { text: "Không đọc được thư mục của ứng dụng này", tone: "warn" };
  if (s.checked)
    return { text: "Đang tắt" + (s.added ? ". " + count(s.added) + " tin đã lưu vẫn còn trong " + s.project : "") };
  if (sites.includes(s.id)) return { text: "Từ trang web hoặc từ tệp bạn xuất ra" };
  return { text: s.files ? "Có " + count(s.files) + " cuộc trò chuyện trên máy này" : "Chưa thấy cuộc trò chuyện nào trên máy này" };
}

type Asked = { s: Source; window?: boolean };
export function Sources({ room }: { room: Room }) {
  const pc = usePc(room.project),
    { data, error, busy, act, ask } = pc;
  const [asked, start] = useState<Asked>(),
    [adding, add] = useState(false),
    [naming, name] = useState(false);
  if (!data || !room.data) return error ? <Notice tone="bad">{error}</Notice> : <Waiting lines={5} />;
  const { companion, projects, pending, queued, folder, capture, alias } = room.data;
  const waiting = pending + queued,
    own = data.sources.filter((s) => programs.includes(s.id)),
    wide = own.some((s) => s.wide),
    left = own.reduce((n, s) => n + (s.enabled ? s.left || 0 : 0), 0);
  const list = (ids: string[]) => ids.flatMap((id) => data.sources.filter((s) => s.id === id));
  const window = (s: Source, on: boolean) => ask("option", { project: s.project, id: s.id, key: "desktop", on });
  function turn(s: Source, on: boolean, desktop = false) {
    // The window is one of two ways for a site. The other one goes on.
    if (!on && desktop && !companion) void act(s.id, () => window(s, false), "Đã dừng đọc cửa sổ " + called(s.id) + ".");
    else if (!on) void act(s.id, () => pause(pc, s), "Đã dừng lưu " + called(s.id) + ".");
    else if (!s.project || !projects.includes(s.project)) start({ s, window: desktop });
    else
      void act(
        s.id,
        async () => {
          if (!s.enabled) await resume(pc, s);
          if (desktop) await window(s, true);
        },
        desktop ? "Đang đọc cửa sổ " + called(s.id) + "." : "Đang lưu tiếp " + called(s.id) + ".",
      );
  }
  const line = (s: Source) => {
    const say = told(s),
      what = called(s.id);
    return (
      <Line
        key={s.id}
        icon={<Mark id={s.id} />}
        title={what}
        hint={say.text}
        tone={say.tone}
        below={
          // Chosen in an older version. A file dropped on Nhập hội thoại does the same.
          s.enabled &&
          s.downloads && (
            <Switch
              checked
              disabled={!!busy}
              onChange={() =>
                void act(s.id, () => ask("option", { project: s.project, id: s.id, key: "downloads", on: false }), "Đã tắt nhận tệp ZIP.")
              }
              label="Nhận tệp ZIP mới trong thư mục Tải xuống"
              hint={"Tệp bạn xuất từ " + what + " và tải về."}
            />
          )
        }
      >
        {s.enabled && (
          <IconButton label={"Đổi nơi lưu hoặc lấy lịch sử cũ · " + what} disabled={!!busy || s.busy} onClick={() => start({ s })}>
            <Settings2 />
          </IconButton>
        )}
        <Switch
          checked={s.enabled}
          disabled={!!busy || (!s.enabled && s.busy)}
          onChange={(on) => turn(s, on)}
          label={<span className="sr">Lưu hội thoại {what}</span>}
        />
      </Line>
    );
  };
  return (
    <>
      <Group
        title="Ứng dụng trên máy này"
        hint={
          "Hub chép phần chữ của các cuộc trò chuyện, để mọi AI dùng lại được. " +
          (companion ? "Mở AI trong thư mục của dự án nào thì lưu vào dự án đó. " : "Chúng nằm trong dự án bạn chọn. ") +
          (room.data.memoryOnly ? "Nội dung ở lại trên máy này. Các máy khác nhận bản tóm tắt ngắn." : "Nội dung được mã hóa trước khi lên VPS.")
        }
      >
        <Lines label="Ứng dụng trên máy này">
          {list(programs).map(line)}
          {companion && (
            <li className="line">
              <Switch
                checked={wide}
                disabled={!!busy}
                onChange={(on) =>
                  void act(
                    "wide",
                    () => ask("option", { project: room.project, id: programs[0], key: "wide", on }),
                    on ? "Hub lưu mọi cuộc trò chuyện từ bây giờ." : "Hub chỉ lưu cuộc trò chuyện trong thư mục dự án.",
                  )
                }
                label="Lưu cả phiên tự động và phiên ngoài dự án"
                hint={
                  wide
                    ? "Phiên không thuộc thư mục dự án nào thì vào dự án bạn chọn cho từng ứng dụng. Chương trình gọi AI liên tục sẽ làm bộ nhớ đầy nhanh."
                    : "Đang bỏ qua phiên do chương trình khác tự gọi AI và phiên mở ngoài thư mục dự án" + (left ? ". Đã bỏ qua " + count(left) + " phiên." : ".")
                }
              />
            </li>
          )}
          {!!waiting && (
            <Line
              icon={<CloudUpload />}
              title="Chờ gửi lên VPS"
              hint={count(waiting) + " mục đã lưu trên máy này. Hub tự gửi khi có mạng."}
              tone={room.data.online ? undefined : "warn"}
            >
              <Button size="s" busy={busy === "send"} disabled={!!busy} onClick={() => void act("send", () => hub("sync"), "Đã gửi.")}>
                Gửi ngay
              </Button>
            </Line>
          )}
        </Lines>
      </Group>
      {!companion && (
        <Group title="ChatGPT, Claude và Gemini trên web" hint="Hub lưu cuộc trò chuyện bạn đang mở, bằng tiện ích trình duyệt.">
          <Lines label="ChatGPT, Claude và Gemini trên web">
            {list(sites).map(line)}
            <Line icon={<Globe2 />} title="Tiện ích trình duyệt" hint="Cài một lần cho Edge hoặc Chrome.">
              <Button size="s" onClick={() => add(true)}>
                Cài tiện ích
              </Button>
            </Line>
            <Line
              icon={<UserRound />}
              title={"Tên tài khoản khi nhập tệp: " + alias}
              hint={"Hiện cạnh các cuộc trò chuyện bạn nhập vào " + room.project + ". Chỉ cần đổi khi bạn dùng nhiều tài khoản."}
            >
              <Button size="s" onClick={() => name(true)}>
                Đổi tên
              </Button>
            </Line>
          </Lines>
        </Group>
      )}
      <Fold title="Thử nghiệm: đọc cửa sổ ChatGPT và Claude">
        <p className="faint">Hub chép phần chữ đang hiện khi ứng dụng ở phía trước, nên có thể thiếu tin cũ.</p>
        <Lines label="Đọc cửa sổ ChatGPT và Claude">
          {list(windows).map((s) => (
            <Line
              key={s.id}
              icon={<Mark id={s.id} />}
              title={called(s.id)}
              hint={s.desktop ? (companion ? told(s).text + ". " : "") + reading(s) : "Đang tắt"}
            >
              <Switch
                checked={s.desktop}
                disabled={!!busy}
                onChange={(on) => turn(s, on, true)}
                label={<span className="sr">Đọc cửa sổ {called(s.id)}</span>}
              />
            </Line>
          ))}
        </Lines>
      </Fold>
      {asked && <Begin {...asked} room={room} pc={pc} close={() => start(undefined)} />}
      {adding && <Extension pc={pc} path={data.extension} close={() => add(false)} />}
      {naming && (
        <Rename
          title="Tên tài khoản khi nhập tệp"
          label="Tên tài khoản"
          hint="Chỉ để phân biệt các cuộc trò chuyện. AI vẫn dùng tài khoản đang đăng nhập."
          max={50}
          name={alias}
          save={(alias) => hub("bind", { project: room.project, folder, capture, alias })}
          close={() => name(false)}
        />
      )}
    </>
  );
}
const reading = (s: Source) =>
  (s.desktopStatus || "Đang chờ bạn mở cửa sổ") + (s.desktopAt ? ". Nhận lần cuối " + moment(s.desktopAt) : "");

// Where it goes and how far back, asked once.
function Begin({ s, window, room, pc, close }: Asked & { room: Room; pc: Pc; close: () => void }) {
  const projects = room.data?.projects || [room.project],
    what = called(s.id);
  const [project, into] = useState(s.project && projects.includes(s.project) ? s.project : room.project),
    [mode, take] = useState<"new" | "all">("new"),
    [alias, label] = useState(s.alias || "Chính"),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    // Hub Windows takes what belongs to a project, so there is nothing to choose.
    aside = s.wide !== false || sites.includes(s.id);
  async function save() {
    wait(true);
    fail("");
    try {
      // The Hub takes new settings only while it is off.
      if (s.enabled) await pause(pc, s);
      await pc.ask("watch", { project, id: s.id, mode, alias: alias.trim() });
      if (window) await pc.ask("option", { project, id: s.id, key: "desktop", on: true });
      toast("Đang lưu " + what + (aside ? " vào " + project : "") + ".");
      close();
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
    void pc.reload();
  }
  return (
    <Dialog
      title={(s.enabled ? "Đổi cách lưu " : "Lưu hội thoại ") + what}
      close={close}
      locked={busy}
      foot={
        <>
          <Button onClick={close} disabled={busy}>
            Hủy
          </Button>
          <Button kind="primary" busy={busy} disabled={!alias.trim()} onClick={() => void save()}>
            {s.enabled ? "Lưu thay đổi" : "Bắt đầu lưu"}
          </Button>
        </>
      }
    >
      {aside && <Select label="Lưu vào dự án" value={project} options={projects.map((p) => ({ value: p, label: p }))} onChange={into} />}
      {s.enabled && project !== s.project && <p>Những gì đã lưu trước đây vẫn ở {s.project}.</p>}
      {/* Nothing older is there to choose. */}
      {!window && !!s.files && (
        <Segmented
          cards
          showLabel
          label="Lấy những gì"
          value={mode}
          onChange={take}
          options={
            sites.includes(s.id)
              ? [
                  { value: "new", label: "Chỉ những gì mới", hint: "Bỏ qua các tệp đã xuất trước đây" },
                  { value: "all", label: "Cả tệp đã xuất trước đây", hint: count(s.files) + " tệp trên máy này" },
                ]
              : [
                  { value: "new", label: "Chỉ tin mới", hint: "Từ lúc này trở đi" },
                  { value: "all", label: "Cả lịch sử cũ", hint: count(s.files) + " cuộc trò chuyện trên máy này" },
                ]
          }
        />
      )}
      <Notice tone="warn" quiet>
        Các máy khác của bạn và AI làm việc trong dự án này đọc được những gì đã lưu. Đừng bật nếu có nội dung riêng tư.
      </Notice>
      <Fold title="Dùng nhiều tài khoản">
        <Input
          label="Tên tài khoản"
          hint="Hiện cạnh các cuộc trò chuyện để bạn phân biệt."
          maxLength={50}
          value={alias}
          onChange={label}
        />
      </Fold>
      {error && <Notice tone="bad">{error}</Notice>}
    </Dialog>
  );
}
function Extension({ pc, path, close }: { pc: Pc; path: string; close: () => void }) {
  const [browser, choose] = useState<"Edge" | "Chrome">("Edge"),
    [linked, link] = useState<string[]>([]),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  async function install() {
    wait(true);
    fail("");
    try {
      await pc.ask("extension", { browser });
      link([...linked, browser]);
    } catch (e) {
      fail((e as Error).message);
    }
    wait(false);
  }
  return (
    <Dialog title="Cài tiện ích trình duyệt" close={close} locked={busy}>
      <Segmented
        label="Trình duyệt"
        showLabel
        value={browser}
        onChange={choose}
        options={[
          { value: "Edge", label: "Edge" },
          { value: "Chrome", label: "Chrome" },
        ]}
      />
      {error && <Notice tone="bad">{error}</Notice>}
      <ol className="steps">
        <li>
          {linked.includes(browser) ? (
            <span className="stepDone" role="status">
              <Tick />
              Đã nối với {browser}
            </span>
          ) : (
            <Button kind="primary" size="s" busy={busy} onClick={() => void install()}>
              Nối Hub với {browser}
            </Button>
          )}
        </li>
        <li>
          Mở trang này trong {browser} rồi bật <b>Chế độ dành cho nhà phát triển</b> (Developer mode).
          <CopyBox label="Địa chỉ trang tiện ích" hideLabel value={browser.toLowerCase() + "://extensions"} />
        </li>
        <li>
          Bấm <b>Tải tiện ích đã giải nén</b> (Load unpacked) và chọn thư mục này.
          <CopyBox label="Thư mục tiện ích" hideLabel value={path} />
        </li>
        <li>
          Bật ChatGPT, Claude hoặc Gemini trong danh sách ở đây. Sau đó mở trang chat, bấm biểu tượng tiện ích và chọn{" "}
          <b>Tự lưu trên trang này</b>.
        </li>
      </ol>
    </Dialog>
  );
}
