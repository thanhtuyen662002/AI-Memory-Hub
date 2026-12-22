export type Id = "claude" | "claudecode" | "openai" | "codex" | "gemini" | "antigravity";
const logos = import.meta.glob<string>(
  "../node_modules/@lobehub/icons-static-svg/icons/{claude-color,claudecode-color,codex-color,openai,gemini-color,antigravity-color}.svg",
  { eager: true, query: "?url", import: "default" },
);
export const logo = (id: Id) =>
  logos[
    "../node_modules/@lobehub/icons-static-svg/icons/" +
      id +
      (id === "openai" ? "" : "-color") +
      ".svg"
  ];
