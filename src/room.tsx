// The room: conversations on the left, the open one in the middle, memory on the right.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  Bookmark,
  Ellipsis,
  Monitor,
  PanelLeft,
  SquarePen,
  UserRoundPlus,
  WifiOff,
  X,
} from "lucide-react";
import { Composer, type Outgoing } from "./composer";
import { Turn, exchanges, requestOf, type Acts } from "./feed";
import { bytesOf, textOf, type Me, type Row } from "./hub";
import { Approve, Live } from "./live";
import { decoratedTag } from "./mentions.mjs";
import { Memory } from "./panel";
import { Divider, toggle, usePanes, type Side } from "./panes";
import { useRoster } from "./people";
import { Changes, FileView } from "./room-dialogs";
import { LocalTools, localRun, noPlan } from "./room-local";
import type { Room as State, Sent } from "./room-state";
import { Rename, Sidebar, threadActions } from "./sidebar";
import { hosted } from "./transport";
import { Button, IconButton, Menu, Notice, Waiting, ask, cx, toast } from "./ui";

type Props = { room: State; me?: Me; go: (hash: string) => void; memory?: boolean };

export function Room({ room, me, go, memory }: Props) {
  const { data, task, project, call, act, pick, change, write } = room;
  const panes = usePanes();
  const [side, cover] = useState<Side | "">(memory && panes.right.over ? "right" : ""),
    [naming, name] = useState(false),
    [viewing, view] = useState<Row>(),
    [comparing, compare] = useState<Row>(),
    [plan, setPlan] = useState(noPlan),
    [away, leave] = useState(false);
  const feed = useRef<HTMLDivElement>(null),
    follow = useRef(true),
    lastTop = useRef(0),
    target = useRef(""),
    stay = useRef("");

  useEffect(() => {
    if (memory && !panes.right.over) toggle("right", true);
  }, []);
  // On a window that grew, no pane stays over the chat.
  if (side && !panes[side].over) cover("");
  const shown = (s: Side) => panes[s].open || side === s;
  const flip = (s: Side, on = !shown(s)) => {
    const over = panes[s].over;
    if (over) cover(on ? s : "");
    else toggle(s, on);
    // The pressed button may be gone or covered. Keep the keyboard at the other one.
    requestAnimationFrame(() => {
      const at = document.activeElement;
      if (!over && at !== document.body && at?.checkVisibility()) return;
      const pane = on ? (s === "left" ? ".rail" : ".panel") : ".chatHead";
      document.querySelector<HTMLElement>(pane + " ." + s + "Toggle")?.focus({ preventScroll: true });
    });
  };
  useEffect(() => {
    if (!side) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) flip(side, false);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [side]);

  const roster = useRoster(data);
  const running = data?.running;
  const thread = data?.tasks.find((t) => t.id === task);
  const cloud = !data || (data.target || "cloud") === "cloud",
    // The other computer that answers for this project, by its name.
    elsewhere = !cloud && data?.target !== "local" ? data?.targetName || "Máy khác" : "";
  const list = useMemo(() => exchanges(data?.rows || []), [data?.rows]);
  // Where the AIs are at work. A draft that goes on does so in its own, older turn.
  const last = list.at(-1),
    at = running ? requestOf(list, running.run) : undefined,
    older = at && at !== last ? at.id : "";
  const sticky = useMemo(() => {
    const last = data?.rows.findLast((e) => e.type === "user" && !e.live);
    // Only the person in charge. They call the others when the work needs it.
    const tag = Array.isArray(last?.people) && last.people[0];
    const lead = tag && roster.find((p) => p.tag === tag);
    return lead ? [lead.id] : [];
  }, [data?.rows, roster]);

  const open = useCallback(
    (id: string, row = "", from = project) => {
      cover("");
      name(false);
      follow.current = !row;
      target.current = row;
      stay.current = "";
      leave(false);
      if (from === project) pick(id);
      else change(from, id);
    },
    [project, pick, change],
  );

  // The view goes with the work into an older turn, and stays with its result
  // until the reader goes on.
  useLayoutEffect(() => {
    if (!older) return;
    stay.current = older;
    follow.current ||= !target.current;
  }, [older]);
  const place = () => document.getElementById("turn-" + stay.current)?.lastElementChild;
  // Follow the newest text until the reader scrolls up.
  const bottom = () => {
    const el = feed.current,
      end = place();
    if (end) end.scrollIntoView({ block: "nearest" });
    else if (el) el.scrollTop = el.scrollHeight;
  };
  useLayoutEffect(() => {
    if (target.current) {
      const el = document.getElementById("ev-" + target.current);
      if (!el && data?.loading) return;
      target.current = "";
      // Some hits have no line of their own in the conversation.
      if (!el) return void (follow.current = true, bottom());
      el.scrollIntoView({ block: "start" });
      el.focus({ preventScroll: true });
      el.classList.add("found");
      setTimeout(() => el.classList.remove("found"), 2200);
    } else if (follow.current) bottom();
  });
  useEffect(() => {
    const el = feed.current;
    if (!el) return;
    const sized = new ResizeObserver(() => follow.current && bottom());
    sized.observe(el);
    return () => sized.disconnect();
  }, []);

  // Everything one can do with a finished row. Stable, so old turns stay as they are.
  const now = useRef({ room, go, plan, roster, older });
  now.current = { room, go, plan, roster, older };
  const deliver = useCallback(async (m: Sent, say?: string | true) => {
    const { room } = now.current;
    const file = m.file && { name: m.file.name, text: m.file.text };
    if (say) {
      const v = await room.call("say", { id: m.id, text: m.text, file, ...(say !== true && { to: say }) });
      if (!v?.ended) return;
    }
    const paid = room.data?.accounts?.some((p) => m.people.includes(p.id) && p.method === "api");
    return room.call("run", {
      task: m.task || undefined,
      id: m.id,
      ...(m.fresh && { new: true }),
      text: m.text,
      members: m.people,
      file,
      ...(paid && { paid: true }),
    });
  }, []);
  const post = useCallback(async (m: Outgoing) => {
    const { room } = now.current;
    const { data, project, task } = room;
    const local = !!data?.target && data.target === "local";
    const paid = data?.accounts?.filter((p) => m.people.includes(p.id) && p.method === "api") || [];
    if (
      paid.length &&
      !(await ask({
        title: "Dùng tài khoản tính phí?",
        text: paid.map((p) => p.name).join(", ") + " tính phí theo lượt dùng. Tin nhắn này sẽ phát sinh phí.",
        action: "Gửi và chấp nhận phí",
      }))
    )
      return;
    follow.current = true;
    stay.current = now.current.older;
    const id = crypto.randomUUID();
    if (local) {
      await room.act(async () => {
        const args = await localRun(m, now.current.plan, data, id);
        if (!args) return;
        const v = await room.call("run", { ...args, base: data.tasks.find((t) => t.id === task)?.version || 0 });
        room.write({ text: "", file: undefined });
        room.pick(v.task);
      });
      return;
    }
    const key = room.key;
    room.write({ text: "", file: undefined, people: undefined }, key);
    const say = data?.running?.canSay ? m.to || true : undefined;
    void room.send(
      { id, task: task || crypto.randomUUID(), project, text: m.text, file: m.file, at: Date.now(), people: m.people, fresh: !task },
      (s) => deliver(s, say),
    );
  }, []);
  const settings = useCallback((at: string) => now.current.go("#settings/" + at), []);
  const acts = useMemo<Acts>(() => {
    const { act, call } = { act: (job: () => Promise<unknown>) => now.current.room.act(job), call: ((op, v) => now.current.room.call(op, v)) as State["call"] };
    return {
      save: async (e) => {
        let id = "";
        const yes = await act(async () => (id = (await call("note", { text: e.text.trim().slice(0, 6000), ref: e.id })).id));
        if (yes) toast("Đã ghi nhớ", "good", { label: "Hoàn tác", run: () => void act(() => call("note", { id, remove: true })) });
      },
      forget: (id) => void act(() => call("note", { id, remove: true })),
      open: view,
      retry: async (e, f) => {
        let file: Outgoing["file"];
        const load = async () => {
          const { name, data } = await call("artifact", { ref: f!.id });
          const bytes = bytesOf(data);
          file = { name, text: textOf(bytes) || "", size: bytes.length };
        };
        if (!f || (await act(load))) void post({ text: e.text, file, people: idsOf(e, now.current.roster) });
      },
      accounts: () => settings("accounts"),
      changes: compare,
      undo: async (e) => {
        const yes = await ask({
          title: "Hoàn tác " + (e.saved?.length || "") + " tệp?",
          text: "Các tệp trở về bản trước khi các AI sửa.",
          action: "Hoàn tác",
          danger: true,
        });
        if (yes) await act(() => call("undo", { id: e.id, confirmed: true }));
      },
      resume: (e) => void act(() => call("resume", { id: e.id, confirmed: true })),
      drop: async (e) => {
        const yes = await ask({ title: "Bỏ bản nháp này?", text: "Phần các AI đã viết sẽ mất.", action: "Bỏ bản nháp", danger: true });
        if (yes) await act(() => call("dropDraft", { id: e.id }));
      },
    };
  }, [post, settings]);

  const approval = data?.approval || running?.approval;
  const held =
    thread?.state === "remote" || thread?.state === "waiting"
      ? "Đang chờ " + (thread.machine || "máy khác")
      : thread?.state === "review"
        ? "Kiểm tra lượt trước rồi mới gửi tiếp"
        : running && !running.canSay && !running.approval
          ? "Đợi lượt này xong"
          : room.sent.some((m) => !m.problem)
            ? "Đang gửi"
            : undefined;
  const address = (tag: string) => {
    const m = running?.crew?.members.find((x) => x.tag === tag);
    if (!m) return;
    const text = room.draft.text.replace(/^@\S+(?:\s\p{Extended_Pictographic}\uFE0F?)?\s*/u, "");
    write({ text: "@" + (m.role === "helper" ? m.tag : decoratedTag(m)) + " " + text });
    document.querySelector<HTMLTextAreaElement>(".composer textarea")?.focus();
  };
  const blank = !task && !room.sent.length;
  const title = thread?.title || room.sent.at(-1)?.text.slice(0, 80) || "Cuộc trò chuyện mới";
  useTabTitle(blank ? "Memory Hub" : title, !!running, !!data?.approval);
  const back = (
    <Button size="s" disabled={room.busy} onClick={() => void act(() => call("stop"))}>
      Rút lại
    </Button>
  );
  const live = running && (
    <Live running={running} accounts={roster} pick={running.canSay ? address : undefined} />
  );
  const sent = room.sent.map((m) => (
    <Pending key={m.id} m={m} room={room} elsewhere={!!elsewhere} again={(s) => void room.send(s, (x) => deliver(x))} />
  ));
  return (
    <div
      className={cx("room", panes.left.open && "withRail", panes.right.open && "withPanel")}
      style={{ "--rail": panes.left.size + "px", "--inspector": panes.right.size + "px" } as React.CSSProperties}
    >
      {side && <div className="veil" onClick={() => flip(side, false)} />}
      <aside className={cx("rail", side === "left" && "cover")} hidden={!shown("left")} aria-label="Dự án và cuộc trò chuyện">
        <Sidebar {...{ room, me, go, open }} hide={() => flip("left", false)} />
        {panes.left.open && <Divider side="left" pane={panes.left} close={() => flip("left", false)} />}
      </aside>
      <main className="chat">
        <header className="chatHead">
          {!panes.left.open && (
            <>
              <IconButton className="leftToggle" label="Mở thanh bên" aria-expanded={side === "left"} onClick={() => flip("left")}>
                <PanelLeft />
              </IconButton>
              <IconButton label="Cuộc trò chuyện mới" onClick={() => open("")}>
                <SquarePen />
              </IconButton>
            </>
          )}
          {naming && thread ? (
            <Rename t={thread} room={room} done={() => name(false)} />
          ) : (
            <h1>{title}</h1>
          )}
          {thread && !naming && (
            <Menu label="Tùy chọn cuộc trò chuyện" place="bottom-start" items={threadActions(thread, room, () => name(true))}>
              <Ellipsis />
            </Menu>
          )}
          <span className="space" />
          {elsewhere && (
            <Button size="s" kind="quiet" icon={<Monitor />} aria-label={"Nơi AI làm việc: " + elsewhere} onClick={() => settings("files")}>
              {elsewhere}
            </Button>
          )}
          <IconButton
            className="rightToggle"
            label={shown("right") ? "Đóng Ghi nhớ" : "Mở Ghi nhớ"}
            on={shown("right")}
            aria-expanded={shown("right")}
            onClick={() => flip("right")}
          >
            <Bookmark />
          </IconButton>
        </header>
        <div
          className={cx("feed", blank && "blank")}
          ref={feed}
          onScroll={(e) => {
            const b = e.currentTarget,
              gap = b.scrollHeight - b.scrollTop - b.clientHeight;
            if (gap < 80) stay.current = "";
            const end = place()?.getBoundingClientRect(),
              box = b.getBoundingClientRect();
            if (end) follow.current = end.top >= box.top && end.bottom <= box.bottom;
            else if (gap < 80) follow.current = true;
            // New rows also fire this event. Only moving up means the reader left the end.
            else if (b.scrollTop < lastTop.current) follow.current = false;
            lastTop.current = b.scrollTop;
            leave(gap > 240 && (!!end || !follow.current));
          }}
        >
          <div className="column">
            {blank ? (
              <Welcome ready={!cloud || !data || !data.accounts || roster.length > 0} connect={() => settings("accounts")} />
            ) : data?.loading ? (
              <Waiting lines={6} />
            ) : (
              <>
                {list.map((x) => (
                  <Turn key={x.id} x={x} last={x === last} live={x === at} accounts={roster} acts={acts}>
                    {/* One child only, so finished turns are not drawn again. */}
                    {x === at && (older || !sent.length) && (
                      <>
                        {sent}
                        {live}
                      </>
                    )}
                  </Turn>
                ))}
                {!older && sent}
                {!older && (!last || !!sent.length) && live}
                {thread?.state === "remote" && (
                  <Notice tone="info" action={back}>
                    {thread.needsApproval
                      ? "Chờ duyệt trên " + (thread.machine || "máy đích") + ". Mở Hub Windows trên máy đó để duyệt."
                      : (thread.machine || "Máy khác") + " đang làm" + (thread.remoteStep ? " · " + thread.remoteStep : "") + ". Kết quả tự hiện ở đây."}
                  </Notice>
                )}
                {thread?.state === "waiting" && (
                  <Notice tone="warn" action={back}>
                    Chưa thấy tín hiệu từ {thread.machine || "máy đích"}. Hub tự kiểm tra lại và giữ nguyên lượt này.
                  </Notice>
                )}
                {thread?.state === "review" && (
                  <Notice
                    tone="warn"
                    action={
                      <Button size="s" disabled={room.busy} onClick={() => void act(() => call("release"))}>
                        Đã kiểm tra, làm tiếp
                      </Button>
                    }
                  >
                    Lượt trước bị ngắt giữa chừng trên {thread.machine || "máy khác"}. Kiểm tra tệp trên máy đó trước khi gửi tiếp.
                  </Notice>
                )}
              </>
            )}
          </div>
        </div>
        <div className="dock">
          <div className="column">
            {away && (
              <IconButton
                className="toEnd"
                label="Xuống cuối"
                onClick={() => {
                  follow.current = true;
                  stay.current = "";
                  leave(false);
                  bottom();
                }}
              >
                <ArrowDown />
              </IconButton>
            )}
            {data?.remoteRequests
              ?.filter((r) => r.id !== task)
              .map((r) => (
                <Notice
                  key={r.id}
                  tone="warn"
                  action={
                    <Button size="s" onClick={() => open(r.id, "", r.project)}>
                      Xem
                    </Button>
                  }
                >
                  Có việc từ máy khác cần duyệt · {r.project}
                </Notice>
              ))}
            {room.lost && (
              <Notice tone="warn">
                <span className="lostLine">
                  <WifiOff aria-hidden="true" /> Mất kết nối. Hub đang thử lại, nội dung đang viết vẫn còn.
                </span>
              </Notice>
            )}
            {room.error && (
              <Notice tone="bad" close={() => room.fail("")}>
                {room.error}
              </Notice>
            )}
            {approval && task && (
              <Approve
                approval={approval}
                busy={room.busy}
                grant={() => void act(() => call("grant", { id: approval.id, confirmed: true }))}
                decline={() => void act(() => (data?.approval ? call("decline", { id: approval.id }) : call("stop")))}
                replan={() => void post({ text: "Các tệp đã đổi. Lập lại kế hoạch trên bản mới nhất.", people: sticky })}
              />
            )}
            <Composer
              {...{ room, roster, sticky }}
              data={data}
              send={(m) => void post(m)}
              stop={() => void act(() => call("stop"))}
              connect={cloud ? () => settings("accounts") : undefined}
              blocked={held}
              pc={
                elsewhere
                  ? { ordered: "Codex trả lời.", note: elsewhere + " chỉ trả lời câu hỏi, không sửa tệp." }
                  : cloud
                    ? undefined
                    : { ordered: "Codex làm, Antigravity phản biện.", tools: <LocalTools plan={plan} change={setPlan} /> }
              }
            />
          </div>
        </div>
      </main>
      {shown("right") && (
        <aside className={cx("panel", side === "right" && "cover")} aria-label="Ghi nhớ">
          <header className="panelHead">
            <div>
              <h2>Ghi nhớ</h2>
              <p>Những điều các AI luôn biết khi làm việc trong {project}.</p>
            </div>
            <IconButton size="s" className="rightToggle" label="Đóng Ghi nhớ" onClick={() => flip("right", false)}>
              <X />
            </IconButton>
          </header>
          <Memory room={room} open={open} />
          {panes.right.open && <Divider side="right" pane={panes.right} close={() => flip("right", false)} />}
        </aside>
      )}
      {viewing && <FileView e={viewing} call={call} close={() => view(undefined)} />}
      {comparing && <Changes e={comparing} call={call} close={() => compare(undefined)} />}
    </div>
  );
}
// The browser tab says what happened while the person was elsewhere.
function useTabTitle(title: string, running: boolean, waits: boolean) {
  const [news, tell] = useState("");
  const before = useRef(running);
  useEffect(() => {
    if (before.current && !running && document.hidden) tell("Đã xong");
    before.current = running;
  }, [running]);
  useEffect(() => {
    const back = () => document.hidden || tell("");
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);
  const sign = waits ? "Chờ bạn duyệt" : running ? "Đang làm" : news;
  useEffect(() => {
    document.title = (sign && sign + " · ") + title;
    return () => void (document.title = "Memory Hub");
  }, [sign, title]);
}
const idsOf = (e: Row, roster: { id: string; tag: string }[]) =>
  (Array.isArray(e.people) ? e.people : [])
    .map((t) => roster.find((p) => p.tag === t)?.id)
    .filter((id): id is string => !!id);

// A message the Hub has not confirmed yet. On its way to another computer it
// can still be taken back, as long as that one has not begun.
function Pending({ m, room, elsewhere, again }: { m: Sent; room: State; elsewhere: boolean; again: (m: Sent) => void }) {
  const [backing, back] = useState(false);
  const problem = !backing && m.problem;
  function edit() {
    room.unsend(m);
    document.querySelector<HTMLTextAreaElement>(".composer textarea")?.focus();
  }
  async function takeBack() {
    back(true);
    // Too late, or no answer: then it simply goes on.
    const v = await room.call("stop", { task: m.task }).catch(() => null);
    if (v?.withdrawn) edit();
    else back(false);
  }
  return (
    <section className="turn">
      <div className="ask">
        <div className="bubble">{m.text}</div>
        {m.file && <span className="attached">{m.file.name}</span>}
        {!problem && (
          <div className="askFoot">
            <span role="status">{backing ? "Đang rút lại" : "Đang gửi"}</span>
            {elsewhere && (
              <Button size="s" kind="quiet" disabled={backing} onClick={takeBack}>
                Rút lại
              </Button>
            )}
          </div>
        )}
      </div>
      {problem && (
        <Notice
          tone="bad"
          action={
            <>
              <Button size="s" onClick={edit}>
                Sửa lại
              </Button>
              <Button size="s" onClick={() => again(m)}>
                Gửi lại
              </Button>
            </>
          }
        >
          Chưa gửi được. {problem}
        </Notice>
      )}
    </section>
  );
}
function Welcome({ ready, connect }: { ready: boolean; connect: () => void }) {
  return (
    <div className="welcome">
      <img src="/hub.svg" alt="" />
      <h2>Hôm nay mình làm gì?</h2>
      {ready ? (
        <p>Nhắn việc cần làm, Hub tự chọn người phụ trách. Gõ @ để gọi đúng AI bạn muốn.</p>
      ) : (
        <>
          <p>Kết nối một tài khoản AI để bắt đầu.</p>
          <Button kind="primary" icon={<UserRoundPlus />} onClick={connect}>
            Kết nối tài khoản AI
          </Button>
        </>
      )}
    </div>
  );
}
