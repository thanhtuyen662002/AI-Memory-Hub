// Hub Windows and the website where the VPS only keeps the memory: the folders
// on this PC, the machines, and how much room the memory takes.
import { useState } from "react";
import { Ellipsis, Folder, FolderOpen, FolderSync, HardDrive, MessagesSquare, Trash2 } from "lucide-react";
import type { Room } from "./room-state";
import { Lost } from "./settings-accounts";
import { Group, Line, Lines, Soon } from "./settings-parts";
import { FolderForm, Machines, OnDisk, Problem, SyncFolder, Web, lostSync } from "./settings-sync";
import type { Place, RootState } from "./sync-words";
import { hub, usePolled, useSync, type Sync, type SyncData } from "./this-pc";
import { hosted, remote } from "./transport";
import { Button, Menu, Meter, Notice, Switch, Waiting, ask, toast } from "./ui";
import { said, weight } from "./vps";

export function MachinesSection({ room }: { room: Room }) {
  const sync = useSync(room.project),
    { data } = sync;
  if (!data) return lostSync(sync);
  if (hosted) return <Web sync={sync} data={data} />;
  return (
    <>
      <Problem room={room} />
      {data.local.root && <Folders room={room} sync={sync} root={data.local.root} />}
      {data.local.folder && <OnDisk key={room.project + data.local.folder} project={room.project} />}
      <Machines sync={sync} data={data} />
    </>
  );
}

// The one folder in which every project gets a folder of its own.
export function WorkFolder({ sync, root }: { sync: Sync; root: RootState }) {
  const [changing, change] = useState(false);
  const { act, call, busy } = sync;
  async function stop() {
    const yes = await ask({
      title: "Không dùng thư mục này nữa?",
      text: "Tệp giữ nguyên. AI trên máy này không đọc các dự án nằm trong đó nữa, cho đến khi bạn chọn lại thư mục.",
      action: "Không dùng nữa",
      danger: true,
    });
    if (yes) void act("stop", () => call("rootOff", { confirm: true }), "Đã bỏ thư mục dự án.");
  }
  return (
    <>
      <Lines label="Thư mục dự án">
        <Line
          icon={<FolderSync />}
          title="Thư mục dự án"
          hint={root.issue || <span className="filePath">{root.folder}</span>}
          tone={root.issue ? "warn" : undefined}
        >
          {root.issue ? (
            <Button kind="primary" disabled={!!busy} onClick={() => change(true)}>
              Chọn lại thư mục
            </Button>
          ) : (
            <Button size="s" icon={<FolderOpen />} disabled={!!busy} onClick={() => void act("open", () => call("rootOpen"))}>
              Mở
            </Button>
          )}
          <Menu
            size="s"
            label="Tùy chọn của thư mục dự án"
            disabled={!!busy}
            items={[
              !root.issue && { label: "Đổi thư mục", run: () => change(true) },
              { label: "Không dùng thư mục này", danger: true, run: () => void stop() },
            ]}
          >
            <Ellipsis />
          </Menu>
        </Line>
      </Lines>
      {changing && <SyncFolder sync={sync} root={root} close={() => change(false)} />}
    </>
  );
}
function Folders({ room, sync, root }: { room: Room; sync: Sync; root: RootState }) {
  const [picking, pick] = useState<Place>();
  const { act, call, busy } = sync;
  const usable = !!root.folder && !root.issue;
  const own = (p: Place) =>
    void act("join:" + p.name, () => call("rootJoin", { project: p.name }), p.name + " dùng thư mục con trong thư mục dự án.");
  async function leave(p: Place) {
    const yes = await ask({
      title: "Bỏ thư mục của " + p.name + "?",
      text: "Tệp trong thư mục giữ nguyên. AI trên máy này không đọc và không sửa thư mục nữa.",
      action: "Bỏ liên kết",
      danger: true,
    });
    if (yes) void act("off:" + p.name, () => hub("bind", { project: p.name, folder: "" }), "Đã bỏ liên kết thư mục.");
  }
  return (
    <>
      <Group
        title="Mã nguồn"
        hint="Mã nguồn chỉ nằm trên máy này. Muốn dùng cùng mã nguồn ở máy khác thì đưa qua GitHub."
      >
        <Soon room={room} kind="root" />
        {root.folder ? <WorkFolder sync={sync} root={root} /> : <SyncFolder sync={sync} root={root} />}
      </Group>
      <Group title="Dự án trên máy này" hint="Dự án đã có sẵn mã nguồn ở nơi khác thì chọn thẳng thư mục đó.">
        <Soon room={room} kind="folder" />
        <Lines label="Dự án trên máy này">
          {root.projects.map((p) => (
            <Line
              key={p.name}
              icon={<Folder />}
              title={p.name}
              hint={
                p.missing ? "Không thấy thư mục " + p.folder
                : p.folder ? <span className="filePath">{p.folder}</span>
                : "Chưa có thư mục, nên AI chưa đọc được tệp nào"
              }
              tone={p.missing ? "warn" : undefined}
            >
              {(!p.folder || p.missing) && (
                <Button size="s" disabled={!!busy} aria-label={"Chọn thư mục cho " + p.name} onClick={() => pick(p)}>
                  Chọn thư mục
                </Button>
              )}
              <Menu
                size="s"
                label={"Tùy chọn · " + p.name}
                disabled={!!busy}
                items={[
                  !!p.folder && !p.missing && { label: "Chọn thư mục khác", run: () => pick(p) },
                  usable && (!p.inside || p.missing) && {
                    label: p.inside ? "Tạo lại thư mục trống" : "Dùng thư mục con mới",
                    hint: "Trong " + root.folder,
                    run: () => own(p),
                  },
                  !!p.folder && { label: "Bỏ liên kết", danger: true, run: () => void leave(p) },
                ]}
              >
                <Ellipsis />
              </Menu>
            </Line>
          ))}
        </Lines>
      </Group>
      {picking && (
        <FolderForm
          title={"Thư mục của " + picking.name}
          label="Thư mục trên máy này"
          hint="Chọn thư mục đang chứa mã nguồn của dự án. Hub không chép và không gửi tệp trong đó đi đâu."
          start={picking.missing ? "" : picking.folder}
          action="Dùng thư mục này"
          sync={sync}
          submit={async (folder) => {
            const { later } = (await hub("bind", { project: picking.name, folder })) as { later?: string };
            toast(later || picking.name + " dùng thư mục này.");
          }}
          close={() => pick(undefined)}
        />
      )}
    </>
  );
}

/* On the website: how much room the memory takes */

type Storage = { used: number; limit: number | null; talks?: number; holders?: string[] };
export function StorageSection({ room }: { room: Room }) {
  const { data: s, error, reload } = usePolled<Storage>(infra, 15000);
  const [busy, wait] = useState(false),
    [projects, withProjects] = useState(false);
  if (!s) return error ? <Lost error={error} /> : <Waiting />;
  const share = s.limit ? (100 * s.used) / s.limit : 0,
    ready = !!s.holders?.length;
  async function clear() {
    const yes = await ask({
      title: "Xóa " + s!.talks + " cuộc trò chuyện cũ khỏi VPS?",
      text:
        "Không lấy lại được từ VPS. " + s!.holders!.join(", ") +
        " đang giữ đủ các cuộc này và không bị xóa. Ghi nhớ và bản tóm tắt vẫn còn ở mọi nơi. Máy ghép sau này sẽ không có các cuộc cũ.",
      action: "Xóa khỏi VPS",
      danger: true,
    });
    if (!yes) return;
    wait(true);
    try {
      const { count } = await room.call("clear", { confirm: true });
      toast("Đã xóa " + count + " cuộc trò chuyện khỏi VPS.");
    } catch (e) {
      toast(said(e), "bad");
    }
    await reload();
    wait(false);
  }
  async function anew() {
    const yes = await ask({
      title: "Xóa sạch và dùng lại từ đầu?",
      text:
        "Mọi ghi nhớ, tài liệu, gợi ý, bản tóm tắt và cuộc trò chuyện từ trước đến giờ bị xóa khỏi VPS và khỏi Hub trên mọi máy của bạn, cùng với bản nháp chưa lưu và các mốc hoàn tác. Không lấy lại được. " +
        "Máy đang tắt sẽ tự xóa khi mở lại. " +
        (projects ? "Mọi dự án cũng mất khỏi danh sách. Thư mục, mã nguồn" : "Dự án, thư mục, mã nguồn") +
        " và tài khoản AI đã đăng nhập vẫn giữ nguyên.",
      action: "Xóa sạch",
      danger: true,
    });
    if (!yes) return;
    wait(true);
    try {
      await room.call("wipe", { confirm: true, projects });
      toast("Đã xóa sạch trên VPS. Các máy đang mở sẽ xóa trong ít phút.");
    } catch (e) {
      toast(said(e), "bad");
    }
    await reload();
    wait(false);
  }
  return (
    <>
      <Group title="Dung lượng của bạn" hint="VPS chỉ giữ ghi nhớ và bản tóm tắt. Cuộc trò chuyện và mã nguồn nằm trên máy của bạn.">
        <Lines label="Dung lượng của bạn">
          {s.limit ? (
            <li className="line">
              <Meter label="Đã dùng" value={share} tone={share >= 90 ? "warn" : undefined} text={weight(s.used) + " trên " + weight(s.limit)} />
            </li>
          ) : (
            <Line icon={<HardDrive />} title={"Đã dùng " + weight(s.used)} hint="Tài khoản của bạn không giới hạn dung lượng" />
          )}
          {share >= 90 && (
            <li className="line">
              <Notice tone="warn" quiet>
                Sắp hết chỗ. Xóa bớt ghi nhớ và bản tóm tắt không còn cần.
              </Notice>
            </li>
          )}
          {!!s.talks && (
            <Line
              icon={<MessagesSquare />}
              title={s.talks + " cuộc trò chuyện cũ còn trên VPS"}
              hint={
                ready
                  ? "Đã có đủ trên " + s.holders!.join(", ") + ". Mở Hub Windows trên máy đó để đọc."
                  : "Mở Hub Windows trên máy của bạn và đợi vài phút. Khi máy đã nhận đủ, bạn xóa được các cuộc này khỏi VPS."
              }
            >
              <Button size="s" icon={<Trash2 />} busy={busy} disabled={!ready} onClick={() => void clear()}>
                Xóa khỏi VPS
              </Button>
            </Line>
          )}
        </Lines>
      </Group>
      <Group title="Dùng lại từ đầu" hint="Xóa toàn bộ bộ nhớ và cuộc trò chuyện, trên VPS và trên mọi máy của bạn. Mã nguồn và tài khoản AI vẫn giữ nguyên.">
        <Switch
          label="Xóa cả các dự án"
          hint="Danh sách chỉ còn Cá nhân. Thư mục trên máy giữ nguyên, tạo lại dự án cùng tên trong Hub là dùng tiếp được."
          checked={projects}
          disabled={busy}
          onChange={withProjects}
        />
        <div>
          <Button size="s" icon={<Trash2 />} busy={busy} onClick={() => void anew()}>
            Xóa sạch
          </Button>
        </div>
      </Group>
    </>
  );
}
async function infra(): Promise<Storage> {
  const v = await remote("infra").catch((e) => {
    throw Error(said(e));
  });
  if (!v.storage) throw Error("Máy chủ chưa trả lời.");
  return v.storage;
}
export type { SyncData };
