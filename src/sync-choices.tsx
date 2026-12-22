// What only the owner can decide about synced files: which of two versions
// stays, whether a large change goes on, and what to bring back.
import { useCallback, useEffect, useState } from "react";
import { History, RotateCcw } from "lucide-react";
import { day, problem } from "./hub";
import { Group, Line, Lines } from "./settings-parts";
import { compared, type Conflict, type Held, type MirrorState, type Part } from "./sync-words";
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

// Only lines that the other version does not have are marked.
function Version({ label, text, parts }: { label: string; text?: string; parts?: Part[] }) {
  if (text === undefined) return <p className="versionText none">Không có tệp ở đây.</p>;
  return (
    <pre className="versionText" tabIndex={0} aria-label={label}>
      {(parts || [{ text } as Part]).map((p, i) =>
        p.hidden ? (
          <i key={i}>{"… " + p.hidden + " dòng giống nhau\n"}</i>
        ) : p.changed ? (
          <mark key={i}>{p.text + "\n"}</mark>
        ) : (
          p.text + "\n"
        ),
      )}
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
    lines = seen?.local !== undefined && seen.cloud !== undefined ? compared(seen.local, seen.cloud) : undefined;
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
            {seen ? (
              <Version label={side === "local" ? "Bản trên máy này" : "Bản trên VPS"} text={seen[side]} parts={lines?.[side]} />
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
    of = (side: Held["side"], remove: boolean) => list.filter((f) => f.side === side && !!f.gone === remove),
    // The list can be cut, the numbers are of all files.
    count = (side: Held["side"], remove: boolean) => m.heldCount?.[side][remove ? "gone" : "change"] ?? of(side, remove).length,
    gone = count("here", true) + count("vps", true),
    here = count("here", true) + count("here", false) > 0,
    there = count("vps", true) + count("vps", false) > 0;
  return (
    <div className="held">
      {directions.map(([side, remove, words]) => {
        const files = of(side, remove),
          n = count(side, remove);
        return (
          !!n && (
            <Fold key={side + remove} title={words(n)} open={n < 9}>
              <ul className="fileList">
                {files.map((f) => (
                  <li key={f.path}>{f.path}</li>
                ))}
              </ul>
              {n > files.length && <p className="faint">Và {n - files.length} tệp khác.</p>}
            </Fold>
          )
        );
      })}
      {!m.heldCount && m.held > list.length && !!list.length && <p className="faint">Và {m.held - list.length} tệp khác.</p>}
      <div className="acts">
        <Button
          kind={gone ? "danger" : "plain"}
          busy={busy === "apply"}
          disabled={disabled}
          onClick={() =>
            m.heldList
              ? run("apply", "mirrorHeld", { choice: "apply", confirm: true, seen: m.heldId }, "Đã đồng bộ các tệp này.")
              : run("apply", "mirrorNow", { confirm: true }, "Đã đồng bộ các tệp này.")
          }
        >
          {gone && gone === m.held
            ? "Xóa " + gone + " tệp" + (here && there ? "" : here ? " trên máy này" : " trên VPS")
            : "Đồng bộ " + m.held + " tệp" + (gone ? ", xóa " + gone : "")}
        </Button>
        {m.heldList && (
          <Button
            busy={busy === "back"}
            disabled={disabled}
            onClick={() => run("back", "mirrorHeld", { choice: "back", confirm: true, seen: m.heldId }, "Đã giữ lại các tệp như trước.")}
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
  const line = (c: Copy) =>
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
    );
  return (
    <Dialog title={"Bản đã lưu · " + name} close={close} locked={!!busy}>
      <p>Hub giữ một bản trên máy này mỗi khi sắp thay hoặc xóa tệp.</p>
      {error && <Notice tone="bad">{error}</Notice>}
      {!items ? (
        !error && <Waiting />
      ) : items.length ? (
        <Group>
          <Lines label="Bản đã lưu">{items.slice(0, 20).map(line)}</Lines>
          {items.length > 20 && (
            <Fold title={"Xem thêm " + (items.length - 20) + " bản cũ hơn"}>
              <Lines label="Bản cũ hơn">{items.slice(20).map(line)}</Lines>
            </Fold>
          )}
        </Group>
      ) : (
        <Empty icon={<History />} title="Chưa có bản nào">
          <span>Hub chưa phải thay hay xóa tệp nào của dự án này.</span>
        </Empty>
      )}
    </Dialog>
  );
}
