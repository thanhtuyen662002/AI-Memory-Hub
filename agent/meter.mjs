const count = (x) => (Number.isSafeInteger(x) && x >= 0 ? x : 0);
export function tokens(id, u) {
  if (!u) return;
  const cache =
    count(
      u.cached_input_tokens ?? u.cache_read_input_tokens ?? u.cache_read_tokens,
    ) + count(u.cache_creation_input_tokens);
  const input =
    count(u.input_tokens ?? u.promptTokenCount) +
    (id === "claudecode" ? cache : 0);
  const output =
    count(u.output_tokens ?? u.candidatesTokenCount) +
    (id === "gemini" ? count(u.thoughtsTokenCount) : 0);
  const total = count(u.total_tokens ?? u.totalTokenCount) || input + output;
  if (!total) return;
  return { input, output, cache, total };
}
export const claudeMeter = new Map();
export function recordClaude(event) {
  const info = event.rate_limit_info ?? event.rateLimitInfo;
  if (!info) return;
  const name = {
    five_hour: "5 giờ",
    seven_day: "7 ngày",
    seven_day_sonnet: "Sonnet · 7 ngày",
    seven_day_opus: "Opus · 7 ngày",
  }[info.rateLimitType];
  if (typeof name !== "string") return;
  const remaining =
    Number.isFinite(info.utilization) &&
    info.utilization >= 0 &&
    info.utilization <= 1
      ? Math.round(100 - info.utilization * 100)
      : info.status === "rejected"
        ? 0
        : null;
  claudeMeter.set(name, {
    name,
    remaining,
    reset: count(info.resetsAt) * 1000,
    at: Date.now(),
  });
}
export function codexLimits(result) {
  const groups = result?.rateLimitsByLimitId || {};
  const base = groups.codex ?? result?.rateLimits;
  const rows = windows(base);
  for (const [key,group] of Object.entries(groups)) {
    if (!group || key==="codex" || key===base?.limitId) continue;
    const label = String(group.limitName || key).slice(0,60);
    for(const row of windows(group)) rows.push({...row,name:label+" · "+row.name,extra:true});
  }
  return rows;
}
function windows(v) {
  return [v?.primary, v?.secondary]
    .filter(
      (x) =>
        x &&
        Number.isFinite(x.usedPercent) &&
        x.usedPercent >= 0 &&
        x.usedPercent <= 100,
    )
    .map((x) => ({
      name:
        x.windowDurationMins === 10080
          ? "7 ngày"
          : x.windowDurationMins % 60 === 0
            ? x.windowDurationMins / 60 + " giờ"
            : x.windowDurationMins
              ? x.windowDurationMins + " phút"
              : "Hiện tại",
      remaining: Math.round(100 - x.usedPercent),
      reset: count(x.resetsAt) * 1000,
    }));
}
export function agyLimits(v) {
  const rows = [];
  if (v.status !== "SUCCESS" || typeof v.response !== "string") return rows;
  for (const line of v.response.split(/\r?\n/)) {
    const [group, label, pct, reset] = line.split("\t");
    if (
      !/Remaining$/i.test(label) ||
      !/^\d+(\.\d+)?%$/.test(pct) ||
      parseFloat(pct) > 100
    )
      continue;
    const range = /Five Hour/i.test(label)
      ? "5 giờ"
      : /Weekly/i.test(label)
        ? "7 ngày"
        : label.replace(/ Limit Remaining/i, "").slice(0, 26);
    rows.push({
      name:
        group
          .replace("Gemini Models", "Gemini")
          .replace("Claude and GPT models", "Claude & GPT")
          .slice(0, 34) +
        " · " +
        range,
      remaining: parseFloat(pct),
      reset: Date.parse(reset) || 0,
    });
  }
  return rows;
}
