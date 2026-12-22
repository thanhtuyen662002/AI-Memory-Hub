// Files and folders on their way to the VPS: shown first, sent after one press.
import { useEffect, useState, type DragEvent } from "react";
import { cap, compare, most, pathIssue, refused, sort, type Left, type Pick, type Text } from "./file-rules";
import { Button, Dialog, Fold, Notice, Switch, Waiting, toast } from "./ui";
import { said, type VpsState } from "./vps";
import { sha256 } from "./windows";

export function choose(folder: boolean) {
  return new Promise<Pick[]>((done) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.webkitdirectory = folder;
    input.onchange = () => done([...(input.files || [])].map((file) => ({ path: file.webkitRelativePath || file.name, file })));
    input.click();
  });
}
// The list of a drop is gone after the first wait, so everything is taken at once.
export function dropped(e: DragEvent): Promise<Pick[]> {
  const items = [...e.dataTransfer.items].map((x) => x.webkitGetAsEntry());
  const walk = async (x: FileSystemEntry | null, parent = ""): Promise<Pick[]> => {
    if (!x) return [];
    const path = parent + x.name;
    // One that cannot be opened is named with those that stay out.
    if (x.isFile) return [{ path, file: await new Promise<File>((ok, bad) => (x as FileSystemFileEntry).file(ok, bad)).catch(() => undefined) }];
    // Nobody needs the thousands of files inside such a folder.
    if (parent && pathIssue(path + "/a.txt")?.at === path + "/") return [{ path: path + "/a.txt" }];
    const reader = (x as FileSystemDirectoryEntry).createReader(),
      found: Pick[] = [];
    for (;;) {
      const some = await new Promise<FileSystemEntry[] | null>((ok) => reader.readEntries(ok, () => ok(null)));
      if (!some && !parent) throw Error(path);
      if (!some) found.push({ path: path + "/", closed: true });
      if (!some?.length) return found;
      for (const y of some) found.push(...(await walk(y, path + "/")));
    }
  };
  return Promise.all(items.map((x) => walk(x))).then((x) => x.flat());
}
// The folder everything was in, or nothing when single files were chosen.
const top = (picks: Pick[]) => {
  const name = picks[0]?.path.split("/")[0];
  return picks.every((p) => p.path.startsWith(name + "/")) ? name : "";
};
const plural = (n: number) => n.toLocaleString("vi-VN") + " tệp";
export const names = (list: { path: string; why?: string }[]) => (
  <ul className="fileNames">
    {list.map((f) => (
      <li key={f.path}>
        <span>{f.path}</span>
        {f.why && <small>{f.why}</small>}
      </li>
    ))}
  </ul>
);

type Plan = { fresh: Text[]; changed: Text[]; same: number; left: Left[] };
export function Upload({ picks, project, vps, close }: { picks: Pick[]; project: string; vps: VpsState; close: () => void }) {
  const folder = top(picks);
  const known = vps.data?.files || [];
  const [keep, hold] = useState(known.some((f) => f.path.startsWith(folder + "/"))),
    [plan, set] = useState<Plan>(),
    [note, tell] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [done, finish] = useState<{ sent: number; left: Left[] }>();
  const cut = folder && !keep ? folder.length + 1 : 0;
  useEffect(() => {
    let current = true;
    void (async () => {
      const { files, left } = await sort(picks.map((p) => ({ ...p, path: p.path.slice(cut) })));
      const found = await compare(files, known, (text) => sha256(new TextEncoder().encode(text)));
      if (current) set({ ...found, left });
    })();
    return () => void (current = false);
  }, [cut, vps.data?.revision]);

  async function send({ fresh, changed, left }: Plan) {
    const base = vps.data!.revision,
      out = [...left];
    let files = [...fresh, ...changed];
    // The AIs should know the names of what stays out. A folder brings a new list.
    const from = cut ? "" : folder + "/",
      stored = new Set([...known, ...files].map((f) => f.path)),
      others = (vps.data!.withheld || []).filter((w) => !w.path.startsWith(from) && !stored.has(w.path));
    wait(true);
    fail("");
    tell("");
    for (;;)
      try {
        await vps.ask("upload", { base, confirm: true, files, remove: [], withheld: [...out, ...others] });
        break;
      } catch (e) {
        const text = said(e),
          bad = refused(text, files);
        if (!bad) {
          const now = await vps.load();
          if (now && now.revision !== base) tell("Tệp trên VPS vừa thay đổi. Danh sách dưới đây đã được so lại.");
          else fail(text);
          return wait(false);
        }
        // One file with a key inside must not keep the others back.
        out.unshift(bad);
        files = files.filter((f) => f.path !== bad.path);
      }
    await vps.load();
    wait(false);
    if (out.length > left.length) return finish({ sent: files.length, left: out });
    toast("Đã tải lên " + plural(files.length) + ".");
    close();
  }

  const n = plan ? plan.fresh.length + plan.changed.length : 0;
  const size = (list: Text[]) => new Blob(list.map((f) => f.text)).size;
  const full =
    plan &&
    (known.length + plan.fresh.length > most ||
      known.reduce((sum, f) => sum + f.bytes, 0) + size(plan.fresh) > cap);
  if (done)
    return (
      <Dialog title={"Đã tải lên " + plural(done.sent)} close={close} foot={<Button kind="primary" onClick={close}>Xong</Button>}>
        <p>Các tệp này không vào dự án. Sửa theo lý do rồi tải lên lại nếu cần.</p>
        {names(done.left)}
      </Dialog>
    );
  return (
    <Dialog
      title={"Tải tệp lên " + project}
      close={close}
      locked={busy}
      foot={
        <>
          <Button onClick={close}>{n && !full ? "Hủy" : "Đóng"}</Button>
          {!!n && !full && (
            <Button kind="primary" busy={busy} onClick={() => send(plan!)}>
              Tải lên {plural(n)}
            </Button>
          )}
        </>
      }
    >
      {folder && (
        <Switch
          checked={keep}
          onChange={hold}
          label={"Giữ thư mục “" + folder + "”"}
          hint={keep ? "Tệp vào thư mục " + folder + " của dự án" : "Tệp vào thẳng thư mục gốc của dự án"}
        />
      )}
      {note && <Notice tone="warn">{note}</Notice>}
      {error && <Notice tone="bad">{error}</Notice>}
      {full && (
        <Notice tone="warn">
          Mỗi dự án chứa tối đa {most} tệp và 3 MB. Hãy chọn ít tệp hơn, hoặc xóa bớt tệp trên VPS.
        </Notice>
      )}
      {!plan && <Waiting label="Đang đọc tệp…" />}
      {plan && (
        <>
          {!n && !plan.left.length && <p>Mọi tệp đã giống bản trên VPS.</p>}
          {!!plan.changed.length && (
            <Fold open={plan.changed.length < 9} title={"Thay bản trên VPS · " + plural(plan.changed.length)}>
              {names(plan.changed)}
            </Fold>
          )}
          {!!plan.fresh.length && (
            <Fold open={plan.fresh.length < 9} title={"Thêm mới · " + plural(plan.fresh.length)}>
              {names(plan.fresh)}
            </Fold>
          )}
          {!!plan.left.length && (
            <Fold open title={"Không tải lên · " + plan.left.length + " mục"}>
              {names(plan.left)}
            </Fold>
          )}
          {!!(plan.same && n) && <small className="faint">{plural(plan.same)} đã giống bản trên VPS.</small>}
        </>
      )}
    </Dialog>
  );
}
