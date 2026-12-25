// The message box: text with highlighted names, one file, and who it goes to.
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowUp, CircleAlert, FileText, Monitor, Paperclip, SlidersHorizontal, Square, X } from "lucide-react";
import { AgentName } from "./agent-tags";
import { pathIssue } from "./file-rules";
import { fold, textOf, type Account, type View } from "./hub";
import type { Member } from "./live";
import { Mark, title } from "./marks";
import { decoratedTag, nameIcon, scanTags } from "./mentions.mjs";
import { ModelChoice, describe } from "./models";
import { PeoplePicker, standing } from "./people";
import { combine,drop as dropUpload,upload,isPicture } from "./uploads";
import type { Room,Upload } from "./room-state";
import { hosted } from "./transport";
import { IconButton, Popover, cx } from "./ui";

export type Outgoing = {
  text: string;
  file?: Upload;
  // Account ids, or the tag of one person while a run is going on.
  people: string[];
  to?: string;
};
const most = 24000;
// Said beside the message itself, so the box only waits.
export const sending = "Đang gửi";

type Named = { tag: string; name: string };
const low = (s: string) => s.toLowerCase().normalize("NFC");
// The name as it stands on the card, when the Hub finds the account by it.
function card(p: Named) {
  const name = p.name.replace(nameIcon, "").trim();
  return low(name).replaceAll(" ", "_") === low(p.tag) ? name : p.tag;
}
export const written = (p: Named) => decoratedTag(p).replace(p.tag, () => card(p));
// Typed with tone marks, they count. Typed without, they do not.
const same = (typed: string, name: string) => typed === low(name) || (typed === fold(typed) && typed === fold(name));
const after = /^(?:$|[\s:,.!?？;→-]|\p{Extended_Pictographic}|\p{Regional_Indicator})/u;
// The AIs are called by tag: "@Codex_2" for the card "Codex 2". A name typed as
// it is written gives way to its tag. Both are equally long, so every place in
// the text stays where it was.
export function named(text: string, people: Named[]) {
  for (const m of text.matchAll(/(?:^|[\s,;→])@/gu)) {
    const from = m.index + m[0].length,
      typed = (p: Named) => low(text.slice(from, from + p.tag.length)),
      exact = (p: Named) => Number([card(p), p.tag].some((n) => typed(p) === low(n)));
    // The longest name wins, then the one with the same tone marks.
    const [p, other] = people
      .filter((p) => after.test(text.slice(from + p.tag.length)) && [card(p), p.tag].some((n) => same(typed(p), n)))
      .sort((a, b) => b.tag.length - a.tag.length || exact(b) - exact(a));
    if (!p || (other?.tag.length === p.tag.length && exact(other) === exact(p))) continue;
    text = text.slice(0, from) + p.tag + text.slice(from + p.tag.length);
  }
  return text;
}
// "@Codex" also finds the accounts of Codex, whatever they are called.
export const suggested = <T extends Named & { agent: string }>(typed: string, people: T[]) => {
  const q = low(typed);
  return people.filter((p) =>
    [card(p), p.tag, title[p.agent] || ""].some((n) => low(n).startsWith(q) || (q === fold(q) && fold(n).startsWith(q))),
  );
};
export const seat = (m: Member): Account => ({ id: m.tag, tag: m.tag, name: m.role === "helper" ? m.tag : m.name, agent: m.agent });
// The same message, now for this one.
export function readdress(text: string, all: Account[], to: Account) {
  const [first] = scanTags(named(text, all), all).found,
    rest = first && !text.slice(0, first.start).trim() ? text.slice(first.end) : text;
  return "@" + written(to) + " " + rest.trimStart();
}

const places = hosted ? "tải lên trong Cài đặt → Dự án & tệp." : "chép vào thư mục của dự án, xem trong Cài đặt → Dự án & tệp.",
  onlyOne = "Mỗi tin nhắn chỉ kèm một tệp. Nhiều tệp thì " + places;
// Excel and older programs write their text in other ways than the web does.
export function decode(bytes: Uint8Array<ArrayBuffer>) {
  const wide = { "255,254": "utf-16le", "254,255": "utf-16be" }[bytes.slice(0, 2).join()],
    text = wide ? new TextDecoder(wide).decode(bytes) : (textOf(bytes) ?? new TextDecoder("windows-1258").decode(bytes).normalize("NFC"));
  // Pictures, PDF and Word are full of signs that no text has.
  return /[\0-\x08\x0e-\x1a\x1c-\x1f]/.test(text) ? undefined : text;
}
async function read(f: File) {
  const part = async (end = f.size) => decode(new Uint8Array(await f.slice(0, end).arrayBuffer()));
  const start = await part(4000).catch(() => undefined);
  if (start !== undefined && f.size > 60000) 
    // A project takes no tables and no logs.
    throw Error("Tệp đính kèm tối đa 60 KB. " + (pathIssue(f.name) ? "Hãy chia thành nhiều tệp nhỏ hơn." : "Tệp lớn hơn thì " + places));
  const text = start === undefined ? start : await part();
  if (text === undefined)
    throw Error(
      /\.xlsx?$/i.test(f.name)
        ? "Chưa đọc được tệp Excel. Trong Excel, lưu thành “CSV UTF-8” rồi đính kèm lại."
        : "Chưa đọc được tệp này. Đính kèm được tệp chữ như .txt, .md, .csv.",
    );
  if (!text.trim()) throw Error("Tệp này trống.");
  return { name: f.name, text, size: f.size };
}

export function Composer({
  room,
  data,
  roster,
  sticky,
  send,
  stop,
  connect,
  blocked,
  pc,
}: {
  room: Room;
  data?: View;
  roster: Account[];
  // Who the last message in this conversation went to.
  sticky: string[];
  send: (m: Outgoing) => void;
  stop: () => void;
  connect?: () => void;
  // Why nothing can be sent right now.
  blocked?: string;
  // Set when the programs on a computer do the work: this one, or another one
  // that only answers questions.
  pc?: { ordered: string; tools?: ReactNode; note?: ReactNode };
}) {
  const { draft, write } = room;
  const text = draft.text;
  const running = data?.running;
  const crowd = running?.canSay ? running.crew?.members || [] : null;
  const seats = useMemo(() => (crowd || []).map(seat), [crowd]);
  const names = crowd ? seats : roster;
  // An account that is off in this project is known too, only nobody can call it.
  const all = crowd || pc ? names : data?.accounts,
    plain = named(text, names),
    { found: calls, problem } = scanTags(plain, all || []);
  const found = calls.filter((f) => f.profile && f.profile.enabled !== false),
    // The name of a program is not enough where accounts answer.
    stray = !pc && calls.find((f) => !f.profile);
  const unknown = all && (problem || (stray && "Không tìm thấy @" + stray.tag + ". Gõ @ để chọn lại tài khoản."));
  const every = [...new Set(found.map((f) => f.profile!.id))],
    tagged = every.slice(0, 4),
    spare = !crowd && !pc && every.length > 4;
  const marked = pc ? calls : spare ? found.filter((f) => tagged.includes(f.profile!.id)) : found;
  const target = crowd && found[0] && !plain.slice(0, found[0].start).trim() ? found[0] : undefined;
  // Somebody picked earlier may have left the project since.
  const chosen = tagged.length ? tagged : (draft.people ?? sticky).filter((id) => roster.some((p) => p.id === id));

  const area = useRef<HTMLTextAreaElement>(null),
    shade = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null),
    tune = useRef<HTMLButtonElement>(null);
  const [mention, look] = useState<{ pos: number; q: string } | null>(null),
    [at, move] = useState(0),
    [over, hover] = useState(false),
    // What went wrong with a file. It stays until the next one, or the next message.
    [trouble, warn] = useState(""),
    [models, showModels] = useState(false);
  const options = mention ? suggested(mention.q, names) : [];
  const hint =
    trouble || (!options.length && (unknown || (spare && "Mỗi tin nhắn gửi cho tối đa 4 AI. Các tên sau đó không nhận được tin.")));

  // Coming back to a conversation puts the cursor where one writes.
  useEffect(() => {
    warn("");
    if (matchMedia("(pointer: fine)").matches) area.current?.focus({ preventScroll: true });
  }, [room.key]);

  function lookup(el: HTMLTextAreaElement) {
    const pos = el.selectionStart,
      match = el.value.slice(0, pos).match(/(?:^|[\s,;→])@([\p{L}\p{M}\p{N}_ ]*)$/u);
    look(match ? { q: match[1], pos } : null);
    move(0);
  }
  // Set in the same step as the text, so the next key lands in the right place.
  const cursor = useRef(-1);
  useLayoutEffect(() => {
    if (cursor.current < 0) return;
    area.current?.focus();
    area.current?.setSelectionRange(cursor.current, cursor.current);
    cursor.current = -1;
  });
  const place = (next: string, at: number) => {
    cursor.current = at;
    write({ text: next });
    look(null);
  };
  function insert(p: Account) {
    if (!mention) return;
    const start = mention.pos - mention.q.length,
      name = written(p),
      tail = text.slice(mention.pos).replace(/^[\p{L}\p{M}\p{N}_]*\s*/u, "");
    place(text.slice(0, start) + name + " " + tail, start + name.length + 1);
  }
  // Names typed in the text and names picked in the list are the same choice.
  function toggle(id: string) {
    if (!tagged.length) return write({ people: chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id] });
    if (tagged.includes(id)) {
      let next = text;
      for (const f of found.filter((f) => f.profile!.id === id).reverse())
        next = next.slice(0, f.start) + next.slice(f.end).replace(/^\s+/, "");
      write({ text: next, people: tagged.length === 1 ? [] : draft.people });
    } else {
      const end = found.at(-1)!.end,
        p = roster.find((x) => x.id === id)!;
      write({ text: text.slice(0, end) + " @" + written(p) + text.slice(end) });
    }
  }
  function auto() {
    let next = text;
    for (const f of [...found].reverse()) next = next.slice(0, f.start) + next.slice(f.end).replace(/^\s+/, "");
    write({ text: next, people: [] });
  }
  const [uploading,busyUpload]=useState(false);
  const moving=useRef(false);
  const [largeFile,offer]=useState<{file:File;key:string}>();
  const attach = useCallback(
    async (files?: FileList | File[] | null, bulk=false) => {
      const list=Array.from(files || []), [f, more]=list;
      if (!f || moving.current) return;
      // One small text file can still be opened and downloaded from a message.
      const advanced=data?.uploads && !crowd && ((hosted ? bulk : f.size>60000) || !!more || draft.file || isPicture(f) || /\.(?:pdf|docx|xlsx|pptx)$/i.test(f.name));
      if (draft.file && !advanced) return warn(onlyOne);
      if (advanced && draft.file && !draft.file.refs) list.unshift(new File([draft.file.text],draft.file.name,{type:"text/plain"}));
      offer(undefined);
      if(more && !advanced) return warn(onlyOne);
      moving.current=true;
      busyUpload(true);
      warn("");
      try {
        if (advanced) for(const f of list) {
          if (isPicture(f)) {
            if (f.size>20000000) throw Error("Mỗi tệp tối đa 20 MB.");
            const image=await createImageBitmap(f).catch(()=>{throw Error("Chưa đọc được tệp này. Kiểm tra định dạng ảnh.");});
            const pixels=image.width*image.height; image.close();
            if(pixels>24000000) throw Error("Kích thước ảnh quá lớn.");
          }
        }
        const file=advanced ? await upload(room,list) : await read(f);
        write({file});
        area.current?.focus();
      } catch (e) {
        if (!advanced && data?.uploads && !crowd && f.size>60000 && f.size<=20000000) offer({file:f,key:room.key});
        warn((e as Error).message);
      } finally {moving.current=false; busyUpload(false);}
    },
    [write, draft.file, room, data?.uploads, crowd],
  );
  // A file may be dropped anywhere in the room. The browser would open it instead.
  useEffect(() => {
    const box = area.current!.closest<HTMLElement>(".room");
    if (!box) return;
    const drag = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes("Files")) return;
      e.preventDefault();
      hover(true);
    };
    const leave = (e: DragEvent) => box.contains(e.relatedTarget as Node | null) || hover(false);
    const drop = (e: DragEvent) => {
      hover(false);
      if (!e.dataTransfer?.files.length) return;
      e.preventDefault();
      void attach(e.dataTransfer.files,true);
    };
    box.addEventListener("dragover", drag);
    box.addEventListener("dragleave", leave);
    box.addEventListener("drop", drop);
    return () => {
      box.removeEventListener("dragover", drag);
      box.removeEventListener("dragleave", leave);
      box.removeEventListener("drop", drop);
    };
  }, [attach]);
  const words = (target ? plain.slice(target.end) : plain).trim();
  const images=draft.file?.refs?.filter(f=>f.preview)??[];
  const canSee=images.every(f=>f.localPhoto) && data?.here && chosen.length===1 && roster.some(p=>p.id===chosen[0] && p.agent==="codex");
  const ready = (!!words || !!draft.file) && words !== "@" && !!data && !blocked && !uploading && (!images.length || canSee);
  function submit() {
    if (!ready) return;
    warn("");
    send({ text: words || "Xem tệp đính kèm.", file: draft.file, people: crowd ? [] : chosen, to: target?.profile?.tag });
    // After a press on the button one writes on. On a phone this would keep the keyboard open.
    if (matchMedia("(pointer: fine)").matches) area.current?.focus();
  }
  function key(e: KeyboardEvent) {
    if (e.nativeEvent.isComposing) return;
    if (options.length) {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step) {
        e.preventDefault();
        return move((at + step + options.length) % options.length);
      }
      if (e.key === "Escape") {
        e.preventDefault();
        return look(null);
      }
      if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") {
        e.preventDefault();
        return insert(options[at]);
      }
      if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) look(null);
    }
    // A phone keyboard has no Shift+Enter, so there Enter makes a new line.
    if (e.key === "Enter" && !e.shiftKey && !matchMedia("(pointer: coarse)").matches) {
      e.preventDefault();
      submit();
    }
  }
  const lead = roster.find((p) => p.id === chosen[0]) || roster.find((p) => p.primary) || roster[0];
  const setup = lead && data?.models?.[lead.agent];
  // An account may have a model of its own. That one wins over the project's.
  const own = !!chosen.length && lead?.model;
  const modelText = own || (data?.autoModel ? "Model tự động" : setup?.model ? describe("", setup) : "Model mặc định");
  return (
    <form
      className={cx("composer", over && "over")}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {pc?.note && (
        <div className="boxNote">
          <Monitor aria-hidden="true" />
          {pc.note}
        </div>
      )}
      {hint && (
        <p className="boxNote warn" role="status">
          <CircleAlert aria-hidden="true" />
          <span>{hint}</span>
        </p>
      )}
      {largeFile?.key===room.key && data?.uploads && !crowd && <div className="boxNote">
        <button className="btn" type="button" onClick={()=>void attach([largeFile.file],true)}>Tải theo phần · {largeFile.file.name}</button>
      </div>}
      {uploading && <p className="boxNote" role="status">Đang tải tệp…</p>}
      {!!images.length && <p className="boxNote warn" role="status">{canSee?"Ảnh sẽ gửi cho Codex. Hãy che mật khẩu và thông tin riêng trước khi gửi. Ảnh động chỉ gửi khung đầu.":images.every(f=>f.localPhoto)?"Chọn một tài khoản Codex trên máy này để gửi ảnh.":"Nơi này chưa nhận ảnh. Bỏ ảnh để gửi các tệp khác."}</p>}
      {draft.file?.refs && <div className="uploadList">{draft.file.refs.map((f,i,refs)=><div className="chip" key={f.id}>
        {f.preview ? <img width={40} height={40} style={{objectFit:"contain"}} alt={"Xem trước "+f.name} src={f.preview}/> : <FileText aria-hidden="true"/>}
        <span>{f.name}</span><small>{Math.ceil(f.size/1000)} KB</small>
        <IconButton size="s" label={"Bỏ "+f.name} disabled={uploading} onClick={()=>{
          write({file:combine(refs.filter((_,j)=>i!==j))});
          void dropUpload(room,f).catch(()=>warn("Chưa xóa được bản tải lên. Hub sẽ dọn sau."));
          area.current?.focus();
        }}><X/></IconButton>
      </div>)}</div>}
      {draft.file && !draft.file.refs && (
        <div className="chip">
          <FileText aria-hidden="true" />
          <span>{draft.file.name}</span>
          <small>{Math.max(1, Math.round(draft.file.size / 1024))} KB</small>
          <IconButton
            size="s"
            label="Bỏ tệp đính kèm"
            onClick={() => {
              write({ file: undefined });
              warn("");
              area.current?.focus();
            }}
          >
            <X />
          </IconButton>
        </div>
      )}
      {!!options.length && (
        <div id="nameChoices" className="nameChoices" role="listbox" aria-label="Gợi ý tên AI">
          {options.map((p, i) => (
            <div
              key={p.id}
              id={"name" + i}
              className="option"
              role="option"
              aria-selected={at === i}
              data-active={at === i}
              ref={(el) => {
                if (at === i) el?.scrollIntoView({ block: "nearest" });
              }}
              onPointerMove={() => at !== i && move(i)}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => insert(p)}
            >
              <Mark id={p.agent} />
              <span>
                <span>
                  @<AgentName name={written(p)} />
                </span>
              </span>
              <small>
                {crowd
                  ? crowd.find((m) => m.tag === p.tag && m.role === "helper")?.name || title[p.agent]
                  : [title[p.agent], standing(p).text].filter(Boolean).join(" · ")}
              </small>
            </div>
          ))}
        </div>
      )}
      <div className="editor">
        <div className="shade" ref={shade} aria-hidden="true">
          {marked.map((f, i) => (
            <Fragment key={f.start}>
              {text.slice(marked[i - 1]?.end || 0, f.start)}
              <mark className="agentTag">{text.slice(f.start, f.end)}</mark>
            </Fragment>
          ))}
          {text.slice(marked.at(-1)?.end || 0)}
          {text.endsWith("\n") ? "\u200b" : ""}
        </div>
        <textarea
          ref={area}
          aria-label="Tin nhắn"
          placeholder={
            draft.file
              ? "Viết điều bạn cần với tệp này"
              : crowd
                ? "Nhắn thêm cho các AI đang làm"
                : room.task
                  ? "Nhắn tiếp"
                  : "Nhắn việc cần làm"
          }
          value={text}
          rows={1}
          maxLength={most}
          aria-autocomplete="list"
          aria-controls={options.length ? "nameChoices" : undefined}
          aria-activedescendant={options.length ? "name" + at : undefined}
          onScroll={(e) => {
            if (shade.current) shade.current.scrollTop = e.currentTarget.scrollTop;
          }}
          onClick={(e) => lookup(e.currentTarget)}
          onBlur={() => look(null)}
          onChange={(e) => {
            write({ text: e.target.value });
            lookup(e.currentTarget);
          }}
          onPaste={(e) => {
            // Text copied from Word or Excel also carries a picture of itself.
            if (!e.clipboardData.files.length || e.clipboardData.getData("text/plain")) return;
            e.preventDefault();
            void attach(e.clipboardData.files,true);
          }}
          onKeyDown={key}
        />
      </div>
      <div className="tools">
        <IconButton label={data?.uploads ? "Đính kèm tệp" : "Đính kèm tệp văn bản"} onClick={() => input.current?.click()}>
          <Paperclip />
        </IconButton>
        <input
          ref={input}
          type="file"
          multiple={!!data?.uploads && !crowd}
          hidden
          tabIndex={-1}
          onChange={(e) => {
            void attach(e.target.files);
            e.target.value = "";
          }}
        />
        {!crowd && (
          <>
            <PeoplePicker
              {...{ people: roster, chosen, toggle, auto, connect }}
              ordered={pc?.ordered}
            />
            {data?.models && (
              <button
                ref={tune}
                type="button"
                className={cx("tool modelTool", models && "on")}
                aria-haspopup="dialog"
                aria-expanded={models}
                aria-label={"Model: " + modelText.replace(/^Model /, "")}
                data-tip={models ? undefined : "Model và mức suy luận"}
                onClick={() => showModels(!models)}
              >
                <SlidersHorizontal />
                <span>{modelText}</span>
              </button>
            )}
            {pc?.tools}
          </>
        )}
        {models && (
          <Popover
            anchor={tune}
            place="top-start"
            role="dialog"
            aria-label="Model và mức suy luận"
            className="tuning"
            close={(back) => {
              showModels(false);
              if (back) tune.current?.focus();
            }}
          >
            <ModelChoice room={room} agent={lead?.agent} />
            {own && (
              <p className="faint">
                {lead.name} dùng riêng {own}. Đổi trong Cài đặt → Tài khoản AI.
              </p>
            )}
          </Popover>
        )}
        <span className="toolNote" role={blocked && blocked !== sending ? "status" : undefined}>
          {(blocked !== sending && blocked) || (target ? "Gửi riêng " + target.profile!.name : crowd ? "Gửi người phụ trách" : "")}
        </span>
        <span className="sendArea">
          {running && (
            <IconButton className="stop" label="Dừng" onClick={stop}>
              <Square />
            </IconButton>
          )}
          <button type="submit" className="send" aria-label="Gửi" data-tip="Gửi (Enter)" disabled={!ready}>
            <ArrowUp />
          </button>
        </span>
      </div>
    </form>
  );
}
