// Which model works, how hard it thinks and how fast it runs.
import { useEffect, useRef, useState } from "react";
import { choices, efforts, strengths } from "../agent/models.mjs";
import { problem } from "./hub";
import { Mark, title } from "./marks";
import type { Room } from "./room-state";
import { Notice, Select, Switch } from "./ui";

export type Tuning = { model?: string; effort?: string; speed?: string };
export type Models = Record<string, Tuning>;
const names = { codex: "Codex", antigravity: "Antigravity", claudecode: "Claude Code", gemini: "Gemini API" };
type Id = keyof typeof names;
const levels: Record<string, string> = { low: "Thấp", medium: "Vừa", high: "Cao", xhigh: "Rất cao", max: "Tối đa" };
export const describe = (_: string, p: Tuning = {}) =>
  [p.model || "Model mặc định", levels[p.effort || ""] && "Suy luận " + levels[p.effort!]].filter(Boolean).join(" · ");
export const modelOptions = (agent: string, first: string, hint: string) => [
  { value: "", label: first, hint },
  ...(choices[agent as Id] || []).map((m) => {
    const good = (strengths as Record<string, string | undefined>)[m];
    return { value: m, label: m, hint: good && good[0].toUpperCase() + good.slice(1) };
  }),
];

// For one project. Every change is saved at once and shows before the Hub answers.
export function ModelChoice({ room, agent: first }: { room: Room; agent?: string }) {
  const { data, call } = room;
  const ids = (Object.keys(names) as Id[]).filter(
    (id) => data?.target !== "cloud" || !data.accounts?.length || data.accounts.some((p) => p.agent === id),
  );
  const [chosen, choose] = useState(first),
    [mine, set] = useState<{ models: Models; auto: boolean }>(),
    [error, fail] = useState("");
  const agent = ids.find((id) => id === chosen) || ids[0];
  const now = mine || { models: data?.models || {}, auto: data?.autoModel !== false };
  // What the Hub has, and the changes on their way to it, one after another.
  const base = useRef(now.models),
    line = useRef(Promise.resolve()),
    waiting = useRef(0);
  useEffect(() => {
    if (waiting.current) return;
    base.current = data?.models || {};
    set(undefined);
  }, [data?.models, data?.autoModel]);
  function save(next: { models?: Models; auto?: boolean }) {
    set({ ...now, ...next });
    fail("");
    waiting.current++;
    const change = async (previous: Models) => {
      const v = await call("models", { previous, models: next.models || previous, auto: next.auto });
      base.current = v.models;
    };
    line.current = line.current
      .then(() => change(base.current))
      // Another tab may have saved first. Look once more before giving up.
      .catch(async () => change((await call("view", { task: "" })).models))
      .catch((e) => {
        set(undefined);
        fail(problem(e));
      })
      .finally(() => void waiting.current--);
  }
  const value = now.models[agent] || {};
  const tune = (next: Tuning) => save({ models: { ...now.models, [agent]: { ...value, ...next } } });
  const steps = efforts(agent, value.model || "");
  // Antigravity names the thinking level together with the model.
  const named = agent === "antigravity" && !!value.model;
  // A model chosen on the card of an account goes first.
  const own = data?.accounts?.filter((p) => p.agent === agent && p.model) || [];
  return (
    <>
      <Switch
        checked={now.auto}
        onChange={(auto) => save({ auto })}
        label="Người phụ trách tự chọn model"
        hint="Việc dễ dùng model nhanh, việc khó dùng model mạnh"
      />
      {error && <Notice tone="bad">{error}</Notice>}
      <div className="modelFields">
        {ids.length > 1 && (
          <Select
            label="AI"
            value={agent}
            options={ids.map((id) => ({ value: id, label: title[id], icon: <Mark id={id} /> }))}
            onChange={choose}
          />
        )}
        <Select
          label={"Model " + (now.auto ? "khi " + title[agent] + " phụ trách" : "của " + title[agent])}
          hint={!!own.length && own.map((p) => p.name + " luôn dùng " + p.model).join(", ") + ", đặt trong Cài đặt."}
          value={value.model || ""}
          options={modelOptions(agent, "Mặc định", "Do nhà cung cấp chọn")}
          onChange={(model) => {
            const kept = efforts(agent, model).includes(value.effort || "") ? value.effort : "";
            tune({ model, effort: kept || (agent === "antigravity" && model ? "medium" : "") });
          }}
        />
        {!!steps.length && (
          <Select
            label="Suy luận"
            value={value.effort || ""}
            options={[
              ...(named ? [] : [{ value: "", label: "Mặc định" }]),
              ...steps.map((id) => ({ value: id, label: levels[id] })),
            ]}
            onChange={(effort) => tune({ effort })}
          />
        )}
        {agent === "codex" && (
          <Select
            label="Tốc độ"
            value={value.speed || ""}
            options={[
              { value: "", label: "Mặc định" },
              { value: "standard", label: "Tiêu chuẩn" },
              { value: "fast", label: "Nhanh", hint: "Dùng nhiều hạn mức hơn" },
            ]}
            onChange={(speed) => tune({ speed })}
          />
        )}
      </div>
    </>
  );
}
