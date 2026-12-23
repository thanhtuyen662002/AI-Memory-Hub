// One local test tool. It takes no input, never opens a file or runs a command.
import { createInterface } from "node:readline";
for await (const line of createInterface({ input: process.stdin })) {
  let q;
  try { q = JSON.parse(line); } catch { continue; }
  if (q?.id == null) continue;
  const reply = (body) => console.log(JSON.stringify({ jsonrpc: "2.0", id: q.id, ...body }));
  if (q.method === "initialize") {
    reply({ result: { protocolVersion: q.params?.protocolVersion || "2025-06-18", capabilities: { tools: {} },
      serverInfo: { name: "hub_probe", version: "1.0.0" } } });
  } else if (q.method === "tools/list") {
    reply({ result: { tools: [{ name: "sample", description: "Return the test code",
      inputSchema: { type: "object", properties: {}, additionalProperties: false } }] } });
  } else if (q.method === "tools/call" && q.params?.name === "sample") {
    reply({ result: { content: [{ type: "text", text: process.env.HUB_MCP_SAMPLE }] } });
  } else if (q.method === "ping") reply({ result: {} });
  else reply({ error: { code: -32601, message: "Unknown" } });
}
