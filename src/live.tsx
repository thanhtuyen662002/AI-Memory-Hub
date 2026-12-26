// What the AIs are doing right now, and what they need from the owner.
import { useEffect, useState, type ReactNode } from "react";
import {
  CircleCheck,
  CircleX,
  Clock3,
  CornerDownRight,
  FilePlus2,
  Folder,
  FileText,
  ShieldCheck,
} from "lucide-react";
import { AgentName } from "./agent-tags";
import { Prose } from "./feed";
import { lasted, type Account, type Approval, type Running } from "./hub";
import { Mark, title } from "./marks";
import { describe, type Tuning } from "./models";
import { Badge, Button, Check, Fold, Notice, Spinner, cx } from "./ui";

export type Member = {
  tag: string;
  name: string;
  agent: string;
  account?: string;
  role: string;
  parent?: string;
  state: string;
  step: string;
  partial: string;
  tuning?: Tuning;
  waitingFor?: string[];
  task?: string;
  since?: number;
};
export type CrewView = { used: number; limit?: number; members: Member[] };

export function Elapsed({ since }: { since?: number }) {
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return since && now - since > 2000 ? <span className="elapsed">{lasted(now - since)}</span> : null;
}

const roles: Record<string, string> = { lead: "Phụ trách", writer: "Viết", reviewer: "Phản biện" };
function Mate({ m, all, pick }: { m: Member; all: Member[]; pick?: (tag: string) => void }) {
  const doing =
    m.state === "waiting" && m.waitingFor?.length
      ? "Chờ " + m.waitingFor.map((t) => all.find((x) => x.tag === t)?.name || t).join(", ")
      : m.state === "queued"
        ? "Chờ tới lượt"
        : m.state === "failed"
          ? "Chưa xong"
          : m.state === "done"
            ? "Đã trả lời"
            : m.step || "Đang làm";
  const body = (
    <>
      {m.role === "helper" && <CornerDownRight className="under" aria-hidden="true" />}
      <Mark id={m.agent} />
      <span className="mateText">
        <span>
          <b>
            <AgentName name={m.name} />
          </b>
          {roles[m.role] && <small>{roles[m.role]}</small>}
          {m.tuning?.model && <small className="model">{describe("", m.tuning)}</small>}
        </span>
        <span className="doing">
          <AgentName name={doing} />
        </span>
      </span>
      {m.state === "working" ? (
        <>
          <Elapsed since={m.since} />
          <Spinner />
        </>
      ) : m.state === "done" ? (
        <CircleCheck className="done" aria-hidden="true" />
      ) : m.state === "failed" ? (
        <CircleX className="failed" aria-hidden="true" />
      ) : (
        <Clock3 aria-hidden="true" />
      )}
    </>
  );
  return (
    <li className={cx("mate", m.role === "helper" && "helper")}>
      {pick ? (
        <button type="button" onClick={() => pick(m.tag)} data-tip="Bấm để nhắn riêng">
          <span className="sr">Nhắn</span>
          {body}
        </button>
      ) : (
        <div>{body}</div>
      )}
    </li>
  );
}

export function Live({
  running,
  accounts,
  pick,
}: {
  running: Running;
  accounts: Account[];
  pick?: (tag: string) => void;
}) {
  const crew = running.crew,
    team = !!crew && crew.members.length > 1,
    // On this PC a run has no number of turns.
    left = crew?.limit ? crew.limit - crew.used : 9;
  const text = running.live?.text ?? running.partial;
  // In a team the last text stays on screen after its writer has finished.
  const writes = !team || crew.members.some((m) => m.tag === running.live?.tag && m.state === "working");
  const who = running.live || {
    name: running.speaker || title[running.source] || running.source,
    agent: running.source,
  };
  return (
    <div className="live">
      <p className="stage">
        <Spinner />
        {/* Without the clock, which would be read out every second. */}
        <b role="status">{running.stage || (running.step ? running.step + "…" : "Đang làm…")}</b>
        <Elapsed since={running.since} />
        {team && left < 3 && <span className="turns">{left > 0 ? "Còn " + left + " lượt AI" : "Lượt AI cuối"}</span>}
      </p>
      {!!running.recent?.length && (
        <div className="faint draftRecent" aria-label="Thao tác gần đây">
          {running.recent.map((line,i)=><div key={i}>{line}</div>)}
        </div>
      )}
      {team && (
        <ul className="mates" aria-label="Các AI đang làm việc">
          {crew.members.map((m) => (
            <Mate key={m.tag} m={m} all={crew.members} pick={running.canSay ? pick : undefined} />
          ))}
        </ul>
      )}
      {text && (
        <article className={cx("answer", writes && "writing")}>
          <Mark id={who.agent} />
          <div>
            <div className="by">
              <b>
                <AgentName name={who.name} />
              </b>
              {writes && <span>đang viết</span>}
            </div>
            <div className="prose">
              <Prose text={text} labels={accounts} />
            </div>
          </div>
        </article>
      )}
    </div>
  );
}

function Paths({ paths, added }: { paths: string[]; added?: string[] }) {
  return (
    <ul className="paths">
      {paths.map((p) => {
        const fresh = added?.includes(p);
        return (
          <li key={p}>
            {fresh ? <FilePlus2 aria-hidden="true" /> : p.endsWith("/") ? <Folder aria-hidden="true" /> : <FileText aria-hidden="true" />}
            <code dir="ltr">{p}</code>
            {fresh && <Badge>Tạo mới</Badge>}
          </li>
        );
      })}
    </ul>
  );
}
// One card for every question that needs a yes before files change.
export function Approve({
  approval: a,
  project,
  busy,
  grant,
  decline,
  replan,
}: {
  approval: Approval;
  project: string;
  busy: boolean;
  grant: (box:boolean,download:boolean,shareQA:boolean) => void;
  decline: () => void;
  replan: () => void;
}) {
  const [box,enable]=useState(false),[download,allow]=useState(false),[shareQA,share]=useState(false);
  const writer=(a.parts?.length || 0)>1?"Nhóm AI":a.parts?.[0]?.agent==="claudecode"?"Claude Code":"Codex";
  const families=a.disk?.commands?.families||[];
  const files = a.parts?.flatMap((p) => p.paths) || a.paths || [];
  // A reason without a risk, as agent/team-plan.mjs words it.
  const prose = "Chỉ sửa tài liệu";
  const notes: ReactNode[] = [
    a.untested !== prose && a.untested,
    a.same && "Chỉ có một tài khoản, nên phiên khác của chính tài khoản này sẽ phản biện.",
    !!a.unlocked?.length && "Có sửa cấu hình hoặc bài kiểm thử sẵn có: " + a.unlocked.join(", ") + ".",
    !!a.paid?.length && "Có dùng tài khoản tính phí theo lượt: " + a.paid.join(", ") + ".",
  ].filter(Boolean);
  const checkers = a.reviewers?.map((r) => (typeof r === "string" ? r : r.name)).join(", ");
  return (
    <section className="approve" aria-label="Cần bạn duyệt">
      <header>
        <ShieldCheck aria-hidden="true" />
        <div>
          <h2>{a.hubTools ? "Cho "+writer+" sửa bản nháp của " + project + "?" : files.length ? "Cho phép sửa " + files.length + " tệp trong " + project + "?" : "Cần bạn duyệt"}</h2>
          {a.summary && <p>{a.summary}</p>}
        </div>
      </header>
      <div className="approveBody" tabIndex={0}>
        {a.disk && <Notice tone={a.disk.bytes>10e9 ? "warn" : "info"}>
          {a.disk.bytes>10e9 ? "Duyệt để sao chép " : "Bản sao trên máy gồm "}{a.disk.count} tệp ({a.disk.bytes>1e9 ? (a.disk.bytes/1e9).toFixed(2)+" GB" : Math.ceil(a.disk.bytes/1e6)+" MB"}).
          {" "}{a.disk.local>0 && a.disk.local+" tệp có định dạng chỉ dùng trên máy này."}
        </Notice>}
        {!!families.length && <div className="part">
          <Check checked={box} disabled={busy} onChange={on=>{enable(on);allow(false);share(false);}} label="Chạy lệnh trong Docker cho việc này" />
          {box && <>
            <p>Lệnh có thể đọc toàn bộ bản sao đã lọc, không có mạng. Kết quả ghi của lệnh tự bỏ khi chạy xong.</p>
            {families.some(f=>f.name==="node") && <Check checked={shareQA} disabled={busy} onChange={share} label="Cho gửi ảnh cuối mỗi lần thử và WAV được chọn trong vùng duyệt đến Codex ở lượt này" />}
            <Check checked={download} disabled={busy} onChange={allow} label="Cho tải gói" />
            <p>Dự án có index.html và lệnh vite build sẽ chạy QA Chromium trước khi lưu. Với Node, AI có thể chạy Chromium, dùng ảnh, âm thanh và ZIP trong vùng đã duyệt và lưu ảnh và video WebM không tiếng vào phòng. Hub chỉ tải ảnh Docker chính thức và các gói dưới đây từ npm, PyPI hoặc NuGet. Nếu tắt, cần có sẵn ảnh trên máy.</p>
            {families.map(f=><Fold key={f.name} title={f.name+" · "+f.packages.length+" gói"}><p style={{overflowWrap:"anywhere"}}>{f.problem || f.packages.join(", ") || "Không tải thêm gói."}</p></Fold>)}
          </>}
        </div>}
        {a.hubTools && (
          <p>{writer} sửa và chạy thử trong bản nháp, chỉ ở các tệp và thư mục dưới đây.{" "}
            {(a.parts?.length || 0)>1 && "Mỗi người một bản sao văn bản. Hub ghép rồi giao một người xử lý chỗ trùng. "}
            {box ? "Bạn đã chọn cho chạy thêm lệnh trong Docker." : "Lúc chạy thử không có mạng, và "+writer+" không chạy được lệnh nào khác."}
            {" "}Bạn bấm <b>Lưu</b> thì tệp gốc mới đổi.</p>
        )}
        {a.parts?.map((p) => (
          <div className="part" key={p.name + p.paths.join()}>
            <p>
              {p.agent && <Mark id={p.agent} />}
              <b>
                <AgentName name={p.name} />
              </b>
              {p.task && <span>{p.task}</span>}
            </p>
            <Paths paths={p.paths} added={a.added} />
          </div>
        ))}
        {a.hubTools && !!a.testInputs?.length && (
          <div className="part">
            <p>Hub chép thêm các tệp này vào bản chạy thử. {writer} không được sửa chúng.</p>
            <Paths paths={a.testInputs} />
          </div>
        )}
        {!a.parts && !!a.paths?.length && <Paths paths={a.paths} added={a.added} />}
        {!a.parts && !a.paths?.length && (
          <p>
            {[
              a.write && "Codex được sửa tệp trong thư mục này.",
              a.test && "Hub chạy kiểm thử bằng mã của dự án.",
              a.limit && "Các AI trao đổi tối đa " + a.limit + " lượt.",
            ]
              .filter(Boolean)
              .join(" ")}{" "}
            {a.folder && (
              <>
                Thư mục: <b>{a.folder}</b>
              </>
            )}
          </p>
        )}
        {!!files.length && (
          <p className="faint">
            {[
              a.untested === prose && "Chỉ sửa tài liệu nên không cần kiểm thử.",
              a.untested
                ? checkers && checkers + " phản biện trước khi lưu."
                : "Chỉ lưu khi kiểm thử đạt" + (checkers ? " và " + checkers + " đồng ý." : "."),
              a.turns && "Tối đa " + a.turns + " lượt AI.",
              a.hubTools && "Tối đa "+(a.duration==="long" || a.turns===200?"8 giờ":a.duration==="quick"?"8 phút":"30 phút")+(a.disk ? ". Trên 500 tệp thay đổi, Hub sẽ cảnh báo trước khi lưu." : " và 500 tệp thay đổi."),
            ]
              .filter(Boolean)
              .join(" ")}
          </p>
        )}
        {notes.map((n, i) => (
          <Notice key={i} tone="warn" quiet>
            {n}
          </Notice>
        ))}
        {a.stale && (
          <Notice tone="warn" quiet>
            Các tệp này đã đổi sau khi lập kế hoạch. Hãy lập lại kế hoạch trên bản mới.
          </Notice>
        )}
      </div>
      <footer>
        <span className="faint">{a.kind === "machine" ? "Muốn khác đi thì bấm Không làm rồi nhắn lại." : "Muốn khác đi thì nhắn ở ô bên dưới, kế hoạch này sẽ được thay."}</span>
        <Button disabled={busy} onClick={decline}>
          Không làm
        </Button>
        {a.stale ? (
          <Button kind="primary" busy={busy} onClick={replan}>
            Lập lại kế hoạch
          </Button>
        ) : (
          <Button kind="primary" busy={busy} onClick={()=>grant(box && !!families.length,box && download && !!families.length,box && shareQA && !!families.length)}>
            Duyệt và làm
          </Button>
        )}
      </footer>
    </section>
  );
}
