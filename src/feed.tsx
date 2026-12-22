// The conversation: what the person asked, how the AIs worked on it, and the result.
import { memo, useMemo, useRef, useState, type ReactNode } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import {
  ArrowDownToLine,
  Bookmark,
  Check,
  CircleCheck,
  CircleX,
  Copy,
  CornerDownRight,
  FileCheck2,
  FileDiff,
  FileText,
  ListChecks,
  Play,
  RotateCcw,
  ShieldCheck,
  Undo2,
  Users,
} from "lucide-react";
import { AgentName, MentionText, highlightMentions, type TagLabel } from "./agent-tags";
import { Mark, title } from "./marks";
import { scanTags } from "./mentions.mjs";
import { describe } from "./models";
import { clock, kilo, lasted, type Account, type Row } from "./hub";
import { Badge, Button, Fold, IconButton, Notice, cx, toast } from "./ui";

export type Exchange = {
  id: string;
  ask?: Row;
  work: Row[];
  answers: Row[];
  files: Row[];
  start?: Row;
  end?: Row;
  // The files this run saved were put back.
  undone?: boolean;
  // The ids of everything that belongs here.
  rows: Set<string>;
};
// What a person can do with one row. One stable object, so finished turns
// are never drawn again.
export type Acts = {
  save: (e: Row) => void;
  forget: (id: string) => void;
  open: (e: Row) => void;
  retry: (e: Row, file?: Row) => void;
  accounts: () => void;
  changes: (e: Row) => void;
  undo: (e: Row) => void;
  resume: (e: Row) => void;
  drop: (e: Row) => void;
};
// The file the owner sent along.
const given = (f: Row) => !!f.text?.startsWith("Tệp đầu vào");
const mine = (e: Row) => e.type === "user" || (e.type === "import" && ["human", "user"].includes(e.role || ""));
const silent = ["start", "step", "review", "note", "progress", "rename", "share", "branch", "feedback", "project", "conflict"];

// A run is named after the row the person acted on: a message, a plan, or the end
// of a run whose draft goes on. So it may belong to an older request.
export const requestOf = (list: Exchange[], run?: string) => (run && list.findLast((x) => x.rows.has(run))) || list.at(-1);

// One request and everything it led to. The talk between AIs goes into `work`,
// so the person first sees the question and the result.
export function exchanges(rows: Row[]): Exchange[] {
  const list: Exchange[] = [];
  const fresh = (id: string, ask?: Row): Exchange => {
    const x = { id, ask, work: [], answers: [], files: [], rows: new Set([id]) };
    list.push(x);
    return x;
  };
  const concluded = new Set(rows.filter((e) => e.conclusion).map((e) => e.run));
  for (const e of rows) {
    if (mine(e) && !e.live) {
      fresh(e.id, e);
      continue;
    }
    if (e.type === "undone") {
      const x = list.find((x) => x.end?.id === e.ref);
      if (x) x.undone = true;
      continue;
    }
    // A file only says which message it came with.
    const x = requestOf(list, e.run || e.ref) || fresh(e.id);
    x.rows.add(e.id);
    if (e.type === "start") x.start ??= e;
    if (silent.includes(e.type)) continue;
    if (["finish", "reject"].includes(e.type)) x.end = e;
    else if (e.type === "artifact") x.files.push(e);
    else if (e.type === "answer" || e.type === "import") {
      const build = x.work.some((w) => w.type === "plan" && w.steps?.some((s) => s.source === "test" || s.write));
      const aside = e.helper || e.to?.length || e.failed || build || (e.run && concluded.has(e.run) && !e.conclusion);
      (aside ? x.work : x.answers).push(e);
    } else x.work.push(e);
  }
  for (const x of list) {
    // A lead who asked others and never spoke again still has the last word.
    if (x.answers.length || !x.end || x.end.state === "failed") continue;
    const last = x.work.findLastIndex((e) => e.type === "answer" && !e.helper && !e.failed && e.text);
    const built = x.work.some((w) => w.type === "test");
    if (last >= 0 && !built) x.answers.push(...x.work.splice(last, 1));
  }
  return list;
}

function CopyButton({ text, label = "Sao chép" }: { text: () => string; label?: string }) {
  const [done, mark] = useState(false);
  return (
    <IconButton
      size="s"
      label={done ? "Đã sao chép" : label}
      onClick={() =>
        navigator.clipboard.writeText(text()).then(
          () => {
            mark(true);
            setTimeout(() => mark(false), 1600);
          },
          () => toast("Trình duyệt không cho sao chép.", "warn"),
        )
      }
    >
      {done ? <Check /> : <Copy />}
    </IconButton>
  );
}
function Code({ children }: { children?: ReactNode }) {
  const box = useRef<HTMLPreElement>(null);
  return (
    <div className="codeBox">
      <pre ref={box} tabIndex={0}>
        {children}
      </pre>
      <CopyButton label="Sao chép đoạn mã" text={() => box.current?.textContent || ""} />
    </div>
  );
}
// Headings of an answer start right below the title of the page.
const lift = () => (tree: { children: { type: string; depth?: number }[] }) => {
  const heads = tree.children.filter((n) => n.type === "heading") as { depth: number }[];
  const top = Math.min(...heads.map((h) => h.depth));
  for (const h of heads) h.depth = Math.min(6, h.depth - top + 2);
};
export const Prose = memo(function Prose({ text, labels }: { text: string; labels: TagLabel[] }) {
  return (
    <Markdown
      remarkPlugins={[gfm, lift]}
      rehypePlugins={[highlightMentions(labels)]}
      components={{
        img: () => null,
        pre: Code,
        table: ({ children }) => (
          <div className="tableBox" tabIndex={0}>
            <table>{children}</table>
          </div>
        ),
        a: ({ href, children }) =>
          href?.startsWith("https://") ? (
            <a href={href} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ) : (
            <span>{children}</span>
          ),
      }}
    >
      {text}
    </Markdown>
  );
});

// The model, effort and tokens of one answer, on one quiet line.
export function facts(e: Row, took?: number) {
  const tokens = e.usage && (e.usage.total || e.usage.input + e.usage.output);
  return [
    e.reported || (e.tuning?.model && describe("", { model: e.tuning.model, effort: e.tuning.effort })),
    took && lasted(took),
    tokens && kilo(tokens) + " token",
  ]
    .filter(Boolean)
    .join(" · ");
}
type Shared = { accounts: Account[]; acts: Acts };
const labelsOf = (e: Row, accounts: Account[]) => (e.mentionLabels?.length ? e.mentionLabels : accounts);
// A conversation from another app was with ChatGPT or Claude, whatever the name
// of the account here.
const speaker = (e: Row) =>
  e.type === "import"
    ? [title[e.source] || e.source, e.alias !== "Chính" && e.alias].filter(Boolean).join(" · ")
    : e.helper?.name || e.alias || title[e.source] || e.source;

const Answer = memo(function Answer({ e, took, accounts, acts }: Shared & { e: Row; took?: number }) {
  const line = facts(e, took);
  return (
    <article className="answer" id={"ev-" + e.id} tabIndex={-1}>
      <Mark id={e.source} />
      <div>
        <div className="by">
          <b>
            <AgentName name={speaker(e)} />
          </b>
          <time>{e.time || clock(e.at)}</time>
        </div>
        <div className="prose">
          {e.type === "import" ? <div className="plainText">{e.text}</div> : <Prose text={e.text} labels={labelsOf(e, accounts)} />}
        </div>
        {typeof e.missing === "number" && e.missing > 0 && <p className="faint">Thiếu {e.missing} tệp trong bản xuất.</p>}
        {e.cut && <p className="faint">Dừng giữa chừng, câu trả lời chưa trọn.</p>}
        {e.remembered?.map((n) => (
          <p className="remembered" key={n.id}>
            <Bookmark aria-hidden="true" />
            <span>Đã ghi nhớ: {n.text}</span>
            <Button kind="quiet" size="s" onClick={() => acts.forget(n.id)}>
              Bỏ
            </Button>
          </p>
        ))}
        <div className="answerFoot">
          <CopyButton text={() => e.text} />
          <IconButton size="s" label="Ghi nhớ" onClick={() => acts.save(e)}>
            <Bookmark />
          </IconButton>
          {line && <span>{line}</span>}
        </div>
      </div>
    </article>
  );
});

function PlanRow({ e }: { e: Row }) {
  return (
    <li className="workRow">
      <ListChecks aria-hidden="true" />
      <Fold title={<>{speaker(e)} chia {e.steps?.length} phần việc</>}>
        <ol className="planSteps">
          {e.steps?.map((s, i) => (
            <li key={i}>
              <Mark id={s.source} />
              <div>
                <b>{s.source === "test" ? "Kiểm thử" : s.alias || title[s.source]}</b>
                {s.source !== "test" && <Badge>{s.write ? "Sửa tệp" : s.review ? "Phản biện" : "Thực hiện"}</Badge>}
                <p>{s.task}</p>
                {(s.tuning || s.paths) && (
                  <small>{[s.tuning && describe("", s.tuning), s.paths?.join(", ")].filter(Boolean).join(" · ")}</small>
                )}
              </div>
            </li>
          ))}
        </ol>
      </Fold>
    </li>
  );
}
function TestRow({ e }: { e: Row }) {
  const r = e.report;
  return (
    <li className={cx("workRow", e.ok ? "good" : "bad")}>
      {e.ok ? <CircleCheck aria-hidden="true" /> : <CircleX aria-hidden="true" />}
      <Fold
        title={
          e.ok
            ? "Kiểm thử đạt" + (r?.passed ? " " + r.passed + "/" + (r.passed + (r.failed || 0)) : "")
            : "Kiểm thử chưa đạt" + (r?.failed ? " · " + r.failed + " lỗi" : "")
        }
      >
        <pre className="report" tabIndex={0}>
          {e.text}
        </pre>
      </Fold>
    </li>
  );
}
function TalkRow({ e, accounts }: { e: Row; accounts: Account[] }) {
  const to = e.to?.map((x) => x.name).join(", ");
  const first = e.text.replace(/[#*`>_]/g, "").trim().split("\n")[0].slice(0, 160);
  return (
    <li className={cx("workRow", e.failed && "bad", e.helper && "helper")} id={"ev-" + e.id} tabIndex={-1}>
      {e.helper ? <CornerDownRight aria-hidden="true" /> : null}
      <Mark id={e.source} />
      <Fold
        title={
          <>
            <b>
              <AgentName name={speaker(e)} />
            </b>
            {to && <> → {to}:</>}
            <span className="gist"> {first}</span>
          </>
        }
      >
        <div className="prose small">
          <Prose text={e.text} labels={labelsOf(e, accounts)} />
        </div>
        {e.asks?.map((x, i) => (
          <div className="handed" key={i}>
            <b>
              Giao cho {e.to?.find((t) => t.tag === x.tag)?.name || "@" + x.tag}
              {x.tuning && Object.keys(x.tuning).length > 0 && " · " + describe("", x.tuning)}
            </b>
            <p>{x.text}</p>
          </div>
        ))}
        {facts(e) && <small className="faint">{facts(e)}</small>}
      </Fold>
    </li>
  );
}
// The person's own words. They never disappear into a folded part.
function Said({ e, accounts, children }: { e: Row; accounts: Account[]; children?: ReactNode }) {
  const labels = useMemo(() => labelsOf(e, accounts), [e, accounts]);
  // Named in a picker, so the text itself does not say it.
  const named = e.sentTo ? [e.sentTo] : Array.isArray(e.people) ? e.people : [];
  const to = scanTags(e.text, labels).found.length ? [] : named;
  return (
    <div className="ask" id={"ev-" + e.id} tabIndex={-1}>
      <div className="bubble">
        <MentionText text={e.text} profiles={labels} />
      </div>
      {children}
      <div className="askFoot">
        {!!to.length && <span>Gửi {to.map((t) => "@" + t).join(", ")}</span>}
        <time>{e.time || clock(e.at)}</time>
        <CopyButton text={() => e.text} label="Sao chép yêu cầu" />
      </div>
    </div>
  );
}
const decisions: Record<string, string> = {
  granted: "Bạn đã duyệt kế hoạch",
  declined: "Bạn chọn không làm",
  superseded: "Kế hoạch được thay bằng tin nhắn mới",
};
function Work({ x, live, accounts }: { x: Exchange; live: boolean; accounts: Account[] }) {
  // Its own place once the work is done.
  const list = live ? x.work : x.work.filter((e) => e.type !== "user");
  if (!list.length) return null;
  const people = new Set(x.work.filter((e) => e.type === "answer").map((e) => e.helper?.tag || e.alias || e.source));
  const agents = [...new Set(x.work.filter((e) => e.type === "answer" || e.type === "plan").map((e) => e.source))];
  const took = x.end?.took || (x.end && x.start ? x.end.at - x.start.at : 0);
  const rows = (
    <ul className="workRows">
      {list.map((e) =>
        e.type === "plan" ? (
          <PlanRow key={e.id} e={e} />
        ) : e.type === "test" ? (
          <TestRow key={e.id} e={e} />
        ) : e.type === "user" ? (
          <li className="mid" key={e.id}>
            <Said e={e} accounts={accounts} />
          </li>
        ) : e.type === "decision" ? (
          <li className="workRow said" key={e.id}>
            <ShieldCheck aria-hidden="true" />
            <span>{decisions[e.state || ""]}</span>
          </li>
        ) : (
          <TalkRow key={e.id} e={e} accounts={accounts} />
        ),
      )}
    </ul>
  );
  // While they work, every line shows as it happens. Afterwards one line remains.
  if (live) return rows;
  return (
    <div className="workSum">
      <Fold
        title={
          <>
            <span className="faces" aria-hidden="true">
              {agents.slice(0, 4).map((id) => (
                <Mark id={id} key={id} />
              ))}
            </span>
            {[people.size > 1 ? people.size + " AI cùng làm" : "Cách làm", took > 0 && lasted(took)].filter(Boolean).join(" · ")}
          </>
        }
      >
        {rows}
      </Fold>
    </div>
  );
}
// How a run ended, when that is more than an answer.
function Outcome({ x, last, acts }: { x: Exchange; last: boolean; acts: Acts }) {
  const e = x.end;
  if (!e || e.state === "approval") return null;
  // Older runs only wrote the names into their closing sentence.
  const [text, listed] = e.text.split("Đã lưu trên VPS · ");
  const saved = e.saved || listed?.split(", "),
    more = text.replace(/^Đã lưu \d+ tệp, /, "");
  const missing = Array.isArray(e.missing) ? e.missing : [];
  if (e.state === "done") {
    if (!saved?.length) return /lượt, còn phần/.test(e.text) ? <Notice tone="warn">{e.text}</Notice> : null;
    return (
      <div className={cx("outcome", x.undone && "undone")}>
        {x.undone ? <Undo2 aria-hidden="true" /> : <FileCheck2 aria-hidden="true" />}
        <div>
          <b>{x.undone ? "Đã hoàn tác " + saved.length + " tệp" : "Đã lưu " + saved.length + " tệp"}</b>
          {!x.undone && text.trim() && <p>{more[0]?.toUpperCase() + more.slice(1)}</p>}
          <p className="paths">
            {saved.slice(0, 8).map((n) => (
              <code key={n} dir="ltr">
                {n}
              </code>
            ))}
            {saved.length > 8 && <span>và {saved.length - 8} tệp khác</span>}
          </p>
          {e.save && (
            <div className="outcomeActs">
              <Button size="s" icon={<FileDiff />} onClick={() => acts.changes(e)}>
                Xem thay đổi
              </Button>
              {!x.undone && (
                <Button size="s" icon={<Undo2 />} onClick={() => acts.undo(e)}>
                  Hoàn tác
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }
  const login = e.error === "login" || (!e.error && e.state === "failed" && /đăng nhập/i.test(e.text)),
    quota = e.error === "quota" || (!e.error && e.state === "failed" && /hạn mức|QUOTA/i.test(e.text));
  return (
    <Notice quiet tone={e.state === "failed" ? "bad" : ["partial", "unverified"].includes(e.state || "") ? "warn" : "info"}>
      <p>{e.text}</p>
      {!!missing.length && (
        <ul className="missing">
          {missing.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      <div className="outcomeActs">
        {e.draft && (
          <>
            <Button size="s" icon={<Play />} onClick={() => acts.resume(e)}>
              Làm tiếp
            </Button>
            <Button size="s" icon={<FileDiff />} onClick={() => acts.changes(e)}>
              Xem bản nháp
            </Button>
            <Button size="s" kind="quiet" onClick={() => acts.drop(e)}>
              Bỏ bản nháp
            </Button>
          </>
        )}
        {(login || quota) && (
          <Button size="s" icon={<Users />} onClick={acts.accounts}>
            {login ? "Đăng nhập lại" : "Xem hạn mức"}
          </Button>
        )}
        {last && x.ask && !e.draft && e.state !== "partial" && (
          <Button size="s" icon={<RotateCcw />} onClick={() => acts.retry(x.ask!, x.files.find(given))}>
            Gửi lại
          </Button>
        )}
      </div>
    </Notice>
  );
}

export const Turn = memo(function Turn({
  x,
  last,
  live,
  accounts,
  acts,
  children,
}: Shared & {
  x: Exchange;
  last: boolean;
  live: boolean;
  // What is happening right now, below the finished part.
  children?: ReactNode;
}) {
  const took = x.answers.length === 1 && !x.work.length ? x.end?.took || (x.end && x.start ? x.end.at - x.start.at : 0) : 0;
  const input = x.files.filter(given),
    made = x.files.filter((f) => !input.includes(f));
  return (
    <section className="turn" id={"turn-" + x.id}>
      {x.ask && (
        <Said e={x.ask} accounts={accounts}>
          {input.map((f) => (
            <button type="button" className="attached" key={f.id} onClick={() => acts.open(f)}>
              <FileText aria-hidden="true" />
              {f.name}
            </button>
          ))}
        </Said>
      )}
      {!live && x.work.filter((e) => e.type === "user").map((e) => <Said key={e.id} e={e} accounts={accounts} />)}
      <Work x={x} live={live} accounts={accounts} />
      {x.answers.map((e) => (
        <Answer key={e.id} {...{ e, accounts, acts }} took={took} />
      ))}
      {made.map((f) => (
        <button type="button" className="made" key={f.id} onClick={() => acts.open(f)}>
          <ArrowDownToLine aria-hidden="true" />
          {f.name}
        </button>
      ))}
      {children}
      {!live && <Outcome {...{ x, last, acts }} />}
    </section>
  );
});
