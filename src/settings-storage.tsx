// Hub Windows: how much room the Hub and the AI programs take on this PC, and
// what of it can go without losing anything.
import { useCallback, useEffect, useState } from "react";
import { Bot, BrainCircuit, FileClock, Files, FolderCode, FolderInput, FolderOpen, HardDrive, Trash2 } from "lucide-react";
import { Mark, title } from "./marks";
import type { Room } from "./room-state";
import { Lost } from "./settings-accounts";
import { Group, Line, Lines } from "./settings-parts";
import { hub, usePolled } from "./this-pc";
import { Button, Notice, Waiting, ask, toast } from "./ui";
import { weight } from "./vps";

type Size = { name: string; size: number };
type Disk = {
  accounts?: (Size & { agent: string; talks: number })[];
  // An empty name: a project this PC no longer has.
  copies?: Size[];
  work?: number;
  memory?: number;
  meaning?: number;
  // The copy that stayed behind after the Hub moved.
  old?: number;
  // Only an installed Hub can move itself.
  place?: { folder: string; chosen: boolean; issue: string; old: string[]; projects?: { folder: string; to: string; there: boolean; far: boolean } };
  programs?: { id: string; size: number }[];
  at?: number;
  issue?: string;
  busy: boolean;
  // An AI is at work now.
  working: boolean;
};
type What = "talks" | "copies";
const words: Record<What, { title: string; text: string; done: string }> = {
  talks: {
    title: "Xóa phiên cũ của các AI trong Hub?",
    text: "Đây là bản ghi riêng của Codex, Claude Code và Antigravity trong Hub. Bộ nhớ, thẻ việc và cuộc trò chuyện của Hub vẫn còn, nên tin nhắn tới mở phiên mới và làm tiếp từ đó. Trong cửa sổ toàn quyền, bạn không mở lại được các phiên cũ. Không lấy lại được.",
    done: "Đã xóa phiên cũ.",
  },
  copies: {
    title: "Xóa bản sao dự án?",
    text: "AI làm việc trên bản sao này thay vì thư mục thật. Hub tự tạo lại khi cần, nên lần làm việc tới sẽ chờ lâu hơn. Mã nguồn của bạn giữ nguyên. Dự án còn bản nháp chưa lưu được giữ lại.",
    done: "Đã xóa bản sao dự án.",
  },
};
const sum = (list: { size: number }[] = []) => list.reduce((n, x) => n + x.size, 0);

export function LocalStorage({ room }: { room: Room }) {
  const call = useCallback((more = {}) => hub("settings", { project: room.project, action: "storage", ...more }), [room.project]);
  const { data: d, error, reload } = usePolled<Disk>(useCallback(() => call(), [call]), 2500);
  const [busy, wait] = useState<What>(),
    [away, moving] = useState(false);
  // The page can stay open while the Hub moves.
  const at = d?.place?.folder;
  useEffect(() => moving(false), [at]);
  if (!d) return error ? <Lost error={error} /> : <Waiting lines={5} />;
  if (!d.accounts) return d.issue ? <Lost error={d.issue} /> : <Waiting lines={5} />;
  const talks = d.accounts.reduce((n, a) => n + a.talks, 0),
    copies = sum(d.copies);
  async function clean(what: What) {
    const w = words[what];
    if (!(await ask({ title: w.title, text: w.text, action: "Xóa", danger: true }))) return;
    wait(what);
    try {
      await call({ clean: what, confirm: true });
      toast(w.done);
    } catch (e) {
      toast((e as Error).message, "bad");
    }
    await reload();
    wait(undefined);
  }
  // All of it goes to a folder that the owner picks. The Hub closes for that.
  async function move() {
    try {
      const { folder } = (await hub("hybrid", { project: room.project, action: "chooseFolder" })) as { folder?: string };
      if (!folder) return;
      const yes = await ask({
        title: "Chuyển Hub sang " + folder + "?",
        text: "Hub đóng lại, chép chương trình và toàn bộ dữ liệu vào thư mục “Hub Windows” trong đó, kiểm tra từng tệp rồi tự mở lại. Việc này mất khoảng một phút. Mã nguồn của bạn không đổi chỗ. Bản cũ được giữ đến khi bạn bấm xóa.",
        action: "Chuyển",
      });
      if (!yes) return;
      moving(true);
      await call({ move: folder, confirm: true });
      toast("Đang chuyển. Trang này tự mở lại khi xong.");
    } catch (e) {
      moving(false);
      toast((e as Error).message, "bad");
    }
  }
  // The folder of the projects goes beside the rest. It only gets another name.
  async function gather(from: string, to: string) {
    const yes = await ask({
      title: "Gộp thư mục dự án vào Hub Windows?",
      text: "Hub dời cả thư mục " + from + " vào " + to + ", giữ nguyên mọi tệp. Tên thư mục dự án có dấu được đổi sang không dấu. Đóng các chương trình đang mở thư mục này trước. Dự án bạn nối riêng ở nơi khác không đổi chỗ.",
      action: "Gộp",
    });
    if (!yes) return;
    moving(true);
    try {
      await call({ gather: true, confirm: true });
      toast("Đã gộp thư mục dự án.");
    } catch (e) {
      toast((e as Error).message, "bad");
    }
    await reload();
    moving(false);
  }
  async function dropOld() {
    if (!(await ask({ title: "Xóa bản cũ?", text: "Hub đang chạy ở " + d!.place!.folder + ". Bản cũ ở " + d!.place!.old.join(" và ") + " sẽ bị xóa hẳn, không lấy lại được.", action: "Xóa bản cũ", danger: true }))) return;
    moving(true);
    try {
      await call({ dropOld: true, confirm: true });
      toast("Đã xóa bản cũ.");
    } catch (e) {
      toast((e as Error).message, "bad");
    }
    await reload();
    moving(false);
  }
  const bin = (what: What, size: number, label: string) =>
    size > 0 && (
      <Button size="s" icon={<Trash2 />} busy={busy === what} disabled={!!busy || d!.working} aria-label={label} onClick={() => void clean(what)}>
        Dọn
      </Button>
    );
  return (
    <>
      <Group
        title={"Hub đang dùng " + weight(sum(d.accounts) + copies + (d.work || 0) + (d.memory || 0) + (d.meaning || 0))}
        hint={
          d.working
            ? "AI đang làm việc. Đợi xong rồi dọn."
            : "Mỗi ngày Hub tự xóa phiên cũ quá 30 ngày và bản sao dự án không dùng quá 14 ngày."
        }
      >
        <Lines label="Dung lượng của Hub">
          <Line icon={<HardDrive />} title={"Bộ nhớ · " + weight(d.memory || 0)} hint="Ghi nhớ, tài liệu, cuộc trò chuyện và bản sao lưu hằng ngày" />
          {!!d.meaning && <Line icon={<BrainCircuit />} title={"Bộ tìm theo ý nghĩa · " + weight(d.meaning)} hint="Tắt ở trang chính thì Hub xóa phần này" />}
          <Line icon={<FileClock />} title={"Kết quả và bản nháp · " + weight(d.work || 0)} hint="Kết quả các lượt chạy, bản nháp chưa lưu và mốc hoàn tác. Hub không tự xóa bản nháp" />
          <Line
            icon={<Files />}
            title={"Bản sao dự án · " + weight(copies)}
            hint={d.copies?.length ? d.copies.map((c) => (c.name || "Dự án đã bỏ") + " " + weight(c.size)).join(", ") : "Chưa có bản sao nào"}
          >
            {bin("copies", copies, "Dọn bản sao dự án")}
          </Line>
          <Line icon={<Bot />} title={"Phiên cũ của AI · " + weight(talks)} hint="Bản ghi riêng của từng AI, để tin nhắn sau nối tiếp. Dọn thì AI làm tiếp từ thẻ việc">
            {bin("talks", talks, "Dọn phiên cũ của AI")}
          </Line>
        </Lines>
      </Group>
      {d.place && (
        <Group title="Chỗ lưu" hint="Chương trình, tài khoản AI, bộ nhớ và tệp tạm nằm chung một thư mục.">
          <Lines label="Chỗ lưu của Hub">
            <Line icon={<FolderOpen />} title={d.place.folder} hint={d.place.chosen ? "Chỗ bạn đã chọn" : "Chỗ mặc định trên ổ C"}>
              <Button size="s" icon={<FolderInput />} busy={away} disabled={away || d.working || !!d.place.old.length} onClick={() => void move()}>
                Đổi chỗ
              </Button>
            </Line>
            {d.place.projects && (
              <Line
                icon={<FolderCode />}
                title={d.place.projects.folder}
                hint={d.place.projects.there ? "Mã nguồn dự án của bạn. Hub không tự dọn thư mục này" : d.place.projects.far ? "Thư mục dự án của bạn, ở ổ đĩa khác nên Hub không gộp được" : "Thư mục dự án của bạn, đang nằm ngoài thư mục của Hub"}
              >
                {d.place.projects.to && (
                  <Button size="s" icon={<FolderInput />} disabled={away || d.working} onClick={() => void gather(d.place!.projects!.folder, d.place!.projects!.to)}>
                    Gộp vào Hub
                  </Button>
                )}
              </Line>
            )}
            {!!d.place.old.length && (
              <Line icon={<Trash2 />} title={"Bản cũ" + (d.old ? " · " + weight(d.old) : "")} hint={"Còn ở " + d.place.old.join(" và ") + ". Dùng thử chỗ mới rồi hãy xóa"}>
                <Button size="s" disabled={away || d.working} onClick={() => void dropOld()}>
                  Xóa bản cũ
                </Button>
              </Line>
            )}
          </Lines>
          {d.place.issue && (
            <Notice tone="warn" quiet>
              {d.place.issue}
            </Notice>
          )}
        </Group>
      )}
      {d.accounts.length > 0 && (
        <Group title="Tài khoản AI trong Hub" hint="Mỗi tài khoản có một thư mục riêng, gồm đăng nhập, tiện ích và phiên cũ.">
          <Lines label="Tài khoản AI trong Hub">
            {d.accounts.map((a) => (
              <Line key={a.agent + a.name} icon={<Mark id={a.agent} />} title={a.name} hint={title[a.agent] + " · " + weight(a.size)} />
            ))}
          </Lines>
        </Group>
      )}
      <Group title="AI cài riêng trên Windows" hint="Hub chỉ cho xem và không dọn, vì các ứng dụng đó đang dùng dữ liệu này.">
        {d.programs ? (
          <Lines label="AI cài riêng trên Windows">
            {d.programs.map((p) => (
              <Line key={p.id} icon={<Mark id={p.id} />} title={title[p.id]} hint={weight(p.size)} />
            ))}
            {!d.programs.length && <Line title="Chưa thấy dữ liệu nào" />}
          </Lines>
        ) : d.issue ? (
          <Lost error={d.issue} />
        ) : (
          <p className="faint" role="status">
            Đang đo. Có thể mất một phút.
          </p>
        )}
      </Group>
    </>
  );
}
