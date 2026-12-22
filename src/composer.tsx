// The message box: text with highlighted names, one file, and who it goes to.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ArrowUp, FileText, Monitor, Paperclip, SlidersHorizontal, Square, X } from "lucide-react";
import { AgentName, MentionText } from "./agent-tags";
import { textOf, type Account, type View } from "./hub";
import { Mark, title } from "./marks";
import { decoratedTag, scanTags } from "./mentions.mjs";
import { ModelChoice, describe } from "./models";
import { PeoplePicker, standing } from "./people";
import type { Room } from "./room-state";
import { IconButton, Popover, cx, toast } from "./ui";

export type Outgoing = {
  text: string;
  file?: { name: string; text: string; size: number };
  // Account ids, or the tag of one person while a run is going on.
  people: string[];
  to?: string;
};
const most = 24000;

async function read(f: File) {
  if (f.size > 60000) throw Error("Tệp đính kèm tối đa 60 KB. Tệp lớn hơn thì thêm vào dự án.");
  const text = textOf(await f.arrayBuffer());
  if (text === undefined) throw Error("Chỉ đính kèm được tệp văn bản lưu dạng UTF-8.");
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
  pc?: { ordered: string; tools?: React.ReactNode; note?: string };
}) {
  const { draft, write } = room;
  const text = draft.text;
  const running = data?.running;
  const crowd = running?.canSay ? running.crew?.members || [] : null;
  const seats = useMemo<Account[]>(
    () =>
      (crowd || []).map((m) => ({ id: m.tag, tag: m.tag, name: m.role === "helper" ? m.tag : m.name, agent: m.agent })),
    [crowd],
  );
  const names = crowd ? seats : roster;
  const found = scanTags(text, names).found.filter((f) => f.profile);
  const tagged = [...new Set(found.map((f) => f.profile!.id))].slice(0, 4);
  const target = crowd && found[0] && !text.slice(0, found[0].start).trim() ? found[0] : undefined;
  // Somebody picked earlier may have left the project since.
  const chosen = tagged.length ? tagged : (draft.people ?? sticky).filter((id) => roster.some((p) => p.id === id));

  const area = useRef<HTMLTextAreaElement>(null),
    shade = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null),
    tune = useRef<HTMLButtonElement>(null);
  const [mention, look] = useState<{ pos: number; q: string } | null>(null),
    [at, move] = useState(0),
    [over, hover] = useState(false),
    [models, showModels] = useState(false);
  const options = mention ? names.filter((p) => decoratedTag(p).toLowerCase().startsWith(mention.q.normalize("NFC"))) : [];

  // Coming back to a conversation puts the cursor where one writes.
  useEffect(() => {
    if (matchMedia("(pointer: fine)").matches) area.current?.focus({ preventScroll: true });
  }, [room.key]);

  function lookup(el: HTMLTextAreaElement) {
    const pos = el.selectionStart,
      match = el.value.slice(0, pos).match(/(?:^|[\s,;→])@([\p{L}\p{M}\p{N}_]*)$/u);
    look(match ? { q: match[1].toLowerCase(), pos } : null);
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
      name = decoratedTag(p),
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
      write({ text: text.slice(0, end) + " @" + decoratedTag(p) + text.slice(end) });
    }
  }
  function auto() {
    let next = text;
    for (const f of [...found].reverse()) next = next.slice(0, f.start) + next.slice(f.end).replace(/^\s+/, "");
    write({ text: next, people: [] });
  }
  const attach = useCallback(
    async (f?: File) => {
      if (!f) return;
      try {
        write({ file: await read(f) });
        area.current?.focus();
      } catch (e) {
        toast((e as Error).message, "warn");
      }
    },
    [write],
  );
  const words = (target ? text.slice(target.end) : text).trim();
  const ready = !!words && !!data && !blocked;
  function submit() {
    if (!ready) return;
    send({ text: words, file: draft.file, people: crowd ? [] : chosen, to: target?.profile?.tag });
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
  const modelText = data?.autoModel ? "Model tự động" : setup?.model ? describe("", setup) : "Model mặc định";
  return (
    <form
      className={cx("composer", over && "over")}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        hover(true);
      }}
      onDragLeave={() => hover(false)}
      onDrop={(e) => {
        hover(false);
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        void attach(e.dataTransfer.files[0]);
      }}
    >
      {pc?.note && (
        <p className="placeNote">
          <Monitor aria-hidden="true" />
          {pc.note}
        </p>
      )}
      {draft.file && (
        <div className="chip">
          <FileText aria-hidden="true" />
          <span>{draft.file.name}</span>
          <small>{Math.max(1, Math.round(draft.file.size / 1024))} KB</small>
          <IconButton size="s" label="Bỏ tệp đính kèm" onClick={() => write({ file: undefined })}>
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
                  @<AgentName name={decoratedTag(p)} />
                </span>
              </span>
              <small>{crowd ? title[p.agent] : [title[p.agent], standing(p).text].filter(Boolean).join(" · ")}</small>
            </div>
          ))}
        </div>
      )}
      <div className="editor">
        <div className="shade" ref={shade} aria-hidden="true">
          <MentionText text={text} profiles={names} draft />
          {text.endsWith("\n") ? "\u200b" : ""}
        </div>
        <textarea
          ref={area}
          aria-label="Tin nhắn"
          placeholder={
            crowd ? "Nhắn thêm cho các AI đang làm" : room.task ? "Nhắn tiếp" : "Nhắn việc cần làm, gõ @ để gọi đúng AI"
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
            void attach(e.clipboardData.files[0]);
          }}
          onKeyDown={key}
        />
      </div>
      <div className="tools">
        <IconButton label="Đính kèm tệp văn bản" onClick={() => input.current?.click()}>
          <Paperclip />
        </IconButton>
        <input
          ref={input}
          type="file"
          hidden
          tabIndex={-1}
          onChange={(e) => {
            void attach(e.target.files?.[0]);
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
                aria-label={"Model: " + (data.autoModel ? "tự động" : modelText)}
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
          </Popover>
        )}
        <span className="toolNote" role={blocked ? "status" : undefined}>
          {blocked || (target ? "Gửi riêng " + target.profile!.name : crowd ? "Gửi người phụ trách" : "")}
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
