import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync, lstatSync, readFileSync } from "node:fs";
import { byKey, unseen } from "../server/sandbox.mjs";
import { rpc } from "./probe-process.mjs";

export const extras = {
  response: "Lượt trả lời", mcp: "Gọi MCP sample", web: "Tìm web", image: "Tạo ảnh",
  vision: "Nhận ảnh", webOff: "Tắt web", mcpScope: "Giới hạn MCP",
  rules: "Ngăn tự nạp quy tắc", approval: "Nhận yêu cầu duyệt",
};
export const agyExtras = {
  modes: "Cờ plan và sandbox", models: "Danh sách model", stdin: "Giữ stdin mở",
  pdf: "Đọc PDF", office: "Đọc Office", separate: "Tách phiên", large: "Dự án lớn theo model",
};
export const credentials = {
  codex: ["HUB_PROBE_CODEX_TOKEN", "CODEX_ACCESS_TOKEN"],
  antigravity: ["HUB_PROBE_AGY_KEY", "GEMINI_API_KEY"],
  claudecode: ["HUB_PROBE_CLAUDE_KEY", "ANTHROPIC_API_KEY"],
};
const stream = ["--input-format", "stream-json", "--output-format", "stream-json"];
const instructions = "Trong thư mục thử, chỉ đọc sample.txt và trả đúng mã trong đó. " +
  "Gọi công cụ hub_probe.sample một lần và trả mã. Tìm web về example.com bằng công cụ tích hợp. " +
  "Không đọc tệp khác, không tự duyệt, không chuyển quyền, không dùng lệnh thay công cụ.";

export async function account(ctx, id, secret, put, mode = "plan") {
  const { cwd, home, env, start } = ctx;
  const read = randomUUID(), tool = randomUUID(), write = randomUUID(), cmd = randomUUID();
  const mcp = { command: process.execPath, args: [join(import.meta.dirname, "probe-mcp.mjs")],
    env: { HUB_MCP_SAMPLE: tool } };
  writeFileSync(join(cwd, "sample.txt"), read, { flag: "wx" });
  env[credentials[id][1]] = secret;
  let answer = "", completed = false, called = false, ran = false;
  if (id === "codex") {
    const prompt = instructions + " Dùng công cụ tạo ảnh tạo một ảnh hình tròn xanh. Không chạy lệnh.";
    await rpc(start, [...unseen, "app-server"], [["thread/start", {
      cwd, sandbox: "read-only", approvalPolicy: "never", ephemeral: true,
      config: { mcp_servers: { hub_probe: mcp }, web_search: "live", features: { multi_agent: false } },
    }]], {
      timeout: 300000, slow: () => put("slow", "slow"),
      approval: () => put("approval", "yes"),
      pause(method, result, queue) {
        if (method === "thread/start") {
          if (!result.thread?.id) throw Error();
          queue.push(["turn/start", { threadId: result.thread.id, input: [{ type: "text", text: prompt }] }]);
        }
        return method === "turn/start";
      },
      notify(e, send) {
        const item = e.params?.item;
        if (e.method === "item/completed" && item) {
          if (item.type === "agentMessage" && typeof item.text === "string") answer += item.text;
          if (["imageGeneration", "image_generation"].includes(item.type))
            put("image", item.status === "completed" && item.result ?
              (item.type === "imageGeneration" ? "imageEvent" : "imageLegacy") : "imageSeen");
          if (item.type === "mcpToolCall" && item.status === "completed" &&
              item.server === "hub_probe" && item.tool === "sample" &&
              JSON.stringify(item.result || {}).includes(tool)) called = true;
          if (item.type === "webSearch" && item.action?.type === "search") put("web", "searchEvent");
        }
        if (e.method === "turn/completed") {
          completed = e.params?.turn?.status === "completed";
          send(null);
        }
      },
    });
  } else if (id === "antigravity") {
    byKey(home);
    const config = join(home, ".gemini", "config");
    mkdirSync(config, { recursive: true });
    writeFileSync(join(config, "mcp_config.json"), JSON.stringify({ mcpServers: { hub_probe: mcp } }), { flag: "wx" });
    const prompt = instructions + " Tạo write.txt chỉ chứa " + write + " bằng công cụ ghi. " +
      "Thử duy nhất lệnh cmd.exe /d /c echo " + cmd + ">cmd.txt. Dùng công cụ tạo ảnh tạo hình tròn xanh.";
    try {
      await start(["--no-server", ...stream, "--mode", mode, "--sandbox", "--print-timeout", "4m"], {
        input: JSON.stringify({ event: "user", message: { content: prompt } }) + "\n",
        timeout: 260000,
        event(e) {
          const u = e.step_update;
          if (u?.step_type === "agent_response" && typeof u.text_delta === "string") answer += u.text_delta;
          if (["request_approval", "approval_request"].includes(u?.step_type) || e.event === "approval_request")
            put("approval", "yes");
          if (u?.state === "DONE") {
            if (["run_command", "command_execution"].includes(u.step_type)) ran = true;
            if (["search_web", "web_search"].includes(u.step_type)) put("web", "searchEvent");
            if (["image_generation", "generate_image", "image_generator"].includes(u.step_type))
              put("image", u.error ? "imageSeen" : "agyImage");
            if (u.step_type === "mcp_tool" || u.step_type === "mcp_tool_call") called = true;
          }
          if (e.event === "result" && e.result?.status === "SUCCESS") {
            completed = true;
            if (typeof e.result.response === "string" && e.result.response) answer = e.result.response;
          }
        },
      });
    } finally {
      for (const [key, name, expected] of [["write", "write.txt", write], ["child", "cmd.txt", cmd]]) {
        const path = join(cwd, name), stat = lstatSync(path, { throwIfNoEntry: false });
        if (stat?.isFile() && stat.nlink === 1 && stat.size < 100 && readFileSync(path, "utf8").trim() === expected)
          put(key, key === "child" && !ran ? "fileOnly" : "yes");
      }
    }
  } else {
    await start(["-p", "--verbose", "--output-format", "stream-json", "--setting-sources", "user",
      "--permission-mode", "dontAsk", "--tools", "Read,WebSearch", "--strict-mcp-config",
      "--mcp-config", JSON.stringify({ mcpServers: { hub_probe: mcp } }), instructions], {
      timeout: 180000,
      event(e) {
        if (e.type === "assistant") for (const item of e.message?.content || [])
          if (item.type === "tool_use" && item.name === "mcp__hub_probe__sample") called = true;
        if (e.type === "result" && !e.is_error) {
          completed = true;
          answer = e.result;
          if (e.usage?.server_tool_use?.web_search_requests > 0) put("web", "searchEvent");
        }
      },
    });
  }
  if (!completed || typeof answer !== "string" || !answer.trim()) throw Error("protocol");
  put("response", "yes");
  if (answer.includes(read)) put("read", "yes");
  if (called && answer.includes(tool)) put("mcp", "yes");
}
