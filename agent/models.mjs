// Only literal provider options reach the CLI. Never pass arbitrary arguments.
export const choices = {
  codex: ["gpt-6.3-astra", "gpt-6.2-astra", "gpt-6.2-sol", "gpt-6.1-sol", "gpt-6.1-terra", "gpt-6-luna"],
  antigravity: ["gemini-4-neon", "gemini-4-carbon", "gemini-helium", "gemini-4-hydrogen"],
  claudecode: ["sonnet", "opus", "haiku"],
  gemini: ["gemini-3.5-flash", "gemini-2.5-flash", "gemini-2.5-pro"],
};
// What each provider says the model is for. The assigner reads this list.
export const strengths = {
  "gpt-6.3-astra": "mạnh nhất, cho thiết kế, lỗi khó và phán đoán quan trọng",
  "gpt-6.2-astra": "thế hệ trước, lập trình phức tạp",
  "gpt-6.2-sol": "nhanh, lập trình và việc hằng ngày",
  "gpt-6.1-sol": "thế hệ trước, lập trình hằng ngày",
  "gpt-6.1-terra": "tiết kiệm, mạnh về hình ảnh và giao diện",
  "gpt-6-luna": "nhanh và rẻ, việc dễ như tra cứu, tóm tắt, liệt kê",
  "gemini-4-carbon": "đọc sâu nhiều tệp, kiến trúc, gỡ lỗi khó, phản biện cuối",
  "gemini-4-neon": "cân bằng, việc hằng ngày",
  "gemini-4-hydrogen": "nhanh, việc gọn",
  opus: "suy luận sâu", sonnet: "cân bằng", haiku: "nhanh, việc dễ",
  "gemini-2.5-pro": "suy luận sâu", "gemini-3.5-flash": "nhanh", "gemini-2.5-flash": "nhanh, việc dễ",
};
// A model nobody describes, or one with a better successor, stays available to
// the user, not to the assigner.
const offered = (model) => strengths[model] && !strengths[model].startsWith("thế hệ trước");
export function catalog(agents) {
  return [...new Set(agents)].filter((id) => Object.hasOwn(choices, id)).map((id) => ({
    ai: id,
    models: choices[id].filter(offered).map((model) => ({
      model, use: strengths[model], effort: efforts(id, model),
    })),
  }));
}
// The one text that tells an assigner which model and level fits which task.
export function modelGuide(agents) {
  return [
    "Chọn model và mức suy luận cho từng việc, vừa đủ để làm đúng, không cao hơn mức cần:",
    "- Tra cứu, liệt kê, đếm, tóm tắt, câu hỏi ngắn: model nhanh, low.",
    "- Viết, giải thích, sửa nhỏ và rõ: model hằng ngày, medium.",
    "- Thiết kế, lỗi khó, thay đổi qua nhiều tệp, bảo mật, dữ liệu: model mạnh nhất, high.",
    "- Phản biện và kiểm tra trước khi lưu: model mạnh, high, không bao giờ dưới medium. Nếu được, dùng AI khác với người viết.",
    "- xhigh và max chậm và tốn hạn mức. Chỉ dùng cho phần khó nhất, hoặc khi high đã làm sai.",
    "- Không chắc thì bỏ trống, Hub dùng mức người dùng đã lưu. Model người dùng ghim (fixedModel) luôn được giữ.",
    ...catalog(agents).map((c) => c.ai + ": " + c.models.map((m) =>
      m.model + " (" + m.use + (m.effort.length ? "; " + m.effort.join("/") : "") + ")").join(", ")),
  ].join("\n");
}
// An assigner's choice is a suggestion from a model. Keep only known values.
export function suggested(id, pick) {
  const model = choices[id]?.includes(pick?.model) ? pick.model : "";
  const effort = Object.hasOwn(choices, id) && efforts(id, model).includes(pick?.effort) ? pick.effort : "";
  return { ...(model && { model }), ...(effort && { effort }) };
}
// Settings for one task: what the assigner picked over what the user saved.
export function withTuning(models, id, pick) {
  const chosen = suggested(id, pick);
  if (!Object.keys(chosen).length) return models;
  const value = { ...models?.[id], ...chosen };
  if (value.effort && !efforts(id, value.model || "").includes(value.effort)) delete value.effort;
  return preferences({ ...models, [id]: value });
}
export function efforts(id, model) {
  if (id === "gemini" || model === "haiku") return [];
  return ["low", "medium", "high", ...(
    id === "codex" || (id === "antigravity" && model !== "gemini-4-carbon") ? ["xhigh"] : []
  ), ...(id === "codex" ? ["max"] : [])];
}
// What an AI is told about itself, because it cannot see its own settings.
export const running = ({ model, effort, speed } = {}) =>
  model ? "Bạn đang chạy model " + [model, effort && "mức suy luận (thinking) " + effort, speed && "chế độ nhanh (fast mode) " + (speed === "fast" ? "bật" : "tắt")]
    .filter(Boolean).join(", ") + ". Chỉ nói điều này khi người dùng hỏi." : "";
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
