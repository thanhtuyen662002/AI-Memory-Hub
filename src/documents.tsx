// What a project is about, put in once: the design of a game, how a company
// works. Every AI looks things up in it, and so does the owner here.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Ellipsis, FileText } from "lucide-react";
import { relative, type Doc } from "./hub";
import type { Room } from "./room-state";
import { hosted } from "./transport";
import { Badge, Button, Dialog, Empty, FileDrop, Menu, Notice, SearchBox, Spinner, Switch, Waiting, ask, toast } from "./ui";
import { weight } from "./vps";
import "./documents.css";

const most = hosted ? 30 : 100, piece = 960000;
const accept = ".pdf,.docx,.xlsx,.pptx,.csv,.txt,.md";
type Hit = { id: string; name: string; part: number; where: string; text: string };
type Way = { name: string; step?: string; issue?: string };
const base64 = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
};

export function Documents({ room }: { room: Room }) {
  const list = room.data?.documents || [];
  const [ways, tell] = useState<Way[]>([]),
    [own, keep] = useState<boolean>(),
    [query, search] = useState(""),
    [hits, found] = useState<Hit[]>(),
    [reading, read] = useState<{ id: string; name: string; part: number }>();
  // Whoever kept the last one on this machine most likely wants it so again.
  const here = !hosted && (own ?? list[0]?.here ?? false);
  const busy = ways.some((w) => w.step);
  const project = useRef(room.project);
  project.current = room.project;
  useEffect(() => {
    tell([]);
    keep(undefined);
    search("");
  }, [room.project]);
  useEffect(() => {
    const text = query.trim();
    found(undefined);
    if (text.length < 2) return;
    let on = true;
    const timer = setTimeout(() => {
      room.call("doc", { action: "find", text, task: "" }).then((r) => on && found(r.hits), () => on && found([]));
    }, 350);
    return () => {
      on = false;
      clearTimeout(timer);
    };
  }, [query, room.project]);

  async function add(files: File[]) {
    const at = room.project, call = room.call;
    const show = (name: string, more: Partial<Way>) => project.current === at && tell((all) => [...all.filter((w) => w.name !== name), { name, ...more }]);
    tell(files.map((f) => ({ name: f.name, step: "Đang chờ" })));
    let done = 0;
    for (const f of files) {
      try {
        const old = list.find((d) => d.name.toLowerCase() === f.name.normalize("NFC").toLowerCase());
        if (f.size > most * 1000000) throw Error("Mỗi tài liệu tối đa " + most + " MB.");
        if (!f.size) throw Error("Tệp này trống.");
        if (
          old &&
          !(await ask({
            title: "Thay tài liệu cũ?",
            text: "Dự án đã có “" + old.name + "”. Bản mới sẽ thay bản cũ." + (old.here && !here ? " Bản cũ chỉ giữ trên máy này, còn bản mới sẽ lên VPS và các máy khác." : ""),
            action: "Thay bản cũ",
          }))
        ) {
          tell((all) => all.filter((w) => w.name !== f.name));
          continue;
        }
        const { id } = await call("doc", { action: "begin", name: f.name, size: f.size, task: "" });
        for (let i = 0, n = 0; i < f.size; i += piece, n++) {
          show(f.name, { step: "Đang gửi " + Math.floor((100 * i) / f.size) + "%" });
          const part = { action: "part", id, n, data: base64(new Uint8Array(await f.slice(i, i + piece).arrayBuffer())), task: "" };
          // Once more after the line broke for a moment.
          await call("doc", part).catch((e) => {
            if (!(e instanceof TypeError) && !(e as { network?: boolean })?.network) throw e;
            return call("doc", part);
          });
        }
        show(f.name, { step: "Đang đọc chữ" });
        const r = await call("doc", { action: "finish", id, here, replace: !!old, task: "" });
        done++;
        const left = [r.blank && r.blank + " trang chỉ có ảnh nên AI không đọc được", r.hidden && r.hidden + " chỗ giống mật khẩu đã được ẩn"].filter(Boolean).join(". ");
        if (left) show(f.name, { issue: "Đã thêm. " + left + "." });
        else tell((all) => all.filter((w) => w.name !== f.name));
      } catch (e) {
        show(f.name, { issue: (e as Error).message });
      }
    }
    if (done) toast(done > 1 ? "Đã thêm " + done + " tài liệu." : "Đã thêm tài liệu.");
  }
  async function drop(d: Doc) {
    const yes = await ask({
      title: "Xóa tài liệu này?",
      text: "“" + d.name + "” sẽ mất khỏi bộ nhớ của dự án" + (d.here ? "" : " trên mọi máy") + ". Tệp gốc bạn đang giữ không bị xóa.",
      action: "Xóa",
      danger: true,
    });
    if (yes && (await room.act(() => room.call("doc", { action: "remove", id: d.id, task: "" })))) toast("Đã xóa tài liệu.");
  }
  return (
    <div className="memory docs">
      <FileDrop
        label="Thêm tài liệu"
        hint={"PDF, Word, Excel, PowerPoint, CSV, TXT, MD. Mỗi tệp tối đa " + most + " MB."}
        accept={accept}
        multiple
        disabled={busy}
        onFiles={(files) => void add(files)}
      />
      {!hosted && (
        <Switch
          label="Chỉ giữ trên máy này"
          hint={
            here
              ? "Tài liệu thêm từ lúc này không lên VPS, máy khác không thấy. AI trên máy này vẫn đọc được, và bản tóm tắt cuộc trò chuyện vẫn vào bộ nhớ chung."
              : "Bật khi tài liệu là bí mật của công ty."
          }
          checked={here}
          disabled={busy}
          onChange={keep}
        />
      )}
      {ways.map((w) =>
        w.issue ? (
          <Notice key={w.name} tone="warn" quiet close={() => tell((all) => all.filter((x) => x !== w))}>
            <b>{w.name}</b>: {w.issue}
          </Notice>
        ) : (
          <p key={w.name} className="docWay" role="status">
            <Spinner />
            <span>{w.name}</span>
            <small>{w.step}</small>
          </p>
        ),
      )}
      {!!list.length && <SearchBox label="Tìm trong tài liệu" value={query} onChange={search} />}
      {query.trim().length > 1 ? (
        !hits ? (
          <Waiting lines={2} />
        ) : !hits.length ? (
          <p className="faint">Không có chỗ nào phù hợp trong tài liệu.</p>
        ) : (
          <ul className="notes" aria-label="Chỗ tìm thấy">
            {hits.map((h) => (
              <li className="note" key={h.id + h.part}>
                <button type="button" className="docOpen" onClick={() => read(h)}>
                  <b>{h.name}</b>
                  {h.where && <small>{h.where}</small>}
                  <span>{h.text}</span>
                </button>
              </li>
            ))}
          </ul>
        )
      ) : (
        <>
          {!list.length && !ways.length && (
            <Empty icon={<FileText />} title="Chưa có tài liệu">
              <p>Thêm tài liệu thiết kế, quy trình, bảng mã hàng… AI sẽ tự tra khi làm việc và nói rõ lấy từ trang nào.</p>
            </Empty>
          )}
          <ul className="notes" aria-label="Tài liệu">
            {list.map((d) => (
              <li className="note doc" key={d.id}>
                <div className="noteText">
                  <div>
                    <button type="button" className="docOpen" disabled={d.coming} onClick={() => read({ id: d.id, name: d.name, part: 0 })}>
                      <b>{d.name}</b>
                    </button>
                  </div>
                  <Menu
                    size="s"
                    label={"Tùy chọn · " + d.name}
                    items={[
                      !d.coming && { label: "Xem phần chữ AI đọc", run: () => read({ id: d.id, name: d.name, part: 0 }) },
                      { label: "Xóa tài liệu", danger: true, run: () => void drop(d) },
                    ]}
                  >
                    <Ellipsis />
                  </Menu>
                </div>
                <div className="noteFoot">
                  {d.here && <Badge tone="info">Chỉ máy này</Badge>}
                  {d.coming && <Badge>Đang chuyển về máy</Badge>}
                  <small>{[d.pages && d.pages + " trang", weight(d.size), !d.here && d.machine, relative(d.at)].filter(Boolean).join(" · ")}</small>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {/* A phone that is turned hides this part of the page, but not what is being read. */}
      {reading && createPortal(<Reader room={room} {...reading} close={() => read(undefined)} />, document.body)}
    </div>
  );
}

// The words as the AIs get them, so the owner can see whether a file was read well.
function Reader({ room, id, name, part: start, close }: { room: Room; id: string; name: string; part: number; close: () => void }) {
  const [part, turn] = useState(start),
    [page, show] = useState<{ text: string; parts: number }>(),
    [issue, fail] = useState(""),
    top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let on = true;
    show((p) => p && { ...p, text: "" });
    room.call("doc", { action: "read", id, part, task: "" }).then(
      (r) => {
        if (!on) return;
        show(r);
        top.current?.scrollIntoView({ block: "start" });
      },
      (e) => on && fail(e.message),
    );
    return () => {
      on = false;
    };
  }, [part]);
  return (
    <Dialog
      title={name}
      size="l"
      close={close}
      foot={
        page && page.parts > 1 ? (
          <div className="docTurn">
            <Button icon={<ChevronLeft />} disabled={!part || !page.text} onClick={() => turn(part - 1)}>
              Trước
            </Button>
            <span>
              Phần {part + 1} trên {page.parts}
            </span>
            <Button icon={<ChevronRight />} disabled={part + 1 >= page.parts || !page.text} onClick={() => turn(part + 1)}>
              Sau
            </Button>
          </div>
        ) : undefined
      }
    >
      <div ref={top} />
      {issue ? <Notice tone="bad">{issue}</Notice> : page?.text ? <pre className="docText">{page.text}</pre> : <Waiting lines={8} />}
    </Dialog>
  );
}
