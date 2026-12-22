import { useState } from "react";
import { choices, efforts } from "../agent/models.mjs";

export type Tuning = { model?: string; effort?: string; speed?: string };
export type Models = Record<string, Tuning>;
const names = { codex: "Codex", antigravity: "Antigravity", claudecode: "Claude Code", gemini: "Gemini API" };
type Id = keyof typeof names;
const levels: Record<string, string> = {low:"Thấp",medium:"Vừa",high:"Cao",xhigh:"Rất cao",max:"Tối đa"};
export function describe(id: string, p: Tuning = {}) {
  return [p.model || "Model mặc định", p.effort && "Suy luận " + levels[p.effort],
    id === "codex" && (p.speed === "fast" ? "Fast" : p.speed === "standard" ? "Tiêu chuẩn" : "Tốc độ mặc định")]
    .filter(Boolean).join(" · ");
}
export function ModelPanel({models, initial, auto, project, busy, save}:{
  models: Models; initial: string; auto: boolean; project: string; busy: boolean;
  save:(next: Models, before: Models, auto: boolean) => void;
}) {
  const [before] = useState(models);
  const [draft, change] = useState(models);
  const [chosen, choose] = useState(auto);
  const [agent, select] = useState<Id>(Object.hasOwn(names, initial) ? initial as Id : "codex");
  const value = draft[agent] || {};
  const options = efforts(agent, value.model);
  const update = (next:Tuning) => change({...draft, [agent]:{...value,...next}});
  const agy = agent === "antigravity";
  return <div className="modelPanel">
    <label className="autoModel">
      <input type="checkbox" checked={chosen} onChange={e=>choose(e.target.checked)}/>
      <span><b>Người phân công chọn model theo độ khó</b>
        <small>Việc nhẹ dùng model nhanh, việc khó dùng model mạnh và suy luận sâu hơn. Tài khoản đã ghim model thì giữ model đó.</small></span>
    </label>
    <p>{chosen ? "Cấu hình dưới đây dùng cho người phụ trách và khi người phân công không chỉ định." : "Mọi lượt chạy dùng đúng cấu hình dưới đây."} Áp dụng từ lượt tiếp theo trong dự án <b>{project}</b>.</p>
    <label>Agent
      <select aria-label="Agent" value={agent} onChange={e=>select(e.target.value as Id)}>
        {Object.entries(names).map(([id, name])=><option key={id} value={id}>{name}</option>)}
      </select>
    </label>
    <label>Model
      <select aria-label="Model" value={value.model || ""} onChange={e=>{
        const model=e.target.value;
        const supported=efforts(agent,model);
        update({model, effort:supported.includes(value.effort || "") ? value.effort : agy && model ? "medium":""});
      }}>
        <option value="">Mặc định{agent==="gemini" ? " · VPS dùng gemini-3.5-flash" : " của nhà cung cấp"}</option>
        {choices[agent].map(m=><option key={m}>{m}</option>)}
      </select>
    </label>
    {options.length > 0 && <label>Mức suy luận
      <select aria-label="Mức suy luận" value={value.effort || ""} onChange={e=>update({effort:e.target.value})}>
        {!(agy && value.model) && <option value="">Mặc định</option>}
        {options.map(k=><option key={k} value={k}>{levels[k]} ({k})</option>)}
      </select>
    </label>}
    {agent==="codex" && <label>Tốc độ
      <select aria-label="Tốc độ" value={value.speed || ""} onChange={e=>update({speed:e.target.value})}>
        <option value="">Theo cấu hình Codex</option>
        <option value="standard">Tiêu chuẩn</option>
        <option value="fast">Fast · Tăng tốc</option>
      </select>
    </label>}
    <p>{agent==="codex" ? "Fast có thể dùng nhiều hạn mức hoặc tín dụng hơn." :
      "Hub chưa có chế độ Fast riêng cho Agent này."} Tùy chọn khả dụng phụ thuộc tài khoản. Mặc định giữ nguyên thiết lập tại nơi chạy.</p>
    <div className="flex">
      <button className="btn" disabled={busy} onClick={()=>change({...draft,[agent]:{}})}>Đặt lại {names[agent]}</button>
      <button className="btn primary" disabled={busy} onClick={()=>save(draft,before,chosen)}>Lưu cấu hình</button>
    </div>
  </div>;
}
