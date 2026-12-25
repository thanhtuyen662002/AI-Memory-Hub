// Things opened from a conversation: a file, and what a run changed.
import { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { bytesOf, download, problem, textOf, type Call, type Row } from "./hub";
import { Badge, Button, Dialog, Fold, Notice, Waiting } from "./ui";

export function FileView({ e, call, close }: { e: Row; call: Call; close: () => void }) {
  const [bytes, take] = useState<Uint8Array<ArrayBuffer>>(),
    [error, fail] = useState("");
  useEffect(() => {
    let current = true;
    call("artifact", { ref: e.id }).then(
      (r) => current && take(bytesOf(r.data)),
      (x) => current && fail(problem(x)),
    );
    return () => void (current = false);
  }, [e.id, call]);
  const text = useMemo(() => bytes && textOf(bytes), [bytes]);
  return (
    <Dialog
      title={e.name || "Tệp"}
      size="l"
      close={close}
      foot={
        <Button icon={<Download />} disabled={!bytes} onClick={() => download(e.name || "tep.txt", bytes!)}>
          Tải xuống
        </Button>
      }
    >
      {error && <Notice tone="bad">{error}</Notice>}
      {!bytes && !error && <Waiting lines={6} />}
      {text !== undefined && (
        <pre className="fileText" tabIndex={0}>
          {text}
        </pre>
      )}
      {bytes && text === undefined && <p>Tệp này không xem trước được. Tải xuống để mở.</p>}
    </Dialog>
  );
}

const actionNames = {move:"Chuyển hoặc đổi tên",delete:"Xóa",mkdir:"Tạo thư mục",binary:"Thay tệp nhị phân"};
type Change = { action?:keyof typeof actionNames; from?:string; preview?:string; masked?:boolean; path: string; before: string | null; after: string | null };
type Part = { kind: "same" | "add" | "cut" | "skip"; lines: string[]; a: number; b: number };
// The shortest edit between two texts, line by line. Equal ends are cut off
// first, so a small change in a long file stays cheap.
export function compare(before: string, after: string): Part[] {
  const a = before.replaceAll("\r\n", "\n").split("\n"),
    b = after.replaceAll("\r\n", "\n").split("\n");
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a.at(-1 - tail) === b.at(-1 - tail)) tail++;
  const x = a.slice(head, a.length - tail),
    y = b.slice(head, b.length - tail);
  const steps: ["same" | "add" | "cut", string][] = a.slice(0, head).map((l) => ["same", l]);
  if (x.length * y.length > 4e6) steps.push(...x.map((l) => ["cut", l] as (typeof steps)[0]), ...y.map((l) => ["add", l] as (typeof steps)[0]));
  else {
    const w = y.length + 1,
      best = new Uint32Array((x.length + 1) * w);
    for (let i = x.length - 1; i >= 0; i--)
      for (let j = y.length - 1; j >= 0; j--)
        best[i * w + j] = x[i] === y[j] ? best[(i + 1) * w + j + 1] + 1 : Math.max(best[(i + 1) * w + j], best[i * w + j + 1]);
    let i = 0,
      j = 0;
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) steps.push(["same", x[i++]]), j++;
      else if (i < x.length && (j === y.length || best[(i + 1) * w + j] >= best[i * w + j + 1])) steps.push(["cut", x[i++]]);
      else steps.push(["add", y[j++]]);
    }
  }
  steps.push(...a.slice(a.length - tail).map((l) => ["same", l] as (typeof steps)[0]));
  const parts: Part[] = [];
  let na = 1,
    nb = 1;
  for (const [kind, line] of steps) {
    if (parts.at(-1)?.kind !== kind) parts.push({ kind, lines: [], a: na, b: nb });
    parts.at(-1)!.lines.push(line);
    if (kind !== "add") na++;
    if (kind !== "cut") nb++;
  }
  // Keep three lines around every change and fold the rest.
  return parts.flatMap((p, i): Part[] => {
    if (p.kind !== "same") return [p];
    const top = i ? 3 : 0,
      end = i < parts.length - 1 ? 3 : 0;
    if (p.lines.length <= top + end + 1) return [p];
    const n = p.lines.length;
    return [
      { ...p, lines: p.lines.slice(0, top) },
      { ...p, kind: "skip" as const, lines: p.lines.slice(top, n - end) },
      { ...p, lines: p.lines.slice(n - end), a: p.a + n - end, b: p.b + n - end },
    ].filter((x) => x.lines.length);
  });
}
function Diff({ f }: { f: Change }) {
  const parts = useMemo(() => compare(f.before ?? "", f.after ?? ""), [f]);
  if (f.before === null) return <pre className="fileText" tabIndex={0}>{f.after}</pre>;
  return (
    <div className="diff" role="group" aria-label={"Thay đổi trong " + f.path} tabIndex={0}>
      {parts.map((p, i) =>
        p.kind === "skip" ? (
          <p key={i}>{p.lines.length} dòng không đổi</p>
        ) : (
          <pre key={i} className={p.kind}>
            {p.lines.map((l, n) => (
              <span key={n}>
                <i aria-hidden="true">{(p.kind === "cut" ? p.a : p.b) + n}</i>
                <b aria-label={p.kind === "add" ? "Thêm" : p.kind === "cut" ? "Bỏ" : undefined}>
                  {p.kind === "add" ? "+" : p.kind === "cut" ? "−" : " "}
                </b>
                {l || " "}
              </span>
            ))}
          </pre>
        ),
      )}
    </div>
  );
}
export function Changes({ e, undone, call, close, drop }: { e: Row; undone?: boolean; drop:(e:Row)=>void; call: Call; close: () => void }) {
  const [v, take] = useState<{ files: Change[]; problems?: string[] }>(),
    [error, fail] = useState(""),
    [saving, setSaving] = useState(false);
  const save = async () => {
    if (saving) return;
    setSaving(true);
    fail("");
    try {
      await call("saveDraft", { id:e.id, confirmed:true, ...(e.savable && {anyway:true}), masked:v?.files.some(f=>f.masked) });
      close();
    } catch (x) {
      fail(problem(x));
    } finally {
      setSaving(false);
    }
  };
  useEffect(() => {
    let current = true;
    call("changes", { id: e.id }).then(
      (r) => current && take(r),
      (x) => current && fail(problem(x)),
    );
    return () => void (current = false);
  }, [e.id, call]);
  return (
    <Dialog title={e.draft ? "Bản nháp chưa lưu" : undone ? "Thay đổi đã hoàn tác" : "Những gì đã thay đổi"} size="xl" close={close}>
      {error && <Notice tone="bad">{error}</Notice>}
      {!v && !error && <Waiting lines={6} />}
      {!!v?.problems?.length && (
        <Notice tone="warn" quiet>
          <ul className="missing">
            {v.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </Notice>
      )}
      {v && v.files.length>500 && <Notice tone="warn">Hơn 500 tệp sẽ thay đổi. Hãy kiểm tra trước khi lưu.</Notice>}
      {e.draft && v?.files.some(f=>f.masked) && <Notice tone="warn">Có dòng chứa mật khẩu đã che. Bấm Lưu tại đây để xác nhận thay đổi. Hub giữ nguyên giá trị thật.</Notice>}
      {!!v?.files.length && e.savable && e.draft && (
        <Notice tone="warn">AI phản biện chưa đồng ý hoặc chưa trả lời. Phần kiểm thử không còn lỗi. Hãy xem kỹ thay đổi, bạn vẫn có thể lưu và hoàn tác sau.</Notice>
      )}
      {!!v?.files.length && (e.ready || e.savable) && e.draft && (
        <div className="outcomeActs">
          <Button kind="primary" disabled={saving} onClick={save}>{saving ? "Đang lưu…" : e.savable ? "Vẫn lưu" : "Lưu"}</Button>
          <Button disabled={saving} onClick={()=>{close();drop(e);}}>Bỏ</Button>
          <span className="faint">{v.files.length} tệp thay đổi · Có thể hoàn tác sau khi lưu</span>
        </div>
      )}
      <div className="changed">
        {v?.files.map((f, i) => (
          <Fold
            key={f.path}
            open={i < 3}
            title={<code dir="ltr">{f.path}</code>}
            side={f.action ? <Badge tone={f.action==="delete" ? "bad" : "info"}>{actionNames[f.action]}</Badge> : f.before === null ? <Badge tone="good">Tạo mới</Badge> : f.after === null ? <Badge tone="bad">Đã xóa</Badge> : undefined}
          >
            {f.from && <p>Từ <code>{f.from}</code></p>}
            {f.preview && <img alt={"Xem trước "+f.path} src={f.preview} style={{maxWidth:"100%",maxHeight:320}}/>}
            {f.action!=="mkdir" && <Diff f={f} />}
          </Fold>
        ))}
      </div>
      {v && !v.files.length && <p>Không có thay đổi nào.</p>}
    </Dialog>
  );
}
