// The room: conversations on the left, the open one in the middle, memory on the right.
import logo from "../public/hub.svg?inline";
import { Origin, type Asked } from "./origin";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  Bookmark,
  Ellipsis,
  PanelLeft,
  SquarePen,
  Upload,
  X,
} from "lucide-react";
import { Composer, readdress, seat, sending, written, type Outgoing } from "./composer";
import { Turn, exchanges, nobody, noteText, requestOf, type Acts, type Hit } from "./feed";
import { bytesOf, textOf, type Account, type Me, type Row } from "./hub";
import {Pictures} from "./pictures";
import {WorkStatus} from "./workload";
import {SqlApproval} from "./sql";
import { Approve, Live } from "./live";
import { Documents } from "./documents";
import { Memory, forget } from "./panel";
import { Divider, toggle, usePanes, type Side } from "./panes";
import { standing, useRoster } from "./people";
import { Changes, FileView } from "./room-dialogs";
import { LocalTools, localRun, noPlan } from "./room-local";
import type { Room as State, Sent } from "./room-state";
import { Rename, Sidebar, threadActions } from "./sidebar";
import { hosted } from "./transport";
import { Button, IconButton, Menu, Notice, Segmented, Waiting, ask, cx, toast } from "./ui";

type Props = { room: State; me?: Me; go: (hash: string) => void; memory?: boolean };
const box = () => document.querySelector<HTMLTextAreaElement>(".composer textarea");

export function Room({ room, me, go, memory }: Props) {
  const { data, task, project, call, act, pick, change, write } = room;
  const panes = usePanes();
  const [side, cover] = useState<Side | "">(memory && panes.right.over ? "right" : ""),
    [naming, name] = useState(false),
    [viewing, view] = useState<Row>(),
    [comparing, compare] = useState<{ e: Row; undone?: boolean }>(),
    [plan, setPlan] = useState(noPlan),
    [hit, aim] = useState<Hit>(),
    // The project that turned out to have no files.
    [bare, strip] = useState(""),
    [away, leave] = useState(false),
    [shelf, turnShelf] = useState<"notes" | "docs">("notes");
  const feed = useRef<HTMLDivElement>(null),
    follow = useRef(true),
    lastTop = useRef(0),
    target = useRef(""),
    stay = useRef("");

  // Who is here decides whether the text of the last page comes back.
  useEffect(() => room.recall(me?.email || ""), [me?.email]);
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
      // A dialog above it closes first.
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("dialog[open]")) flip(side, false);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [side]);

  const roster = useRoster(data);
  const running = data?.running;
  const thread = data?.tasks.find((t) => t.id === task);
  const cloud = !data || (data.target || "cloud") === "cloud",
    // The other computer that answers for this project, by its name.
    elsewhere = !cloud && data?.target !== "local" ? data?.targetName || "Máy khác" : "",
    asleep = data?.machines?.find((m) => m.id === data.target)?.live === false,
    none = cloud ? nobody(data?.accounts, project) : undefined;
  const notes = useMemo(
    () => new Map(data?.notes.filter((n) => !n.wait).flatMap((n) => [[n.id, n.id], [n.text, n.id]] as const)),
    [data?.notes],
  );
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
    // Who cannot answer now would only refuse. The button shows who does instead.
    return lead && standing(lead).tone !== "bad" ? [lead.id] : [];
  }, [data?.rows, roster]);

  const open = useCallback(
    (id: string, row = "", from = project) => {
      cover("");
      name(false);
      follow.current = !row;
      target.current = row;
      aim(row ? { id: row, at: Date.now() } : undefined);
      stay.current = "";
      leave(false);
      if (from === project) pick(id);
      else change(from, id);
      // Also when it is open already. On a phone this would call the keyboard.
      if (!row && matchMedia("(pointer: fine)").matches) box()?.focus();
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
      // Some hits have no line of their own, only the request they belong to.
      const id = target.current,
        el = document.getElementById("ev-" + id) || document.getElementById("turn-" + list.find((x) => x.rows.has(id))?.id);
      if (!el && (data?.loading || data?.stale)) return;
      target.current = "";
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
  const now = useRef({ room, go, plan, roster, older, sticky });
  now.current = { room, go, plan, roster, older, sticky };
  const deliver = useCallback(async (m: Sent) => {
    const { room, roster } = now.current,
      { say } = m;
    let { people } = m;
    const file = m.file && !m.file.refs && { name: m.file.name, text: m.file.text };
    const attachments=m.file?.refs?.map(f=>f.id);
    if (say) {
      const v = await room.call("say", { id: m.id, text: m.text, file, ...(say !== true && { to: say }) });
      if (!v?.ended) return;
      // The work ended meanwhile. The one it was for answers in a new turn.
      people = roster.filter((p) => p.tag === say).map((p) => p.id);
      if (!(await agreed(people, roster))) throw Error("Bạn chưa đồng ý dùng tài khoản tính phí.");
    }
    const paid = m.paid || (say && costly(people, room.data?.accounts).length);
    return room.call("run", {
      task: m.task || undefined,
      target:m.target, selected:m.selected,
      id: m.id,
      ...(m.fresh && { new: true }),
      text: m.text,
      members: people,
      file, attachments,
      ...(paid && { paid: true }),
    });
  }, []);
  // `typed`: it comes from the box, which is free again for the next one.
  const checking = useRef(false);
  const post = useCallback(async (m: Outgoing, typed = false) => {
    const { room } = now.current;
    const { data, project, task } = room;
    if (checking.current) return;
    checking.current = true;
    const id = crypto.randomUUID(), { key, draft } = room;
    const restore = () => {
      if (typed) room.unsend({ id, task, project, text:draft.text, file:m.file, people:m.people, at:Date.now(), fresh:!task });
    };
    if (typed) room.write({ text:"", file:undefined, people:undefined },key);
    let destination;
    try {
      const shown = costly(m.people, data?.accounts);
      if (hosted && shown.length && !(await agreed(m.people,shown))) return restore();
      destination = await room.destination(m.people.length > 0);
      const changed = costly(m.people,destination.accounts).filter(a=>!hosted || !shown.some(b=>b.id===a.id && b.name===a.name));
      if (!(await agreed(m.people, changed)) || room.key !== now.current.room.key) return restore();
    } catch (error) {
      restore();
      room.fail((error as Error).message);
      return;
    } finally { checking.current = false; }
    const {target, selected, accounts} = destination;
    if(m.file?.refs && (target!=="cloud" || selected!==data?.selected || data?.running?.canSay)) {
      restore();
      room.fail("Kiểm tra nơi chạy và đợi lượt hiện tại kết thúc trước khi gửi tệp.");
      return;
    }
    const local = data && target === "local";
    follow.current = true;
    stay.current = now.current.older;
    const sent: Sent = { id, task, project, target, selected, paid:!!costly(m.people,accounts).length, text: m.text, file: m.file, at: Date.now(), people: m.people, fresh: !task };
    if (local) {
      let went = false;
      await room.act(async () => {
        const args = await localRun(m, now.current.plan, { ...data, target }, id);
        if (!args) return;
        const v = await room.call("run", { ...args, base: data.tasks.find((t) => t.id === task)?.version || 0 });
        went = true;
        room.land(project, v.task);
      });
      if (typed && !went) room.unsend({ ...sent, text: draft.text });
      return;
    }
    const say = selected === data?.selected && target === data?.target && data?.running?.canSay ? m.to || true : undefined;
    void room.send({ ...sent, task: task || crypto.randomUUID(), say }, deliver);
  }, []);
  const settings = useCallback((at: string) => now.current.go("#settings/" + at), []);
  const [asked, from] = useState<Asked>();
  const acts = useMemo<Acts>(() => {
    const { act, call } = { act: (job: () => Promise<unknown>) => now.current.room.act(job), call: ((op, v) => now.current.room.call(op, v)) as State["call"] };
    return {
      save: async (e) => {
        let id = "";
        const yes = await act(async () => (id = (await call("note", { text: noteText(e), ref: e.id })).id));
        if (yes) toast("Đã ghi nhớ", "good", { label: "Hoàn tác", run: () => void act(() => call("note", { id, remove: true })) });
      },
      forget: (id) => void forget(now.current.room, id),
      open: view,
      retry: async (e, f) => {
        const { key } = now.current.room;
        let file: Outgoing["file"]=e.attachments?.length ? { refs:e.attachments, name:e.file||"Tệp",text:"",size:e.attachments.reduce((n,f)=>n+f.size,0) } : undefined;
        const load = async () => {
          const { name, data } = await call("artifact", { ref: f!.id });
          const bytes = bytesOf(data);
          file = { name, text: textOf(bytes) || "", size: bytes.length };
        };
        if (f && !(await act(load))) return;
        // Loading took a moment, and the request belongs nowhere else.
        if (key !== now.current.room.key) toast("Chưa gửi lại, vì bạn đã mở cuộc trò chuyện khác.", "warn");
        else void post({ text: e.text, file, people: idsOf(e, now.current.roster) });
      },
      accounts: () => settings("accounts"),
      changes: (e, undone) => compare({ e, undone }),
      trace: (path) => from({ path }),
      saveDraft: async (e) => {
        if (await act(() => call("saveDraft", { id:e.id, confirmed:true }))) compare(undefined);
      },
      undo: async (e) => {
        const yes = await ask({
          title: "Hoàn tác " + (e.saved?.length || "") + " tệp?",
          text: "Các tệp trở về bản trước khi các AI sửa.",
          action: "Hoàn tác",
          danger: true,
        });
        if (yes) await act(() => call("undo", { id: e.id, confirmed: true }));
      },
      replan: (e) =>
        void post({
          text: "Lập lại kế hoạch, thêm " + e.need!.join(", ") + ".",
          people: now.current.sticky,
        }),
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
        : running && !running.canSay
          ? running.approval
            ? "Trả lời thẻ duyệt trước"
            : "Đợi lượt này xong"
          : room.sent.some((m) => !m.problem) || (data?.target === "local" && room.busy)
            ? sending
            : undefined;
  const address = (tag: string) => {
    const all = running?.crew?.members.map(seat) || [],
      to = all.find((x) => x.tag === tag);
    if (!to) return;
    write({ text: readdress(room.draft.text, all, to) });
    box()?.focus();
  };
  const blank = !task && !room.sent.length;
  // A new project has nothing the AIs could read or change. Asked again when settings close.
  const fresh =
    hosted && cloud && blank && !!data && !data.loading && !data.tasks.length && project !== "Cá nhân" && !location.hash.startsWith("#settings");
  useEffect(() => {
    if (!fresh) return;
    let current = true;
    call("hybrid", { action: "state" }).then(
      (v) => current && strip(!v.offline && !v.files.length ? project : ""),
      () => {}, // Only a hint. Every real problem shows elsewhere.
    );
    return () => void (current = false);
  }, [fresh, call]);
  const title = thread?.title || room.sent.at(-1)?.text.slice(0, 80) || "Cuộc trò chuyện mới";
  useTabTitle(
    blank ? "Memory Hub" : title,
    !!running,
    !!data?.approval,
    data?.rows.findLast((e) => e.type === "finish")?.state,
  );
  // The browser takes the keyboard from a button that is switched off or goes away.
  const typing = useRef(false);
  useLayoutEffect(() => {
    if (room.busy) typing.current = document.activeElement !== document.body;
    else if (typing.current && document.activeElement === document.body && matchMedia("(pointer: fine)").matches) box()?.focus();
  }, [room.busy]);
  const back = (
    <div className="outcomeActs">
      <Button size="s" disabled={room.busy} onClick={() => void act(() => call("stop"))}>
        Rút lại
      </Button>
    </div>
  );
  const live = running && (
    <Live running={running} accounts={roster} pick={running.canSay ? address : undefined} />
  );
  const sent = room.sent.map((m) => (
    <Pending
      key={m.id}
      m={m}
      room={room}
      elsewhere={!!elsewhere}
      away={roster.find((p) => p.state === "login" && m.people.includes(p.id))?.name}
      connect={() => settings("accounts")}
      name={roster.find((p) => p.tag === m.say)}
      again={(s) => void room.act(async () => {
        if (s.project !== room.project) return;
        const next = await room.destination(s.people.length > 0);
        if (room.key !== now.current.room.key) return;
        if (next.selected !== s.selected || next.target !== s.target) {
          room.unsend(s);
          throw Error("Nơi chạy đã đổi. Tin đã về ô soạn để bạn kiểm tra và gửi lại.");
        }
        if (await agreed(s.people,next.accounts))
          await room.send({...s,...{target:next.target,selected:next.selected},paid:!!costly(s.people,next.accounts).length},deliver);
      })}
    />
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
            <div className="headText">
              <h1>{title}</h1>
              {/* With the list closed, nothing else names the project. */}
              {!panes.left.open && <p>{project}</p>}
            </div>
          )}
          {thread && !naming && (
            <Menu label="Tùy chọn cuộc trò chuyện" place="bottom-start" items={threadActions(thread, room, () => name(true))}>
              <Ellipsis />
            </Menu>
          )}
          <span className="space" />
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
              <Welcome none={none} bare={bare === project && !data?.tasks.length} go={settings} />
            ) : data?.loading ? (
              <Waiting lines={6} />
            ) : (
              <>
                {list.map((x) => (
                  <Turn
                    key={x.id}
                    {...{ x, acts, notes }}
                    last={x === last}
                    live={x === at}
                    // Only what it uses, so the other turns are not drawn again.
                    none={x === last ? none : undefined}
                    hit={hit && x.rows.has(hit.id) ? hit : undefined}
                    accounts={roster}
                  >
                    {data?.here && data.projectAccess && x.ask && x.end && (data.pictureTurns?.includes(x.ask.id) || x.ask.attachments?.some(f=>/\.png$/i.test(f.name))) && <Pictures key={x.ask.id+x.end.id} call={room.call} folder={data.folder} device={data.workload?.device} msg={x.ask.id}/>}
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
                  <Notice>
                    {thread.needsApproval
                      ? "Chờ duyệt trên " + (thread.machine || "máy đích") + ". Mở Hub Windows trên máy đó để duyệt."
                      : (thread.machine || "Máy khác") + " đang làm. Kết quả tự hiện ở đây."}
                    {back}
                  </Notice>
                )}
                {thread?.state === "waiting" && (
                  <Notice tone="warn">
                    {!thread.vps
                      ? "Chưa thấy tín hiệu từ " + (thread.machine || "máy đích") + ". Hub tự kiểm tra lại và giữ nguyên lượt này."
                      : thread.machine === "máy này"
                        ? "Máy này đang mất mạng. Các AI trên VPS vẫn làm tiếp, kết quả tự hiện khi có mạng lại."
                        : "VPS vẫn giữ việc này. Máy đã gửi tin đang tắt hoặc mất mạng, kết quả tự hiện ở đây."}
                    {!thread.vps && back}
                  </Notice>
                )}
                {thread?.state === "pending" && last?.ask && (
                  <Notice>
                    Một ứng dụng khác giao việc này. AI chỉ bắt đầu khi bạn gửi.
                    <div className="outcomeActs">
                      <Button size="s" disabled={room.busy} onClick={() => void act(() => call("reject"))}>
                        Từ chối
                      </Button>
                      <Button
                        size="s"
                        onClick={() => {
                          write({ text: last.ask!.text });
                          box()?.focus();
                        }}
                      >
                        Xem trước khi gửi
                      </Button>
                    </div>
                  </Notice>
                )}
                {thread?.state === "review" && (
                  <Notice tone="warn">
                    Lượt trước bị ngắt giữa chừng trên {thread.machine || "máy khác"}. Kiểm tra tệp trên máy đó trước khi gửi tiếp.
                    <div className="outcomeActs">
                      <Button size="s" disabled={room.busy} onClick={() => void act(() => call("release"))}>
                        Đã kiểm tra, làm tiếp
                      </Button>
                    </div>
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
            {room.lost && <Notice tone="warn">Mất kết nối. Hub đang thử lại, nội dung đang viết vẫn còn.</Notice>}
            {room.error && (
              <Notice tone="bad" close={() => room.fail("")}>
                {room.error}
              </Notice>
            )}
            {data?.workload && data.folder && !hosted && <WorkStatus key={project} room={room} open={open}/>}
            {data?.projectAccess?.sql && data.folder && !hosted && <SqlApproval key={project} device={data.projectAccess.sql} project={project} folder={data.folder}/>}
            {approval && task && (
              <Approve key={approval.id}
                project={project} approval={{...approval,duration:data?.workload?.mode}}
                busy={room.busy}
                grant={(box,download,shareQA) =>
                  void act(() =>
                    call("grant", { id: approval.id, confirmed: true, box, download, ...(shareQA && {shareQA:true}) }).then(result=>{if(result?.sent)toast("Đã gửi. Nếu sau 15 giây máy chưa nhận, hãy duyệt trên máy.");return result;}).catch((e) => {
                      // The card itself says that the files changed, and offers a new plan.
                      if (!/^Tệp đã đổi sau khi lập kế hoạch/.test((e as Error).message)) throw e;
                    }),
                  )
                }
                decline={() => void act(() => (data?.approval ? call("decline", { id: approval.id }) : call("stop")))}
                replan={() => void post({ text: "Các tệp đã đổi. Lập lại kế hoạch trên bản mới nhất.", people: sticky })}
              />
            )}
            <Composer
              {...{ room, roster, sticky }}
              data={data}
              send={(m) => void post(m, true)}
              stop={() => void act(() => call("stop"))}
              connect={cloud ? () => settings("accounts") : undefined}
              blocked={held}
              pc={
                elsewhere
                  ? {
                      ordered: "Codex trả lời.",
                      note: asleep ? (
                        <>
                          <span>{elsewhere} đang ngoại tuyến.</span>
                          <Button
                            size="s"
                            kind="quiet"
                            busy={room.busy}
                            onClick={async () => {
                              if (await act(() => room.chooseTarget("cloud")))
                                toast("VPS trả lời trong " + project);
                            }}
                          >
                            Để VPS trả lời
                          </Button>
                        </>
                      ) : (
                        <>
                          <span>{elsewhere} chỉ trả lời câu hỏi, không sửa tệp.</span>
                          <Button size="s" kind="quiet" aria-label="Đổi nơi AI làm việc" onClick={() => settings("files")}>
                            Đổi
                          </Button>
                        </>
                      ),
                    }
                  : cloud
                    ? undefined
                    : { ordered: "Codex làm, Antigravity phản biện nếu máy này có.", tools: <LocalTools plan={plan} change={setPlan} /> }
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
              <p>Các AI dùng những điều này khi làm việc trong {project}.</p>
            </div>
            <IconButton size="s" className="rightToggle" label="Đóng Ghi nhớ" onClick={() => flip("right", false)}>
              <X />
            </IconButton>
          </header>
          <div className="panelTabs">
            <Segmented
              label="Phần đang xem"
              value={shelf}
              options={[
                { value: "notes", label: "Ghi nhớ" },
                { value: "docs", label: "Tài liệu" + (data?.documents?.length ? " · " + data.documents.length : "") },
              ]}
              onChange={turnShelf}
            />
          </div>
          {shelf === "docs" ? <Documents room={room} /> : <Memory room={room} open={open} forget={(id) => void forget(room, id)} />}
          {panes.right.open && <Divider side="right" pane={panes.right} close={() => flip("right", false)} />}
        </aside>
      )}
      {asked && <Origin asked={asked} call={call} open={open} close={() => from(undefined)} />}
      {viewing && <FileView e={viewing} call={call} close={() => view(undefined)} />}
      {comparing && <Changes {...comparing} drop={acts.drop} call={call} close={() => compare(undefined)} />}
    </div>
  );
}
const costly = (people: string[], all: Account[] = []) => all.filter((p) => people.includes(p.id) && p.method === "api");
// Money is spent only after a yes.
async function agreed(people: string[], all?: Account[]) {
  const paid = costly(people, all);
  return (
    !paid.length ||
    ask({
      title: "Dùng tài khoản tính phí?",
      text: paid.map((p) => p.name).join(", ") + " tính phí theo lượt dùng. Tin nhắn này sẽ phát sinh phí.",
      action: "Gửi và chấp nhận phí",
    })
  );
}
// The browser tab says what happened while the person was elsewhere.
function useTabTitle(title: string, running: boolean, waits: boolean, end = "") {
  const [news, tell] = useState("");
  const before = useRef(running);
  useEffect(() => {
    if (before.current && !running && document.hidden)
      tell(/failed|partial|unverified/.test(end) ? "Chưa xong" : /cancelled|declined/.test(end) ? "" : "Đã xong");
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
  (Array.isArray(e.people)
    ? e.people.map((t) => roster.find((p) => p.tag === t)?.id)
    : // A run on this PC names its programs.
      (e.flow || []).filter((id) => roster.some((p) => p.id === id))
  ).filter((id): id is string => !!id);

// A message the Hub has not confirmed yet. On its way to another computer it
// can still be taken back, as long as that one has not begun.
function Pending({
  m,
  room,
  elsewhere,
  away,
  name,
  connect,
  again,
}: {
  m: Sent;
  room: State;
  elsewhere: boolean;
  // Who it is for, when that one has to sign in first. Sending again changes nothing then.
  away?: string;
  // The only one it is for.
  name?: Account;
  connect: () => void;
  again: (m: Sent) => void;
}) {
  const [backing, back] = useState(false);
  const problem = !backing && m.problem;
  function edit() {
    // The name left the text when it was sent.
    room.unsend(name ? { ...m, text: "@" + written(name) + " " + m.text } : m);
    box()?.focus();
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
        <Notice tone="bad">
          Chưa gửi được. {problem}
          <div className="outcomeActs">
            <Button size="s" onClick={edit}>
              Sửa lại
            </Button>
            {away ? (
              <Button size="s" onClick={connect}>
                Đăng nhập lại {away}
              </Button>
            ) : (
              <Button size="s" onClick={() => again(m)}>
                Gửi lại
              </Button>
            )}
          </div>
        </Notice>
      )}
    </section>
  );
}
// `bare`: the project has no files yet.
function Welcome({ none, bare, go }: { none?: ReturnType<typeof nobody>; bare: boolean; go: (at: string) => void }) {
  return (
    <div className="welcome">
      <img src={logo} alt="" />
      <h2>Hôm nay mình làm gì?</h2>
      {none ? (
        <>
          <p>{none.text} để bắt đầu.</p>
          <Button kind="primary" onClick={() => go("accounts")}>
            {none.button}
          </Button>
        </>
      ) : bare ? (
        <>
          <p>Dự án này chưa có tệp. Tải tệp lên để AI đọc và sửa được.</p>
          <Button icon={<Upload />} onClick={() => go("files")}>
            Tải tệp lên
          </Button>
        </>
      ) : (
        <p>Hub tự chọn AI phụ trách. Muốn tự chọn thì gõ @ rồi tên AI.</p>
      )}
    </div>
  );
}
