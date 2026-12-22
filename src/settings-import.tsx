// Old conversations from other services. The page reads the file itself and
// sends only the messages, so a large export is no problem.
import { useEffect, useRef, useState } from "react";
import { chats, pieces, type Chat, type Piece } from "./export-files";
import { rpc } from "./hub";
import { Mark, title } from "./marks";
import type { Room } from "./room-state";
import { Group, Line, Lines } from "./settings-parts";
import { ask, Button, FileDrop, Fold, Meter, Notice, Select, Spinner, toast } from "./ui";
import { said } from "./vps";
import { exported, unpack } from "./zip";

const count = (n: number) => n.toLocaleString("vi-VN");
const service = (id: string) => (id === "claude" ? "Claude" : title[id]);
type Found = { parts: Piece[]; chats: number; sources: string[]; sample: string; left: string[] };
type Known = { total: number; fresh: number; files: number };

async function read(file: File, left: string[]): Promise<Chat[]> {
  if (!/\.zip$/i.test(file.name)) {
    if (file.size > 128 * 1048576) throw Error("Tệp này lớn hơn 128 MB nên Hub không đọc được.");
    return chats(await file.text(), file.name);
  }
  const found: Chat[] = [];
  let first: unknown;
  for (const e of await exported(file)) {
    const text = new TextDecoder().decode(await unpack(file, e));
    try {
      found.push(...chats(text, e.name));
    } catch (e2) {
      first ??= e2;
      left.push(e.name);
    }
  }
  if (!found.length) throw first;
  return found;
}
function describe(all: Chat[], left: string[]): Found {
  const names = new Map(all.map((c) => [c.source + JSON.stringify(c.id), c.title || ""]));
  const some = [...names.values()].filter(Boolean).slice(0, 3),
    more = names.size - some.length;
  const { parts, long } = pieces(all);
  if (long) left.push(long + " tin nhắn dài hơn một triệu ký tự");
  return {
    parts,
    left,
    chats: names.size,
    sources: [...new Set(all.map((c) => c.source))],
    sample: some.join(", ") + (some.length && more ? " và " + count(more) + " cuộc khác" : ""),
  };
}

// The website takes ten of these a minute, so a very large export waits its turn.
async function preview(values: Record<string, unknown>, wanted: () => boolean, pause: (on: boolean) => void) {
  for (let n = 0; ; n++)
    try {
      return await rpc("preview", values);
    } catch (e) {
      if ((e as { status?: number }).status !== 429 || n > 7 || !wanted()) throw e;
      pause(true);
      await new Promise((done) => setTimeout(done, 10000));
      pause(false);
    }
}
const drop = (project: string, key: string) => void rpc("discard", { project, key }).catch(() => {});

export function ImportBox({ room }: { room: Room }) {
  const { project } = room,
    alias = room.data?.alias || "Chính";
  const [reading, open] = useState(""),
    [found, keep] = useState<Found>(),
    [known, learn] = useState<Known>(),
    [adding, add] = useState(false),
    [at, move] = useState(0),
    [paused, pause] = useState(false),
    [done, finish] = useState<{ text: string; project: string; tasks: string[] }>(),
    [undoing, undo] = useState(false),
    [error, fail] = useState(""),
    [tries, retry] = useState(0);
  // What the Hub has read and holds for five minutes, at most three at a time.
  const tickets = useRef(new Map<Piece, string>()),
    // The new conversations of each part, and those that are stored by now.
    brings = useRef(new Map<Piece, string[] | undefined>()),
    stored = useRef<string[]>([]),
    here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);

  async function take(files: File[]) {
    open(files.length > 1 ? files.length + " tệp" : files[0].name);
    finish(undefined);
    fail("");
    const all: Chat[] = [],
      left: string[] = [];
    let first = "";
    for (const f of files)
      try {
        all.push(...(await read(f, left)));
      } catch (e) {
        // The browser has its own English words for a folder and for a file that is gone.
        first ||= e instanceof DOMException ? "Không đọc được “" + f.name + "”. Nếu đó là thư mục, hãy thả các tệp bên trong." : said(e);
        if (files.length > 1) left.push(f.name);
      }
    open("");
    if (all.length) keep(describe(all, left));
    else fail(first);
  }

  // Ask what is new, every time the file or the project changes.
  useEffect(() => {
    if (!found) return;
    const held = tickets.current;
    let on = true;
    stored.current = [];
    learn(undefined);
    fail("");
    void (async () => {
      const sum = { total: 0, fresh: 0, files: 0 };
      for (const [i, part] of found.parts.entries()) {
        move(i);
        const v = await preview({ project, alias, ...part }, () => on, pause);
        if (on && held.size < 3) held.set(part, v.key);
        else drop(project, v.key);
        if (!on) return;
        brings.current.set(part, v.tasks);
        sum.total += v.total;
        sum.fresh += v.total - v.duplicates;
        sum.files += v.missing;
      }
      learn(sum);
      move(0);
    })().catch((e) => on && fail(said(e)));
    return () => {
      on = false;
      for (const key of held.values()) drop(project, key);
      held.clear();
    };
  }, [found, project, alias, tries]);

  async function store() {
    // They belong to this loop from now on, so leaving the screen does not end it.
    const held = new Map(tickets.current),
      { parts } = found!;
    tickets.current.clear();
    add(true);
    fail("");
    let i = at;
    try {
      for (; i < parts.length; i++) {
        move(i);
        for (let again = false; ; again = true) {
          let key = held.get(parts[i]);
          held.delete(parts[i]);
          if (!key && !here.current) throw Error("Bạn đã rời trang này.");
          key ||= (await preview({ project, alias, ...parts[i] }, () => here.current, pause)).key;
          try {
            const v = await rpc("import", { project, key });
            // An answer that got lost was an import all the same, and the next one says nothing is new.
            // A long conversation comes in several parts.
            stored.current = [...new Set([...stored.current, ...(brings.current.get(parts[i]) || v.tasks || [])])];
            break;
          } catch (e) {
            // The preview may have run out while the person was reading.
            if (again) throw e;
          }
        }
      }
      const text = known!.fresh === known!.total ? count(found!.chats) + " cuộc trò chuyện" : count(known!.fresh) + " tin mới";
      if (here.current) finish({ text: "Đã thêm " + text + " vào " + project + ".", project, tasks: stored.current });
      else toast("Đã thêm " + text + " vào " + project + ".");
      keep(undefined);
    } catch (e) {
      for (const key of held.values()) drop(project, key);
      const text = (i ? "Đã thêm " + i + "/" + parts.length + " phần. " : "") + said(e);
      if (here.current) fail(text);
      else toast(text + " Chọn lại tệp để thêm nốt, không tin nào bị lặp.", "warn");
    }
    add(false);
  }

  // What is already in stays, and can be taken back.
  function leave() {
    if (stored.current.length) finish({ text: "Đã thêm " + at + "/" + found!.parts.length + " phần vào " + project + ".", project, tasks: stored.current });
    fail("");
    keep(undefined);
  }

  // A wrong project is seen only after the import.
  async function takeBack({ project, tasks }: { project: string; tasks: string[] }) {
    const n = count(tasks.length) + " cuộc trò chuyện";
    const yes = await ask({
      title: "Bỏ " + n + " vừa nhập?",
      text: <p>Chúng bị xóa khỏi {project} và dự án này không nhận lại chúng nữa. Nhập vào dự án khác thì vẫn được.</p>,
      action: "Bỏ " + count(tasks.length) + " cuộc",
      danger: true,
    });
    if (!yes) return;
    undo(true);
    fail("");
    try {
      for (let left = tasks; left.length; left = left.slice(500)) {
        await rpc("delete", { project, tasks: left.slice(0, 500) });
        finish((d) => d && { ...d, tasks: left.slice(500) });
      }
      finish(undefined);
      toast("Đã bỏ " + n + " khỏi " + project + ".");
    } catch (e) {
      fail(said(e));
    }
    undo(false);
  }

  const projects = [...new Set([...(room.data?.projects || []), project])];
  const into = projects.length > 1 && (
    <Select
      label="Dự án nhận"
      value={project}
      // A part that is in already stays with its project until "Hủy" offers to take it back.
      disabled={adding || (!!found && !!known && at > 0)}
      options={projects.map((p) => ({ value: p, label: p }))}
      onChange={room.change}
    />
  );
  if (reading)
    return (
      <p className="busyText" role="status">
        <Spinner />
        <span>Đang đọc {reading}…</span>
      </p>
    );
  if (!found)
    return (
      <>
        {into}
        {done && (
          <Notice
            tone="good"
            action={!!done.tasks.length && <Button busy={undoing} onClick={() => void takeBack(done)}>Hoàn tác</Button>}
          >
            {done.text} Bạn thấy chúng trong nhóm “Từ ứng dụng khác” của danh sách cuộc trò chuyện.
          </Notice>
        )}
        {error && <Notice tone="bad">{error}</Notice>}
        <FileDrop
          label="Thả tệp xuất vào đây hoặc bấm để chọn"
          hint="ZIP, JSON, JSONL, Markdown hoặc văn bản. Hub tự nhận ra dịch vụ."
          accept=".zip,.json,.jsonl,.md,.markdown,.txt"
          multiple
          onFiles={(files) => void take(files)}
        />
      </>
    );
  const { parts, sources, left } = found,
    names = sources.filter(Boolean).map(service),
    working = adding || (!known && !error);
  return (
    <>
      {into}
      <Lines label="Tệp vừa đọc">
        <Line
          icon={<Mark id={sources[0]} />}
          title={count(found.chats) + " cuộc trò chuyện" + (names.length ? " từ " + names.join(", ") : "")}
          hint={found.sample}
          below={
            <div className="importFound">
              {!names.length && <p>Trong tệp không có tên dịch vụ, nên Hub ghi là ChatGPT.</p>}
              {known && (
                <p>
                  {known.fresh
                    ? count(known.total) +
                      " tin nhắn, " +
                      (known.fresh === known.total ? "tất cả đều mới." : count(known.fresh) + " tin mới.")
                    : "Không có gì mới. Các tin này đã có trong " + project + " hoặc bạn đã xóa chúng trước đây."}
                  {!!known.fresh && !!known.files && " " + count(known.files) + " tệp đính kèm không đi cùng, Hub chỉ lưu phần chữ."}
                </p>
              )}
              {working &&
                (parts.length > 1 ? (
                  <Meter
                    label={adding ? "Đang thêm vào " + project : "Đang so với " + project}
                    value={(at / parts.length) * 100}
                    text={at + "/" + parts.length + " phần" + (paused ? ", đang chờ gửi tiếp" : "")}
                  />
                ) : (
                  <p className="busyText" role="status">
                    <Spinner />
                    <span>{adding ? "Đang thêm vào " + project : "Đang so với " + project}…</span>
                  </p>
                ))}
              {!!left.length && (
                <Fold title={"Không đọc được " + left.length + " mục"}>
                  <ul className="fileNames">
                    {left.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                </Fold>
              )}
              <div className="toolbar end">
                {!adding && <Button onClick={leave}>{known?.fresh === 0 ? "Chọn tệp khác" : "Hủy"}</Button>}
                {error ? (
                  <Button kind="primary" onClick={() => (known ? void store() : retry(tries + 1))}>
                    {known && at ? "Thêm tiếp" : "Thử lại"}
                  </Button>
                ) : (
                  known?.fresh !== 0 && (
                    <Button kind="primary" busy={adding} disabled={!known} onClick={() => void store()}>
                      Thêm vào {project}
                    </Button>
                  )
                )}
              </div>
            </div>
          }
        />
      </Lines>
      {error && <Notice tone="bad">{error}</Notice>}
    </>
  );
}

export const Import = ({ room }: { room: Room }) => (
  <>
    <Group title="Nhập hội thoại" hint="Đưa các cuộc trò chuyện cũ vào dự án, để mọi AI trong Hub tìm và dùng lại được.">
      <ImportBox room={room} />
    </Group>
    <Group title="Cách lấy tệp xuất">
      <Lines label="Cách lấy tệp xuất">
        <Line icon={<Mark id="openai" />} title="ChatGPT" hint="Mở Cài đặt, Kiểm soát dữ liệu rồi bấm Xuất dữ liệu. ChatGPT gửi tệp ZIP qua email." />
        <Line icon={<Mark id="claude" />} title="Claude" hint="Mở Settings, Privacy rồi bấm Export data. Claude gửi tệp ZIP qua email." />
        <Line
          icon={<Mark id="gemini" />}
          title="Gemini"
          hint={
            <>
              Mở{" "}
              <a href="https://takeout.google.com" target="_blank" rel="noopener noreferrer">
                Google Takeout
              </a>
              , chỉ chọn Hoạt động của tôi, trong đó chọn Ứng dụng Gemini và định dạng JSON.
            </>
          }
        />
      </Lines>
    </Group>
  </>
);
