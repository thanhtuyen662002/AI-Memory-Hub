// Hub Windows: how much room the Hub and the AI programs take on this PC, and
// what of it can go without losing anything.
import { useCallback, useState } from "react";
import { Bot, BrainCircuit, FileClock, Files, HardDrive, Trash2 } from "lucide-react";
import { Mark, title } from "./marks";
import type { Room } from "./room-state";
import { Lost } from "./settings-accounts";
import { Group, Line, Lines } from "./settings-parts";
import { hub, usePolled } from "./this-pc";
import { Button, Waiting, ask, toast } from "./ui";
import { weight } from "./vps";

type Size = { name: string; size: number };
type Disk = {
  accounts?: (Size & { agent: string; talks: number })[];
  // An empty name: a project this PC no longer has.
  copies?: Size[];
  work?: number;
  memory?: number;
  meaning?: number;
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
    text: "Đây là bản ghi riêng của Codex, Claude Code và Antigravity trong Hub. Bộ nhớ và cuộc trò chuyện của Hub vẫn còn. Trong cửa sổ toàn quyền, bạn không mở lại được các phiên cũ. Không lấy lại được.",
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
  const [busy, wait] = useState<What>();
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
          <Line icon={<Bot />} title={"Phiên cũ của AI · " + weight(talks)} hint="Bản ghi riêng của từng AI. Hub không cần đến để làm tiếp">
            {bin("talks", talks, "Dọn phiên cũ của AI")}
          </Line>
        </Lines>
      </Group>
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
