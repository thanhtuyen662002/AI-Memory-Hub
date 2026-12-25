// One dialog for everything that is not a conversation.
import { useEffect, useRef, type ReactNode } from "react";
import { BookOpen, ChevronDown, FolderOpen, FolderSync, HardDrive, MessagesSquare, Server as ServerIcon, SunMoon, UsersRound } from "lucide-react";
import type { Me } from "./hub";
import type { Room } from "./room-state";
import { Accounts } from "./settings-accounts";
import { Files } from "./settings-files";
import { Guide } from "./settings-guide";
import { Import } from "./settings-import";
import { localSections } from "./settings-local";
import { Look } from "./settings-look";
import { MachinesSection, StorageSection } from "./settings-memory";
import { Server } from "./settings-server";
import { SyncSection } from "./settings-sync";
import { Dialog, Guard } from "./ui";
import { useVps } from "./vps";

import { hosted } from "./transport";
export type Section = {
  value: string;
  label: string;
  icon: ReactNode;
  body: ReactNode;
  // Sections with the same group share a small heading.
  group?: string;
};
export type SettingsProps = {
  // The section from the address, or "" for the first one.
  at: string;
  go: (at: string) => void;
  close: () => void;
  room: Room;
  me?: Me;
};

export function Settings({ at, go, close, room, me }: SettingsProps) {
  const [name] = at.split("/");
  const parts = me?.parts || [],
    local = localSections({ room, me });
  // The VPS only keeps the memory: no AI works there, and it takes no files.
  const memoryOnly = !!room.data?.memoryOnly;
  // These sections do not show anything that the VPS has to tell.
  const vps = useVps(room, !(memoryOnly && hosted && name === "server") && !["sync", "storage", "import", "look", "guide", ...[...parts, ...local].map((s) => s.value)].includes(name));
  const sections: Section[] = [
    ...(memoryOnly && hosted
      ? [
          { value: "sync", label: "Máy của bạn", icon: <FolderSync />, body: <MachinesSection room={room} /> },
          { value: "files", label: "Dự án", icon: <FolderOpen />, body: <Files room={room} vps={vps} go={go} /> },
          { value: "storage", label: "Dung lượng", icon: <HardDrive />, body: <StorageSection room={room} /> },
        ]
      : [
          { value: "accounts", label: "Tài khoản AI", icon: <UsersRound />, body: <Accounts room={room} vps={vps} /> },
          { value: "files", label: "Dự án & tệp", icon: <FolderOpen />, body: <Files room={room} vps={vps} go={go} /> },
          memoryOnly
            ? { value: "sync", label: "Thư mục & máy", icon: <FolderSync />, body: <MachinesSection room={room} /> }
            : { value: "sync", label: "Đồng bộ", icon: <FolderSync />, body: <SyncSection room={room} /> },
          { value: "import", label: "Nhập hội thoại", icon: <MessagesSquare />, body: <Import room={room} /> },
        ]),
    { value: "look", label: "Giao diện", icon: <SunMoon />, body: <Look /> },
    ...parts,
    // On the website only the administrator can do something there, in Hub Windows nobody.
    ...(room.data?.companion || (hosted && !parts.some((s) => s.value === "members"))
      ? []
      : [{ value: "server", label: "Máy chủ", icon: <ServerIcon />, body: <Server vps={vps} me={me} go={go} memoryOnly={memoryOnly} /> }]),
    ...local,
  ];
  // The older personal Hub has other screens than the guide tells about.
  if (hosted || room.data?.companion)
    sections.splice(sections.length - local.length, 0, { value: "guide", label: "Hướng dẫn", icon: <BookOpen />, body: <Guide has={sections.map((s) => s.value)} go={go} /> });
  const page = useRef<HTMLDivElement>(null);
  const now = sections.find((s) => s.value === name) || sections[0];
  useEffect(() => {
    page.current?.scrollTo(0, 0);
  }, [now.value]);
  // Opening another project puts its room on top of this address.
  useEffect(() => {
    if (!location.hash.startsWith("#settings")) history.back();
  }, [room.project]);
  return (
    <Dialog
      title="Cài đặt"
      size="xl"
      className={"settings" + (name ? " inside" : "")}
      close={close}
      back={name ? { label: "Các mục cài đặt", run: () => go("") } : undefined}
    >
      <nav className="setNav" aria-label="Các mục cài đặt">
        {sections.map((s, i) => (
          <SectionLink key={s.value} s={s} first={s.group !== sections[i - 1]?.group} on={s === now} go={go} />
        ))}
      </nav>
      <div className="setPage" ref={page} tabIndex={-1} role="region" aria-label={now.label}>
        <div>
          <Guard key={now.value}>{now.body}</Guard>
        </div>
      </div>
    </Dialog>
  );
}
function SectionLink({ s, first, on, go }: { s: Section; first: boolean; on: boolean; go: (at: string) => void }) {
  return (
    <>
      {first && s.group && <p>{s.group}</p>}
      <button type="button" aria-current={on ? "page" : undefined} onClick={() => go(s.value)}>
        {s.icon}
        <span>{s.label}</span>
        <ChevronDown className="chevron" />
      </button>
    </>
  );
}
