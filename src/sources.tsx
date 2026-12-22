// Conversations with other AI programs on this PC, copied into a project.
import { useState } from "react";
import { CloudUpload, Ellipsis, FolderOpen, Globe2 } from "lucide-react";
import { Mark, title } from "./marks";
import type { Room } from "./room-state";
import { Group, Line, Lines } from "./settings-parts";
import { moment } from "./sync-words";
import { hub, usePc, type Pc, type Source } from "./this-pc";
import { Button, CopyBox, Dialog, Fold, Input, Menu, Notice, Segmented, Select, Switch, Waiting, toast, type Tone } from "./ui";

// Programs that keep their conversations in files on this PC.
export const programs = ["codex", "claudecode", "antigravity"];
const sites = ["openai", "claude", "gemini"];
// The Hub can also read what these show in their Windows window.
const windows = ["openai", "claude"];
const name = (id: string) => (id === "claude" ? "Claude" : title[id]);
const count = (n: number) => n.toLocaleString("vi-VN");

// Goes on where it stopped, when it has been used before.
export const resume = (pc: Pc, s: Source) => pc.ask("watch", { project: s.project, id: s.id, mode: "resume" });
export const pause = (pc: Pc, s: Source) => pc.ask("watch", { id: s.id, mode: "off" });

function told(s: Source): { text: string; tone?: Tone } {
  if (s.enabled) {
    if (s.busy) return { text: "Đang đọc " + count(s.processed) + "/" + count(s.files || 0) + " tệp…" };
    if (s.issue) return { text: s.issue, tone: "warn" };
    return {
      text:
        "Lưu vào " +
        s.project +
        " · " +
        count(s.added) +
        " tin" +
        (s.checked ? ", xem lại " + moment(s.checked) : ""),
    };
  }
  if (s.files === null) return { text: "Không đọc được thư mục của ứng dụng này", tone: "warn" };
  if (s.checked) return { text: "Đang tắt. " + count(s.added) + " tin đã lưu vẫn còn trong " + s.project + "." };
  if (sites.includes(s.id)) return { text: "Từ trang web hoặc từ tệp bạn xuất ra" };
  return { text: s.files ? "Có " + count(s.files) + " cuộc trò chuyện trên máy này" : "Chưa thấy cuộc trò chuyện nào trên máy này" };
}

type Asked = { s: Source; window?: boolean };
export function Sources({ room }: { room: Room }) {
  const pc = usePc(room.project),
    { data, error, busy, act, ask } = pc;
  const [asked, start] = useState<Asked>(),
    [adding, add] = useState(false);
  if (!data || !room.data) return error ? <Notice tone="bad">{error}</Notice> : <Waiting lines={5} />;
  const { companion, projects, pending, queued } = room.data;
  const waiting = pending + queued;
  const list = (ids: string[]) => ids.flatMap((id) => data.sources.filter((s) => s.id === id));
  function turn(s: Source, on: boolean, window = false) {
    if (!on) void act(s.id, () => pause(pc, s), "Đã dừng lưu " + name(s.id) + ".");
    else if (!s.project || !projects.includes(s.project)) start({ s, window });
    else
      void act(
        s.id,
        async () => {
          await resume(pc, s);
          if (window) await ask("option", { project: s.project, id: s.id, key: "desktop", on: true });
        },
        "Đang lưu tiếp " + name(s.id) + ".",
      );
  }
  const option = (s: Source, key: "desktop" | "downloads", on: boolean) =>
    void act(s.id, () => ask("option", { project: s.project, id: s.id, key, on }));
  const line = (s: Source) => {
    const say = told(s),
      what = name(s.id);
    return (
      <Line
        key={s.id}
        icon={<Mark id={s.id} />}
        title={what}
        hint={say.text}
        tone={say.tone}
        below={
          s.enabled &&
          sites.includes(s.id) && (
            <div className="more">
              <Switch
                checked={s.downloads}
                disabled={!!busy}
                onChange={(on) => option(s, "downloads", on)}
                label="Nhận tệp ZIP mới trong thư mục Tải xuống"
                hint={"Tệp bạn xuất từ " + what + " và tải về sau khi bật."}
              />
              {windows.includes(s.id) && (
                <Switch
                  checked={s.desktop}
                  disabled={!!busy}
                  onChange={(on) => option(s, "desktop", on)}
                  label={"Đọc cửa sổ " + what + " trên Windows"}
                  hint={s.desktop ? reading(s) : "Thử nghiệm. Chỉ chép phần chữ đang hiện khi ứng dụng ở phía trước."}
                />
              )}
              <div className="acts">
                <Button size="s" icon={<FolderOpen />} disabled={!!busy} onClick={() => void act(s.id, () => ask("folder", { id: s.id }))}>
                  Mở thư mục nhận tệp
                </Button>
                <small className="faint">
                  {s.webAt ? "Nhận từ trang web " + moment(s.webAt) + "." : "Chưa nhận gì từ trang web."}
                </small>
              </div>
            </div>
          )
        }
      >
        {s.enabled && (
          <Menu
            size="s"
            label={"Tùy chọn · " + what}
            disabled={!!busy || s.busy}
            items={[
              { label: "Đọc lại ngay", run: () => void act(s.id, () => ask("scan", { id: s.id }), "Đang đọc lại " + what + ".") },
              { label: "Đổi nơi lưu hoặc lấy cả lịch sử cũ", run: () => start({ s }) },
            ]}
          >
            <Ellipsis />
          </Menu>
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
        hint="Hub chép phần chữ của các cuộc trò chuyện vào dự án bạn chọn, để mọi AI dùng lại được. Nội dung được mã hóa trước khi lên VPS."
      >
        <Lines label="Ứng dụng trên máy này">
          {list(programs).map(line)}
          <Line
            icon={<CloudUpload />}
            title="Gửi lên VPS"
            hint={waiting ? count(waiting) + " mục đã lưu trên máy này, chờ gửi" : "Mọi mục đã được gửi"}
            tone={waiting && !room.data.online ? "warn" : undefined}
          >
            {!!waiting && (
              <Button size="s" busy={busy === "send"} disabled={!!busy} onClick={() => void act("send", () => hub("sync"), "Đã gửi.")}>
                Gửi ngay
              </Button>
            )}
          </Line>
        </Lines>
      </Group>
      {companion ? (
        <Fold title="Thử nghiệm: đọc cửa sổ ChatGPT và Claude">
          <p className="faint">Hub chép phần chữ đang hiện khi ứng dụng ở phía trước, nên có thể thiếu tin cũ.</p>
          <Lines label="Đọc cửa sổ ChatGPT và Claude">
            {list(windows).map((s) => (
              <Line key={s.id} icon={<Mark id={s.id} />} title={name(s.id)} hint={s.desktop ? told(s).text + ". " + reading(s) : "Đang tắt"}>
                <Switch
                  checked={s.desktop}
                  disabled={!!busy}
                  onChange={(on) => turn(s, on, true)}
                  label={<span className="sr">Đọc cửa sổ {name(s.id)}</span>}
                />
              </Line>
            ))}
          </Lines>
        </Fold>
      ) : (
        <Group title="ChatGPT, Claude và Gemini trên web" hint="Lưu bằng tiện ích trình duyệt, hoặc từ tệp bạn xuất ở trang của họ.">
          <Lines label="ChatGPT, Claude và Gemini trên web">
            {list(sites).map(line)}
            <Line icon={<Globe2 />} title="Tiện ích trình duyệt" hint="Lưu cuộc trò chuyện bạn đang mở trên trang web.">
              <Button size="s" onClick={() => add(true)}>
                Cài tiện ích
              </Button>
            </Line>
          </Lines>
        </Group>
      )}
      {asked && <Begin {...asked} room={room} pc={pc} close={() => start(undefined)} />}
      {adding && <Extension pc={pc} path={data.extension} close={() => add(false)} />}
    </>
  );
}
const reading = (s: Source) =>
  (s.desktopStatus || "Đang chờ bạn mở cửa sổ") + (s.desktopAt ? ". Nhận lần cuối " + moment(s.desktopAt) : "");

// Where it goes and how far back, asked once.
function Begin({ s, window, room, pc, close }: Asked & { room: Room; pc: Pc; close: () => void }) {
  const projects = room.data?.projects || [room.project],
    site = sites.includes(s.id);
  const [project, into] = useState(s.project && projects.includes(s.project) ? s.project : room.project),
    [mode, take] = useState<"new" | "all">("new"),
    [alias, label] = useState(s.alias || "Chính"),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  async function save() {
    wait(true);
    fail("");
    try {
      // The Hub takes new settings only while it is off.
      if (s.enabled) await pause(pc, s);
      await pc.ask("watch", { project, id: s.id, mode, alias: alias.trim() });
      if (window) await pc.ask("option", { project, id: s.id, key: "desktop", on: true });
      toast("Đang lưu " + name(s.id) + " vào " + project + ".");
      close();
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
    void pc.load();
  }
  return (
    <Dialog
      title={"Lưu hội thoại " + name(s.id)}
      close={close}
      locked={busy}
      foot={
        <>
          <Button onClick={close} disabled={busy}>
            Hủy
          </Button>
          <Button kind="primary" busy={busy} disabled={!alias.trim()} onClick={() => void save()}>
            Bắt đầu lưu
          </Button>
        </>
      }
    >
      <Select label="Lưu vào dự án" value={project} options={projects.map((p) => ({ value: p, label: p }))} onChange={into} />
      {!window && (
        <Segmented
          cards
          showLabel
          label="Lấy những gì"
          value={mode}
          onChange={take}
          options={
            site
              ? [
                  { value: "new", label: "Chỉ những gì mới", hint: "Bỏ qua tệp đang có trong thư mục nhận" },
                  { value: "all", label: "Cả tệp đang có", hint: "Mọi tệp trong thư mục nhận" },
                ]
              : [
                  { value: "new", label: "Chỉ tin mới", hint: "Từ lúc này trở đi" },
                  {
                    value: "all",
                    label: "Cả lịch sử cũ",
                    hint: s.files ? count(s.files) + " cuộc trò chuyện trên máy này" : "Mọi cuộc trò chuyện trên máy này",
                  },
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
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  async function install() {
    wait(true);
    fail("");
    try {
      await pc.ask("extension", { browser });
      toast("Đã nối Hub với " + browser + ". Làm tiếp bước 2.");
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
          <Button kind="primary" size="s" busy={busy} onClick={() => void install()}>
            Nối Hub với {browser}
          </Button>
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
