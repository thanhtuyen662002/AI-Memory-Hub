import { guard } from "../server/files.mjs";
import { suggest } from "./memory.mjs";

// Runs one shared room on the VPS and writes what each person says into the
// conversation as it happens. Read-only: file changes go through approval.
export async function crewWork({
  hub, r, project, task, ticket, invoke, add, text, packet, ctx, members, limit, auto, plans, labels,
}) {
  const ping = () => hub.ping();
  return invoke({
    id: members[0].source,
    profileId: members[0].profileId,
    prompt: text,
    write: false,
    crew: {
      members: members.map((m) => m.profileId),
      limit, auto, plans,
      context: JSON.stringify({ memory: ctx, file: packet }),
    },
    signal: r.controller.signal,
    onStep: (s) => {
      r.step = s;
      ping();
    },
    onDelta: () => {},
    onOutput: () => {},
    onState: (state) => {
      guard(!hub.log.deleted.has(task), "Đã dừng.");
      r.crew = state.crew;
      const busy = state.crew?.members.filter((m) => m.state === "working") || [];
      if (busy[0]) {
        r.source = busy[0].agent;
        r.speaker = busy.map((m) => m.name).join(", ");
      }
      ping();
    },
    onEvent: (e) => {
      const from = e.from;
      if (e.kind !== "say") {
        add({ type: "step", source: from.agent, text: from.name + " · " + e.text, run: ticket });
        if (e.kind === "error") add({ type: "answer", source: from.agent, alias: from.account, helper: helperOf(from), text: e.text, failed: true, run: ticket });
        return ping();
      }
      const data = {
        type: "answer", source: from.agent, alias: from.account, helper: helperOf(from),
        to: e.to, asks: e.asks, mentionLabels: labels, text: e.text, tuning: e.tuning,
        reported: e.reported, usage: e.usage, teamTurn: e.turn, run: ticket,
      };
      const id = add(data);
      if (from.role !== "helper" && !e.to?.length) suggest(hub.log, project, task, { ...data, id });
      hub.meter = null;
      ping();
    },
  });
}
const helperOf = (from) =>
  from.role === "helper" ? { tag: from.tag, name: from.name, parent: from.parent } : undefined;
