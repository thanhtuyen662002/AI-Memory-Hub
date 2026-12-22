import { Workflow } from "lucide-react";
import { logo, type Id } from "./catalog";

export const title: Record<string, string> = {
  codex: "Codex",
  antigravity: "Antigravity",
  claudecode: "Claude Code",
  gemini: "Gemini",
  claude: "Claude Desktop",
  openai: "ChatGPT",
  test: "Node Test",
};
export function Mark({ id }: { id: string }) {
  return id in title && id !== "test" ? (
    <img className="agentLogo" alt="" src={logo(id as Id)} />
  ) : (
    <Workflow />
  );
}
