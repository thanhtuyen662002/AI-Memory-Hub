export const handles = {
  claudecode: "Claude",
  codex: "Codex",
  antigravity: "Antigravity",
  gemini: "Gemini",
  test: "Test",
};
const aliases = {
  claude: "claudecode",
  claudecode: "claudecode",
  codex: "codex",
  antigravity: "antigravity",
  agy: "antigravity",
  gemini: "gemini",
  test: "test",
};
export function mentions(text) {
  const found = [
    ...text.matchAll(
      /(?:^|[\s,;→])@(claudecode|claude|codex|antigravity|agy|gemini|test)(?=$|[\s:,.!;→-])/giu,
    ),
  ];
  const steps = found.map((m, i) => {
    const source = aliases[m[1].toLowerCase()];
    const part = text
      .slice(m.index + m[0].length, found[i + 1]?.index ?? text.length)
      .replace(/^[\s:,→-]+|[\s,;→-]+$/g, "");
    return {
      source,
      part,
      mode:
        i &&
        (!part ||
          /^(?:hãy\s+)?(?:phản biện|review|kiểm tra|đánh giá|soát|rà soát)/i.test(
            part,
          ))
          ? "review"
          : "do",
    };
  });
  const error =
    steps.length > 4
      ? "Mỗi lượt tối đa 4 bước."
      : steps.length &&
          !steps.some((s) => s.part) &&
          !text.slice(0, found[0].index).trim()
        ? "Hãy nhập nội dung sau tên AI."
        : "";
  return {
    steps,
    error,
    auto: steps.length === 1 && steps[0].source !== "test",
  };
}
