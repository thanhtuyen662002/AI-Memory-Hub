// What only the owner can decide about synced files: which of two versions
// stays, whether a large change goes on, and what to bring back.
import { useCallback, useEffect, useState } from "react";
import { History, RotateCcw } from "lucide-react";
import { day, problem } from "./hub";
import { Group, Line, Lines } from "./settings-parts";
import type { Conflict, Held, MirrorState } from "./sync-words";
import { Button, Check, Dialog, Empty, Fold, Notice, Select, Waiting, ask, toast } from "./ui";

export type FileCall = (action: string, args?: Record<string, unknown>) => Promise<any>;
type Versions = {
  local?: string;
  cloud?: string;
  localHash: string | null;
  cloudHash: string | null;
};
const kinds: Record<Conflict["kind"], { why: string; local: string; cloud: string }> = {
  both: {
    why: "Tệp này đã đổi ở cả hai bên.",
    local: "Dùng bản trên máy này",
    cloud: "Dùng bản trên VPS",
  },
  localGone: {
    why: "Tệp đã bị xóa trên máy này nhưng vẫn còn trên VPS.",
    local: "Xóa cả bản trên VPS",
    cloud: "Lấy lại từ VPS",
  },
  cloudGone: {
    why: "Tệp không còn trên VPS nhưng vẫn còn trên máy này.",
    local: "Đưa lại lên VPS",
    cloud: "Chỉ giữ trên máy này",
  },
};

// Split two texts into the shared start, the changed middle and the shared end.
function changed(a = "", b = "") {
  const x = a.split("\n"),
    y = b.split("\n");
  let head = 0,
    tail = 0;
  while (head < x.length && head < y.length && x[head] === y[head]) head++;
  while (tail < x.length - head && tail < y.length - head && x[x.length - 1 - tail] === y[y.length - 1 - tail]) tail++;
  return { head, tail };
}
function Version({ label, text, head, tail }: { label: string; text?: string; head: number; tail: number }) {
  if (text === undefined) return <p className="versionText none">Không có tệp ở đây.</p>;
  const lines = text.split("\n"),
    end = lines.length - tail,
    from = Math.max(0, head - 3),
    to = Math.min(lines.length, end + 3);
  return (
    <pre className="versionText" tabIndex={0} aria-label={label}>
      {from > 0 && <i>{"… " + from + " dòng giống nhau\n"}</i>}
      {lines.slice(from, head).map((l) => l + "\n")}
      {end > head && <mark>{lines.slice(head, end).join("\n") + "\n"}</mark>}
      {lines.slice(end, to).map((l) => l + "\n")}
      {to < lines.length && <i>{"… " + (lines.length - to) + " dòng giống nhau"}</i>}
    </pre>
  );
}
// One file at a time. After a choice the next one comes by itself.
export function Choose({
  mirror,
  call,
  reload,
  close,
}: {
  mirror: MirrorState;
  call: FileCall;
  reload: () => Promise<unknown>;
  close: () => void;
}) {
  const { conflicts } = mirror;
  const [path, go] = useState(conflicts[0]?.path),
    [seen, show] = useState<Versions>(),
    [error, fail] = useState(""),
    [same, repeat] = useState(false),
    [busy, wait] = useState("");
  const now = conflicts.find((c) => c.path === path) || conflicts[0];
  const alike = conflicts.filter((c) => c !== now && c.kind === now?.kind);
  useEffect(() => {
    if (!now) return close();
    let current = true;
    show(undefined);
    call("mirrorView", { path: now.path }).then(
      (v) => current && show(v),
      (e) => current && fail(problem(e)),
    );
    return () => {
      current = false;
    };
    // Loaded again when either side changes while the owner reads.
  }, [now?.path, now?.local, now?.cloud]);
  if (!now) return null;
  async function pick(keep: "local" | "cloud") {
    if (!seen) return;
    wait(keep);
    fail("");
    try {
      await call("mirrorPick", { path: now.path, keep, local: seen.localHash, cloud: seen.cloudHash, confirm: true });
      // Files that were not opened: the choice is bound to what the list showed.
      if (same)
        for (const c of alike)
          await call("mirrorPick", { path: c.path, keep, local: c.local, cloud: c.cloud, confirm: true });
      if (conflicts.length === (same ? alike.length + 1 : 1)) toast("Đã xử lý xong các tệp khác nhau.");
    } catch (e) {
      fail(problem(e));
    }
    await reload();
    wait("");
  }
  const kind = kinds[now.kind],
    lines = seen && changed(seen.local, seen.cloud);
  return (
    <Dialog title="Chọn bản cần giữ" size="xl" close={close} locked={!!busy}>
      {conflicts.length > 1 ? (
        <Select
          label={"Còn " + conflicts.length + " tệp cần chọn"}
          value={now.path}
          options={conflicts.map((c) => ({ value: c.path, label: c.path }))}
          onChange={go}
          disabled={!!busy}
        />
      ) : (
        <b className="filePath">{now.path}</b>
      )}
      <p>{kind.why}</p>
      {error && <Notice tone="bad">{error}</Notice>}
      <div className="versions">
        {(["local", "cloud"] as const).map((side) => (
          <section key={side}>
            <h3>{side === "local" ? "Trên máy này" : "Trên VPS"}</h3>
            {seen && lines ? (
              <Version label={side === "local" ? "Bản trên máy này" : "Bản trên VPS"} text={seen[side]} {...lines} />
            ) : (
              <div className="versionText">{!error && <Waiting lines={4} />}</div>
            )}
            <Button
              wide
              kind={side === "local" && now.kind === "localGone" ? "danger" : "plain"}
              busy={busy === side}
              disabled={!seen || !!busy}
              onClick={() => void pick(side)}
            >
              {kind[side]}
            </Button>
          </section>
        ))}
      </div>
      {!!alike.length && (
        <Check checked={same} onChange={repeat} disabled={!!busy} label={"Làm giống vậy với " + alike.length + " tệp còn lại"} />
      )}
      <p className="faint">
        {now.kind === "cloudGone"
          ? "Tệp trên máy này luôn được giữ."
          : "Bản bị thay được lưu trên máy này để khôi phục khi cần."}
      </p>
    </Dialog>
  );
}

const directions: [Held["side"], boolean, (n: number) => string][] = [
  ["vps", true, (n) => "Xóa " + n + " tệp trên VPS và các máy khác"],
  ["vps", false, (n) => "Gửi " + n + " tệp lên VPS"],
  ["here", true, (n) => "Xóa " + n + " tệp trên máy này"],
  ["here", false, (n) => "Ghi " + n + " tệp vào máy này"],
];
// Many files changed at once. Nothing was written, sent or deleted yet.
export function HeldFiles({
  mirror: m,
  busy,
  disabled,
  run,
}: {
  mirror: MirrorState;
  busy: string;
  disabled: boolean;
  run: (what: string, action: string, args: Record<string, unknown>, done: string) => void;
}) {
  const list = m.heldList || [],
    gone = list.filter((f) => f.gone).length,
    here = list.some((f) => f.side === "here"),
    there = list.some((f) => f.side === "vps");
  return (
    <div className="held">
      {directions.map(([side, remove, words]) => {
        const files = list.filter((f) => f.side === side && !!f.gone === remove);
        return (
          !!files.length && (
            <Fold key={side + remove} title={words(files.length)} open={files.length < 9}>
              <ul className="fileList">
                {files.map((f) => (
                  <li key={f.path}>{f.path}</li>
                ))}
              </ul>
            </Fold>
          )
        );
      })}
      {m.held > list.length && !!list.length && <p className="faint">Và {m.held - list.length} tệp khác.</p>}
      <div className="acts">
        <Button
          kind={gone ? "danger" : "plain"}
          busy={busy === "apply"}
          disabled={disabled}
          onClick={() =>
            m.heldList
              ? run("apply", "mirrorHeld", { choice: "apply", confirm: true }, "Đã đồng bộ các tệp này.")
              : run("apply", "mirrorNow", { confirm: true }, "Đã đồng bộ các tệp này.")
          }
        >
          {gone && gone === m.held ? "Xóa " + gone + " tệp" : "Đồng bộ " + m.held + " tệp" + (gone ? ", xóa " + gone : "")}
        </Button>
        {m.heldList && (
          <Button
            busy={busy === "back"}
            disabled={disabled}
            onClick={() => run("back", "mirrorHeld", { choice: "back", confirm: true }, "Đã giữ lại các tệp như trước.")}
          >
            {here && there ? "Bỏ các thay đổi này" : here ? "Giữ bản trên máy này" : "Lấy lại bản từ VPS"}
          </Button>
        )}
      </div>
    </div>
  );
}

type Copy = { id: string; at: number; reason: string; paths: string[] };
// Kept on this PC before a file was replaced or deleted.
export function Copies({ name, call, close }: { name: string; call: FileCall; close: () => void }) {
  const [items, list] = useState<Copy[]>(),
    [error, fail] = useState(""),
    [busy, wait] = useState("");
  const load = useCallback(() => call("mirrorHistory").then((v) => list(v.items), (e) => fail(problem(e))), []);
  useEffect(() => void load(), []);
  async function restore(c: Copy, paths: string[], key: string) {
    const what = paths.length > 1 ? paths.length + " tệp" : paths[0];
    const yes = await ask({
      title: "Khôi phục " + what + "?",
      text:
        "Bản lúc " +
        day(c.at) +
        " thay bản đang có trên máy này. Bản đang có được lưu trước. VPS và các máy khác cũng nhận bản này.",
      action: "Khôi phục",
    });
    if (!yes) return;
    wait(key);
    fail("");
    try {
      for (const path of paths) await call("mirrorRestore", { id: c.id, path, confirm: true });
      toast("Đã khôi phục " + what + ".");
    } catch (e) {
      fail(problem(e));
    }
    await load();
    wait("");
  }
  const back = (c: Copy, paths: string[], key: string, text: string) => (
    <Button
      size="s"
      icon={<RotateCcw />}
      busy={busy === key}
      disabled={!!busy}
      aria-label={"Khôi phục " + (paths.length > 1 ? paths.length + " tệp" : paths[0]) + ", bản lúc " + day(c.at)}
      onClick={() => void restore(c, paths, key)}
    >
      {text}
    </Button>
  );
  return (
    <Dialog title={"Bản đã lưu · " + name} close={close} locked={!!busy}>
      <p>Hub giữ một bản trên máy này mỗi khi sắp thay hoặc xóa tệp.</p>
      {error && <Notice tone="bad">{error}</Notice>}
      {!items ? (
        !error && <Waiting />
      ) : items.length ? (
        <Group>
          <Lines label="Bản đã lưu">
            {items.map((c) =>
              c.paths.length === 1 ? (
                <Line key={c.id} title={c.paths[0]} hint={day(c.at) + " · " + c.reason}>
                  {back(c, c.paths, c.id, "Khôi phục")}
                </Line>
              ) : (
                <Line
                  key={c.id}
                  title={c.reason}
                  hint={day(c.at)}
                  below={
                    <Fold title={c.paths.length + " tệp"}>
                      <ul className="fileList">
                        {c.paths.map((path) => (
                          <li key={path}>
                            <span>{path}</span>
                            {back(c, [path], c.id + path, "Khôi phục")}
                          </li>
                        ))}
                      </ul>
                    </Fold>
                  }
                >
                  {back(c, c.paths, c.id, "Khôi phục cả " + c.paths.length + " tệp")}
                </Line>
              ),
            )}
          </Lines>
        </Group>
      ) : (
        <Empty icon={<History />} title="Chưa có bản nào">
          <span>Hub chưa phải thay hay xóa tệp nào của dự án này.</span>
        </Empty>
      )}
    </Dialog>
  );
}
