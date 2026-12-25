// Where a file or a note came from: the turn, who worked in it, with which
// session, on which commit. Only a machine that runs the AIs knows it.
import { useEffect, useState } from "react";
import { FileClock, MessagesSquare } from "lucide-react";
import { finds, problem, relative, type Call } from "./hub";
import { when } from "./feed";
import { title as makers } from "./marks";
import type { Room } from "./room-state";
import { Group } from "./settings-parts";
import { Badge, Button, Dialog, Fold, Notice, SearchBox, Waiting } from "./ui";

export type Asked = { path: string } | { note: string };
type Turn = {
  id: string; task: string; at: number; title: string; state: string; files: string[];
  pc?: string; folder?: string; commit?: string; undone?: boolean; window?: boolean;
  people: { name: string; agent: string; model?: string }[];
  sessions?: { agent: string; id: string }[];
  test?: { ok: boolean; text: string };
};
type Found = { turns: Turn[]; by?: string; at?: number; machine?: boolean };

export function Origin({ asked, call, open, close }: { asked: Asked; call: Call; open: (task: string) => void; close: () => void }) {
  const [v, take] = useState<Found>(),
    [error, fail] = useState(""),
    key = JSON.stringify(asked),
    path = "path" in asked ? asked.path : "";
  useEffect(() => {
    let current = true;
    call("trace", JSON.parse(key)).then(
      (r) => current && take(r as Found),
      (e) => current && fail(problem(e)),
    );
    return () => void (current = false);
  }, [key, call]);
  return (
    <Dialog title={path ? "Lịch sử của tệp" : "Ghi nhớ này đến từ đâu"} close={close}>
      <div className="origin">
        {path && <code dir="ltr">{path}</code>}
        {error && <Notice tone="bad">{error}</Notice>}
        {!v && !error && <Waiting lines={4} />}
        {v && !v.turns.length && (
          <p>
            {path
              ? "Hub chưa ghi lượt nào sửa tệp này."
              : v.machine
                ? "Cuộc trò chuyện gốc nằm trên máy khác. " + (v.by || "") + " ghi lại " + relative(v.at || 0) + "."
                : v.by === "Bạn"
                  ? "Bạn tự viết điều này, " + relative(v.at || 0) + "."
                  : "Cuộc trò chuyện gốc không còn trên máy này."}
          </p>
        )}
        <ul>
          {v?.turns.map((t) => (
            <li key={t.id}>
              <div className="originHead">
                <b>{t.title}</b>
                {t.undone && <Badge>Đã hoàn tác</Badge>}
                {t.test && <Badge tone={t.test.ok ? "good" : "bad"}>{t.test.ok ? "Kiểm thử đạt" : "Kiểm thử chưa đạt"}</Badge>}
              </div>
              <p>{[when(t.at), ...t.people.map((x) => x.name + (x.model ? " (" + x.model + ")" : ""))].join(" · ")}</p>
              <Fold title="Chi tiết của lượt" className="originMore">
                <dl>
                  {t.pc && <><dt>Máy</dt><dd>{t.pc}</dd></>}
                  {t.folder && <><dt>Thư mục</dt><dd dir="ltr">{t.folder}</dd></>}
                  {t.commit && <><dt>Commit</dt><dd><code>{t.commit.slice(0, 12)}</code></dd></>}
                  {!!t.sessions?.length && <><dt>Phiên</dt><dd>{t.sessions.map((s) => <span key={s.id}>{makers[s.agent] || s.agent} <code>{s.id}</code></span>)}</dd></>}
                  {!!t.files.length && <><dt>Tệp</dt><dd dir="ltr">{t.files.slice(0, 30).join(", ") + (t.files.length > 30 ? " …" : "")}</dd></>}
                  {t.window && <><dt>Cách làm</dt><dd>Cửa sổ toàn quyền</dd></>}
                </dl>
              </Fold>
              <Button size="s" icon={<MessagesSquare />} onClick={() => (close(), open(t.task))}>
                Mở cuộc trò chuyện
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}

// The files that AIs changed in this project, the last one first.
export function Edited({ room }: { room: Room }) {
  const [v, take] = useState<{ files: { path: string; at: number; turns: number }[]; count: number }>(),
    [text, search] = useState(""),
    [asked, show] = useState<Asked>(),
    { call, project } = room;
  useEffect(() => {
    let current = true;
    call("trace", {}).then((r) => current && take(r as typeof v), () => {});
    return () => void (current = false);
  }, [call, project]);
  if (!v?.files.length) return null;
  const found = v.files.filter((f) => finds(f.path, text));
  return (
    <Group title={"Tệp AI đã sửa · " + v.count} hint="Bấm vào một tệp để xem lượt nào đã sửa, bằng tài khoản và phiên nào.">
      {v.files.length > 8 && <SearchBox label="Tìm tệp đã sửa" value={text} onChange={search} />}
      <ul className="editedFiles" aria-label="Tệp AI đã sửa">
        {found.slice(0, 60).map((f) => (
          <li key={f.path}>
            <button type="button" onClick={() => show({ path: f.path })}>
              <FileClock aria-hidden="true" />
              <span dir="ltr">{f.path}</span>
              <small>{(f.turns > 1 ? f.turns + " lượt · " : "") + relative(f.at)}</small>
            </button>
          </li>
        ))}
      </ul>
      {!found.length && <p className="faint">Không có tệp phù hợp.</p>}
      {asked && <Origin asked={asked} call={call} close={() => show(undefined)} open={(task) => (room.pick(task), void (location.hash = "#work/" + task))} />}
    </Group>
  );
}
