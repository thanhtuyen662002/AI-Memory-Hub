// "Ghi nhớ": what the AIs know about this project without being told again.
import { useMemo, useState } from "react";
import { Bookmark, Ellipsis, Plus } from "lucide-react";
import { finds, relative, type Note } from "./hub";
import type { Room } from "./room-state";
import { Area, Badge, Button, Empty, Fold, Menu, SearchBox, Switch, ask, toast } from "./ui";

export function Memory({ room, open }: { room: Room; open: (task: string, row?: string) => void }) {
  const [adding, add] = useState(false),
    [editing, edit] = useState(""),
    [query, search] = useState("");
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
  async function remove(n: Note) {
    if (await change(n.id, { remove: true }))
      toast("Đã bỏ ghi nhớ", "good", { label: "Hoàn tác", run: () => void change(n.id, { remove: false }) });
  }
  const settle = (list: Note[], use: boolean) => room.act(() => room.call("note", { ids: list.map((n) => n.id), use }));
  return (
    <div className="memory">
      {(total > 8 || query) && <SearchBox label="Tìm trong ghi nhớ" value={query} onChange={search} />}
      {adding ? (
        <Editor
          busy={room.busy}
          close={() => add(false)}
          save={async (v) => {
            if (await room.act(() => room.call("note", v))) add(false);
          }}
        />
      ) : (
        <Button wide icon={<Plus />} onClick={() => add(true)}>
          Thêm ghi nhớ
        </Button>
      )}
      {!!waiting.length && (
        <Fold title={"Gợi ý cũ chưa chọn · " + waiting.length} className="noteFold">
          <div className="suggestActs">
            <Button size="s" disabled={room.busy} onClick={() => settle(waiting, true)}>
              Dùng tất cả
            </Button>
            <Button
              size="s"
              disabled={room.busy}
              onClick={async () => {
                if (await ask({ title: "Bỏ " + waiting.length + " gợi ý?", action: "Bỏ " + waiting.length + " gợi ý", danger: true }))
                  void settle(waiting, false);
              }}
            >
              Bỏ tất cả
            </Button>
          </div>
          <ul className="notes">
            {waiting.map((n) => (
              <li className="note" key={n.id}>
                <p>{n.text}</p>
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
      {!kept.length && !adding && (
        <Empty icon={<Bookmark />} title={query ? "Không có ghi nhớ phù hợp" : "Chưa có ghi nhớ"}>
          {!query && <p>Bấm dấu trang dưới một câu trả lời để giữ lại, hoặc nhắn “Hãy nhớ…”.</p>}
        </Empty>
      )}
      <ul className="notes" aria-label="Ghi nhớ">
        {kept.map((n) =>
          editing === n.id ? (
            <li key={n.id}>
              <Editor
                note={n}
                busy={room.busy}
                close={() => edit("")}
                save={async (v) => {
                  if (await change(n.id, v)) edit("");
                }}
              />
            </li>
          ) : (
            <li className="note" key={n.id}>
              <div className="noteText">
                <p>{n.text}</p>
                <Menu
                  size="s"
                  label="Tùy chọn ghi nhớ"
                  items={[
                    { label: "Sửa", run: () => edit(n.id) },
                    { label: "Luôn áp dụng", checked: n.always, run: () => void change(n.id, { always: !n.always }) },
                    { label: "Dùng cho mọi dự án", checked: n.shared, run: () => void change(n.id, { shared: !n.shared }) },
                    !!n.task && n.project === room.project && { label: "Mở cuộc trò chuyện gốc", run: () => open(n.task!) },
                    { label: "Bỏ ghi nhớ", danger: true, apart: true, run: () => void remove(n) },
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
          ),
        )}
      </ul>
      {!!dropped.length && (
        <Fold title={"Đã bỏ · " + dropped.length} className="noteFold">
          <ul className="notes">
            {dropped.map((n) => (
              <li className="note" key={n.id}>
                <p>{n.text}</p>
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

function Editor({
  note,
  busy,
  save,
  close,
}: {
  note?: Note;
  busy: boolean;
  save: (v: { text: string; always: boolean }) => void;
  close: () => void;
}) {
  const [text, write] = useState(note?.text || ""),
    [always, set] = useState(note?.always ?? false);
  return (
    <form
      className="noteEditor"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) save({ text: text.trim(), always });
      }}
      onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), close())}
    >
      <Area
        label="Nội dung cần nhớ"
        hideLabel
        autoFocus
        rows={4}
        maxLength={6000}
        placeholder="Ví dụ: Giá luôn lưu bằng số nguyên theo đồng."
        value={text}
        onChange={write}
      />
      <Switch checked={always} onChange={set} label="Luôn áp dụng" hint="Gửi kèm mọi tin nhắn. Tắt thì chỉ dùng khi liên quan." />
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
