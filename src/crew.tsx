import { CornerDownRight, LoaderCircle } from "lucide-react";
import { AgentName } from "./agent-tags";
import { describe, type Tuning } from "./models";
import { Mark } from "./marks";

export type Member = {
  tag: string; name: string; agent: string; account?: string; role: string; parent?: string;
  state: string; step: string; partial: string; tuning?: Tuning; waitingFor?: string[]; task?: string;
};
export type CrewView = { used: number; limit: number; members: Member[] };
const states: Record<string, string> = {
  working: "Đang làm", waiting: "Chờ trả lời", done: "Đã trả lời", queued: "Chờ tới lượt", failed: "Chưa hoàn thành",
};
const roles: Record<string, string> = { lead: "Phụ trách", writer: "Sửa tệp", reviewer: "Phản biện" };

// Who is doing what right now. Pressing a name addresses the next message to them.
export function CrewPanel({ crew, pick }: { crew: CrewView; pick?: (tag: string) => void }) {
  const working = crew.members.filter((m) => m.state === "working").length;
  return (
    <section className="crew" aria-label="Các AI đang làm việc">
      <header>
        <strong role="status">{working ? working + " AI đang làm" : "Đang chuyển tin"}</strong>
        <span>Lượt {crew.used}/{crew.limit}</span>
      </header>
      <ul>
        {crew.members.map((m) => (
          <li key={m.tag} className={m.state + (m.role === "helper" ? " helper" : "")}>
            {m.role === "helper" && <CornerDownRight aria-hidden="true" />}
            <Mark id={m.agent} />
            <div>
              <div className="crewName">
                <b><AgentName name={m.name} /></b>
                <small>{m.role === "helper" ? "@" + m.tag : roles[m.role] || ""}</small>
                {pick && <button type="button" onClick={() => pick(m.tag)} aria-label={"Nhắn " + m.tag}>Nhắn</button>}
              </div>
              <small>{describe("", m.tuning)}</small>
              {m.partial ? <p>{m.partial}</p> : m.step && <p>{m.step}</p>}
            </div>
            <span className="crewState">
              {m.state === "working" && <LoaderCircle aria-hidden="true" />}
              {m.state === "waiting" && m.waitingFor?.length ? "Chờ " + m.waitingFor.map((t) => "@" + t).join(", ") : states[m.state]}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
