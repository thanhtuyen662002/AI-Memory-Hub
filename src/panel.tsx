// "Ghi nhớ": what the AIs know about this project without being told again.
import { useMemo, useState } from "react";
import { Bookmark, Ellipsis, MessagesSquare, Plus } from "lucide-react";
import { Prose } from "./feed";
import { finds, relative, type Card, type Digest, type Note } from "./hub";
import { Origin, type Asked } from "./origin";
import type { Jot, Room } from "./room-state";
import { Area, Badge, Button, Empty, Fold, Menu, Notice, SearchBox, Switch, ask, toast } from "./ui";

export function Memory({ room, open, forget }: { room: Room; open?: (task: string, row?: string) => void; forget: (id: string) => void }) {
  const [query, search] = useState("");
  const { jots, jotDown } = room,
    [asked, trace] = useState<Asked>();
  const notes = room.data?.notes || [];
  const { kept, waiting } = useMemo(() => {
    return {
      kept: notes
        .filter((n) => !n.wait && finds(n.text, query))
        .sort((a, b) => Number(b.always) - Number(a.always) || b.at - a.at),
      waiting: notes.filter((n) => n.wait),
    };
  }, [notes, query]);
  const total = notes.length - waiting.length,
    dropped = (room.data?.dropped || []).filter((n) => finds(n.text, query)),
    // Each question carries all of them.
    rules = notes.reduce((n, v) => n + (v.always && !v.wait ? v.text.length : 0), 0);
  const change = (id: string, values: Record<string, unknown>) => room.act(() => room.call("note", { id, ...values }));
  const settle = (list: Note[], use: boolean) => room.act(() => room.call("note", { ids: list.map((n) => n.id), use }));
  // The keyboard goes on where the form was opened.
  function close(id: string) {
    jotDown(id);
    requestAnimationFrame(() => document.getElementById("note-" + id)?.querySelector("button")?.focus());
  }
  const form = (jot: Jot, n?: Note) => (
    <Editor
      jot={jot}
      write={(v) => jotDown(n?.id || "", v)}
      changed={n ? jot.text !== n.text || jot.always !== n.always : !!jot.text.trim()}
      busy={room.busy}
      close={() => close(n?.id || "")}
      save={async () => {
        if (await room.act(() => room.call("note", { ...(n && { id: n.id }), ...jot, text: jot.text.trim() }))) close(n?.id || "");
      }}
    />
  );
  const fresh = jots(),
    // The website shows them beside the notes. Here only what this machine cannot open.
    elsewhere = open ? (room.data?.digests || []).filter((d) => !d.task) : [];
  return (
    <div className="memory">
      {!!open && !!room.data?.card && <Progress key={room.key} {...room.data.card} />}
      {(total > 8 || query) && <SearchBox label="Tìm trong ghi nhớ" value={query} onChange={search} />}
      <div id="note-">
        {fresh ? (
          form(fresh)
        ) : (
          <Button wide icon={<Plus />} onClick={() => jotDown("", { text: "", always: false })}>
            Thêm ghi nhớ
          </Button>
        )}
      </div>
      {!!waiting.length && (
        <Fold title={"Gợi ý chưa chọn · " + waiting.length} className="noteFold">
          <div className="suggestActs">
            <Button size="s" disabled={room.busy} onClick={() => settle(waiting, true)}>
              Dùng tất cả
            </Button>
            <Button
              size="s"
              disabled={room.busy}
              onClick={async () => {
                if (await ask({ title: "Bỏ " + waiting.length + " gợi ý?", text: "Các gợi ý này sẽ không được ghi nhớ.", action: "Bỏ " + waiting.length + " gợi ý", danger: true }))
                  void settle(waiting, false);
              }}
            >
              Bỏ tất cả
            </Button>
          </div>
          <ul className="notes">
            {waiting.map((n) => (
              <li className="note" key={n.id}>
                <Text text={n.text} />
                <div className="noteFoot">
                  <Button size="s" disabled={room.busy} onClick={() => settle([n], true)}>
                    Dùng
                  </Button>
                  <Button size="s" disabled={room.busy} onClick={() => settle([n], false)}>
                    Bỏ
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Fold>
      )}
      <Alike room={room} notes={notes} />
      {rules > 8000 && (
        <Notice tone="warn" quiet>
          Các điều “Luôn áp dụng” đã dài {Math.round(rules / 1000)} nghìn chữ cái và được gửi kèm mọi câu hỏi. Tắt “Luôn áp dụng” ở điều chỉ cần cho vài việc: AI vẫn tự tìm khi liên quan.
        </Notice>
      )}
      {!kept.length && !fresh && (
        <Empty icon={<Bookmark />} title={query ? "Không có ghi nhớ phù hợp" : "Chưa có ghi nhớ"}>
          {!query && <p>{open ? "Bấm dấu trang dưới một câu trả lời để giữ lại, hoặc nhắn “Hãy nhớ…”." : "Viết điều mọi AI cần biết về dự án này."}</p>}
        </Empty>
      )}
      <ul className="notes" aria-label="Ghi nhớ">
        {kept.map((n) => {
          const jot = jots(n.id);
          return jot ? (
            <li key={n.id}>{form(jot, n)}</li>
          ) : (
            <li className="note" key={n.id} id={"note-" + n.id}>
              <div className="noteText">
                <Text text={n.text} />
                <Menu
                  size="s"
                  label="Tùy chọn ghi nhớ"
                  items={[
                    { label: "Sửa", run: () => jotDown(n.id, { text: n.text, always: n.always }) },
                    { label: "Luôn áp dụng", checked: n.always, run: () => void change(n.id, { always: !n.always }) },
                    { label: "Dùng cho mọi dự án", checked: n.shared, run: () => void change(n.id, { shared: !n.shared }) },
                    !!open && !!n.task && n.project === room.project && { label: "Mở cuộc trò chuyện gốc", run: () => open(n.task!) },
                    !!open && { label: "Xem nguồn gốc", run: () => trace({ note: n.id }) },
                    { label: "Bỏ ghi nhớ", danger: true, apart: true, run: () => forget(n.id) },
                  ]}
                >
                  <Ellipsis />
                </Menu>
              </div>
              <div className="noteFoot">
                {n.always && <Badge tone="info">Luôn áp dụng</Badge>}
                {n.shared && <Badge>Mọi dự án</Badge>}
                <small>
                  {n.by} · {relative(n.at)}
                </small>
              </div>
            </li>
          );
        })}
      </ul>
      {!!elsewhere.length && (
        <Fold title={"Việc đã làm trên máy khác · " + elsewhere.length} className="noteFold">
          <Digests room={room} list={elsewhere} open={open} />
        </Fold>
      )}
      {asked && open && <Origin asked={asked} call={room.call} open={open} close={() => trace(undefined)} />}
      {!!dropped.length && (
        <Fold title={"Đã bỏ · " + dropped.length} className="noteFold">
          <ul className="notes">
            {dropped.map((n) => (
              <li className="note" key={n.id}>
                <Text text={n.text} />
                <div className="noteFoot">
                  <Button size="s" disabled={room.busy} onClick={() => void change(n.id, { remove: false })}>
                    Dùng lại
                  </Button>
                  <small>Bỏ {relative(n.removed)}</small>
                </div>
              </li>
            ))}
          </ul>
        </Fold>
      )}
    </div>
  );
}

// Notes that say the same twice, or contradict each other. Nothing is merged
// without the owner, and what is taken out can come back.
function Alike({ room, notes }: { room: Room; notes: Note[] }) {
  const groups = (room.data?.alike || []).map((g) => g.flatMap((id) => notes.find((n) => n.id === id) || [])).filter((g) => g.length > 1);
  if (!groups.length) return null;
  const keep = async (n: Note, g: Note[]) => {
    if (await room.act(() => room.call("note", { keep: n.id, drop: g.filter((o) => o !== n).map((o) => o.id) })))
      toast("Đã giữ một điều. Điều còn lại nằm trong phần Đã bỏ.");
  };
  return (
    <Fold title={"Có thể trùng hoặc trái nhau · " + groups.length} className="noteFold">
      <p className="faint">Chọn điều đúng để giữ. AI sẽ không phải đọc hai lần hay phân vân giữa hai điều.</p>
      <ul className="notes" aria-label="Có thể trùng hoặc trái nhau">
        {groups.map((g) => (
          <li className="note alike" key={g.map((n) => n.id).join()}>
            <ul>
              {g.map((n) => (
                <li key={n.id}>
                  <Text text={n.text} />
                  <div className="noteFoot">
                    <Button size="s" disabled={room.busy} onClick={() => void keep(n, g)}>
                      Chỉ giữ điều này
                    </Button>
                    {n.always && <Badge tone="info">Luôn áp dụng</Badge>}
                    <small>{relative(n.at)}</small>
                  </div>
                </li>
              ))}
            </ul>
            <Button size="s" kind="quiet" disabled={room.busy} onClick={() => void room.act(() => room.call("note", { apart: g.map((n) => n.id) }))}>
              {g.length > 2 ? "Giữ tất cả, đây là các điều khác nhau" : "Giữ cả hai, đây là hai điều khác nhau"}
            </Button>
          </li>
        ))}
      </ul>
    </Fold>
  );
}

// The task card: where a new session or another machine goes on.
function Progress({ card, at, machine }: { card: Card; at: number; machine?: string }) {
  const done = card.done || [], left = card.left || [], count = done.length + (card.earlier || 0);
  const part = (title: string, list: string[] = []) =>
    !!list.length && (
      <section>
        <h4>{title}</h4>
        <ul>
          {list.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </section>
    );
  return (
    <Fold title={["Thẻ việc", "xong " + count + (left.length ? ", còn " + left.length : "")].join(" · ")} className="noteFold taskCard">
      {card.goal && <p>{card.goal}</p>}
      {part("Còn lại", left)}
      {part("Đã xong", [...(card.earlier ? [card.earlier + " việc trước đó"] : []), ...done].reverse())}
      {part("Đã chốt", card.decided)}
      {part("Tệp liên quan", card.files)}
      {card.check && part("Cách kiểm tra", [card.check])}
      {card.checked && part("Kiểm tra gần nhất", [card.checked])}
      <small className="faint">{[machine, relative(at)].filter(Boolean).join(" · ")}</small>
    </Fold>
  );
}

// What was done in the conversations, told in a few lines.
export function Digests({ room, list, open }: { room: Room; list: Digest[]; open?: (task: string) => void }) {
  const [query, search] = useState(""),
    [most, raise] = useState(30);
  const found = list.filter((d) => finds(d.title + " " + d.text + " " + (d.machine || ""), query));
  async function drop(d: Digest) {
    const yes = await ask({
      title: "Xóa bản tóm tắt này?",
      text: "“" + d.title + "” sẽ không còn trong bộ nhớ chung. Cuộc trò chuyện trên máy đã làm vẫn giữ nguyên.",
      action: "Xóa",
      danger: true,
    });
    if (yes && (await room.act(() => room.call("digest", { id: d.id })))) toast("Đã xóa bản tóm tắt.");
  }
  // A new conversation that starts from the card of the other machine.
  async function carry(d: Digest) {
    let task = "";
    if (await room.act(async () => void ({ task } = (await room.call("carry", { id: d.id })) as { task: string }))) open?.(task);
  }
  if (!list.length)
    return (
      <Empty icon={<MessagesSquare />} title="Chưa có bản tóm tắt">
        <p>Khi bạn trò chuyện với AI trong Hub Windows, bản tóm tắt tự hiện ở đây.</p>
      </Empty>
    );
  return (
    <>
      {(list.length > 8 || query) && <SearchBox label="Tìm việc đã làm" value={query} onChange={search} />}
      {!found.length && <p className="faint">Không có bản tóm tắt phù hợp.</p>}
      <ul className="notes" aria-label="Bản tóm tắt">
        {found.slice(0, most).map((d) => (
          <li className="note digest" key={d.id}>
            <div className="noteText">
              <div>
                <h3>{d.title}</h3>
                <Text text={d.text} />
              </div>
              <Menu
                size="s"
                label={"Tùy chọn · " + d.title}
                items={[
                  !!open && !!d.task && { label: "Mở cuộc trò chuyện", run: () => open(d.task!) },
                  !!open && !!d.goes && { label: "Làm tiếp ở máy này", run: () => void carry(d) },
                  { label: "Xóa bản tóm tắt", danger: true, run: () => void drop(d) },
                ]}
              >
                <Ellipsis />
              </Menu>
            </div>
            <div className="noteFoot">
              <small>{[d.machine, relative(d.at)].filter(Boolean).join(" · ")}</small>
            </div>
          </li>
        ))}
      </ul>
      {found.length > most && (
        <Button wide onClick={() => raise(most + 60)}>
          Xem thêm {Math.min(60, found.length - most)} việc
        </Button>
      )}
    </>
  );
}
// A note leaves at once, and comes back as easily.
export async function forget({ act, call }: Room, id: string) {
  const change = (remove: boolean) => act(() => call("note", { id, remove }));
  if (await change(true)) toast("Đã bỏ ghi nhớ", "good", { label: "Hoàn tác", run: () => void change(false) });
}

// A kept answer is written in Markdown and may fill the whole panel. A long one
// shows its first lines, without the signs.
export const gist = (text: string) =>
  text
    .replace(/^[ \t]*(?:```.*|\|?(?:[ \t]*:?-{3,}:?[ \t]*\|?)+)[ \t]*$/gm, "")
    .replace(/^[ \t]*(?:#{1,6}|>|[-*+]|\|)[ \t]+/gm, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/[ \t]*\|[ \t]*$/gm, "")
    .replace(/[ \t]*\|[ \t]*/g, " · ")
    .replace(/\n\s*\n/g, "\n")
    .trim();
function Text({ text }: { text: string }) {
  const [open, show] = useState(false);
  const long = text.length > 180 || text.split("\n").length > 4,
    signs = gist(text) !== text.trim();
  return (
    <div>
      {long && !open ? (
        <p className="brief">{gist(text)}</p>
      ) : signs ? (
        <div className="prose small">
          <Prose text={text} labels={[]} />
        </div>
      ) : (
        <p>{text}</p>
      )}
      {long && (
        <Button size="s" kind="quiet" aria-expanded={open} onClick={() => show(!open)}>
          {open ? "Thu gọn" : "Xem thêm"}
        </Button>
      )}
    </div>
  );
}

function Editor({
  jot: { text, always },
  write,
  changed,
  busy,
  save,
  close,
}: {
  jot: Jot;
  write: (next: Jot) => void;
  changed: boolean;
  busy: boolean;
  save: () => void;
  close: () => void;
}) {
  return (
    <form
      className="noteEditor"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) save();
      }}
      // What was written stays until "Hủy" or "Lưu", also when the panel closes.
      onKeyDown={(e) => e.key === "Escape" && !changed && (e.stopPropagation(), close())}
    >
      <Area
        label="Nội dung cần nhớ"
        hideLabel
        autoFocus={!changed}
        rows={4}
        maxLength={6000}
        placeholder="Ví dụ: Giá luôn lưu bằng số nguyên theo đồng."
        value={text}
        onChange={(text) => write({ text, always })}
      />
      <Switch
        checked={always}
        onChange={(always) => write({ text, always })}
        label="Luôn áp dụng"
        hint="Gửi kèm mọi tin nhắn. Tắt thì chỉ dùng khi liên quan."
      />
      <div className="editorActs">
        <Button size="s" onClick={close}>
          Hủy
        </Button>
        <Button size="s" kind="primary" type="submit" busy={busy} disabled={!text.trim()}>
          Lưu
        </Button>
      </div>
    </form>
  );
}
