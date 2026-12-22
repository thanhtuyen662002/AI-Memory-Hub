// Only literal provider options reach the CLI. Never pass arbitrary arguments.
export const choices = {
  codex: ["gpt-6.3-astra", "gpt-6.2-astra", "gpt-6.2-sol", "gpt-6.1-terra"],
  antigravity: ["gemini-4-neon", "gemini-4-carbon", "gemini-helium", "gemini-4-hydrogen"],
  claudecode: ["sonnet", "opus", "haiku"],
  gemini: ["gemini-3.5-flash", "gemini-2.5-flash", "gemini-2.5-pro"],
};
export function efforts(id, model) {
  if (id === "gemini" || model === "haiku") return [];
  return ["low", "medium", "high", ...(
    id === "codex" || (id === "antigravity" && model !== "gemini-4-carbon") ? ["xhigh"] : []
  )];
}
export function preferences(input = {}) {
  const invalid = () => { throw Error("Tùy chọn mô hình không hợp lệ."); };
  if (!input || typeof input !== "object" || Array.isArray(input)) invalid();
  const result = {};
  for (const [id, value] of Object.entries(input)) {
    if (!Object.hasOwn(choices, id) || !value || typeof value !== "object" ||
        Array.isArray(value) || Object.keys(value).some(k => !["model", "effort", "speed"].includes(k)))
      invalid();
    const { model = "", effort = "", speed = "" } = value;
    if (model !== "" && !choices[id].includes(model)) invalid();
    if (effort !== "" && !efforts(id, model).includes(effort)) invalid();
    if (speed !== "" && !(id === "codex" && ["standard","fast"].includes(speed))) invalid();
    if (model || effort || speed) result[id] = {
      model, effort: id === "antigravity" && model && !effort ? "medium" : effort, speed,
    };
  }
  return result;
}
export function modelArgs(id, settings) {
  const p = preferences(settings)[id];
  if (!p || id === "gemini") return [];
  if (id === "antigravity" && p.model) return ["--model", p.model + "-" + p.effort];
  const args = p.model ? ["--model", p.model] : [];
  if (p.effort) args.push(...(id === "codex"
    ? ["-c", "model_reasoning_effort=" + JSON.stringify(p.effort)]
    : ["--effort", p.effort]));
  if (p.speed) args.push("-c", "service_tier=" + JSON.stringify(p.speed === "fast" ? "fast" : "default"));
  return args;
}
export function reportedModel(id, event) {
  const model = id === "gemini" ? event?.modelVersion :
    id === "claudecode" ? event?.message?.model ?? event?.model :
    id === "antigravity" ? event?.result?.model ?? event?.init?.model : event?.model;
  return typeof model === "string" && /^[A-Za-z0-9._:-]{1,90}$/.test(model) ? model : undefined;
}
