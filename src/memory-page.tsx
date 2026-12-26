// The website where the VPS only keeps the memory. Nobody talks to an AI here.
// It shows what the AIs know about a project and what was done on each machine.
import logo from "../public/hub.svg?inline";
import { useEffect, useState } from "react";
import { LogOut, Monitor, Moon, Settings2, Sun } from "lucide-react";
import type { Me } from "./hub";
import { Documents } from "./documents";
import { Digests, Memory, forget } from "./panel";
import type { Room } from "./room-state";
import { AddMachine } from "./settings-sync";
import { Projects } from "./sidebar";
import { setTheme, useTheme } from "./theme";
import { Button, IconButton, Notice, Segmented, Waiting, cx } from "./ui";
import "./memory-page.css";

export function MemoryPage({ room, me, go }: { room: Room; me?: Me; go: (hash: string) => void }) {
  const { data, project, error, lost, fail } = room,
    { dark } = useTheme();
  const [part, show] = useState<"notes" | "docs" | "done">("notes");
  useEffect(() => room.recall(me?.email || ""), [me?.email]);
  const machines = data?.machines,
    on = machines?.filter((m) => m.live) || [];
  return (
    <main className="memoryPage">
      <header>
        <div>
          <img src={logo} alt="" />
          <strong>Memory Hub</strong>
          <div className="memoryPick">
            <Projects room={room} />
          </div>
          <IconButton label={dark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"} onClick={() => setTheme(dark ? "light" : "dark")}>
            {dark ? <Sun /> : <Moon />}
          </IconButton>
          <IconButton label="Cài đặt" onClick={() => go("#settings")}>
            <Settings2 />
          </IconButton>
          {me && (
            <IconButton label={me.out.label} onClick={me.out.run}>
              <LogOut />
            </IconButton>
          )}
        </div>
      </header>
      <div className="memoryBody">
        <div className="memoryHead">
          <div>
            <h1>{project}</h1>
            <p>Bộ nhớ chung cho mọi AI, trên mọi máy của bạn.</p>
          </div>
          {!!machines?.length && (
            <Button kind="quiet" icon={<Monitor />} onClick={() => go("#settings/sync")}>
              {on.length ? on.map((m) => m.name).join(", ") + " đang mở" : "Chưa có máy nào đang mở"}
            </Button>
          )}
        </div>
        {(lost || data?.online === false) && <Notice tone="warn">Mất kết nối. Trang đang tự nối lại.</Notice>}
        {error && (
          <Notice tone="bad" close={() => fail("")}>
            {error}
          </Notice>
        )}
        {machines && !machines.length && (
          <section className="memoryStart">
            <h2>Cài Hub Windows để trò chuyện với AI</h2>
            <p>AI làm việc ngay trên máy của bạn. Trang này giữ bộ nhớ chung để các máy cùng dùng.</p>
            <AddMachine />
          </section>
        )}
        <div className="memoryTabs">
          <Segmented
            label="Phần đang xem"
            value={part}
            options={[
              { value: "notes", label: "Ghi nhớ" },
              { value: "docs", label: "Tài liệu" },
              { value: "done", label: "Việc đã làm" },
            ]}
            onChange={show}
          />
        </div>
        {!data || data.loading ? (
          <Waiting lines={6} />
        ) : (
          <div className="memoryCols">
            <section className={cx(part !== "notes" && "aside")} aria-label="Ghi nhớ của dự án">
              <header>
                <h2>Ghi nhớ</h2>
                <p>Quy tắc và điều các AI cần biết về dự án.</p>
              </header>
              <Memory room={room} forget={(id) => void forget(room, id)} />
            </section>
            <section className={cx(part !== "docs" && "aside")} aria-label="Tài liệu của dự án">
              <header>
                <h2>Tài liệu</h2>
                <p>AI tự tra khi làm việc và nói rõ lấy từ trang nào.</p>
              </header>
              <Documents room={room} />
            </section>
            <section className={cx(part !== "done" && "aside")} aria-label="Việc đã làm">
              <header>
                <h2>Việc đã làm</h2>
                <p>Bản tóm tắt từ các máy. Nội dung đầy đủ nằm trên máy đã làm.</p>
              </header>
              <Digests room={room} list={data.digests || []} />
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
