// "Ghi nhớ": what the AIs know about this project without being told again.
import { useMemo, useState } from "react";
import { Bookmark, Ellipsis, Plus } from "lucide-react";
import { Prose } from "./feed";
import { finds, relative, type Note } from "./hub";
import type { Jot, Room } from "./room-state";
import { Area, Badge, Button, Empty, Fold, Menu, SearchBox, Switch, ask } from "./ui";

export function Memory({ room, open, forget }: { room: Room; open: (task: string, row?: string) => void; forget: (id: string) => void }) {
  const [query, search] = useState("");
  const { jots, jotDown } = room;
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
    dropped = (room.data?.dropped || []).filter((n) => finds(n.text, query));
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
  const fresh = jots();
  return (
    <div className="memory">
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
      {!kept.length && !fresh && (
        <Empty icon={<Bookmark />} title={query ? "Không có ghi nhớ phù hợp" : "Chưa có ghi nhớ"}>
          {!query && <p>Bấm dấu trang dưới một câu trả lời để giữ lại, hoặc nhắn “Hãy nhớ…”.</p>}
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
                    !!n.task && n.project === room.project && { label: "Mở cuộc trò chuyện gốc", run: () => open(n.task!) },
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
