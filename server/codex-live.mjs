import { box, execute, tokenRejected, TokenRejected } from "./sandbox.mjs";
import { clean } from "../agent/log.mjs";
import { tokens } from "../agent/meter.mjs";
import { parseEvent } from "../agent/runner.mjs";

const TURN = 480000;
// Longer than a room can last, including its final turns.
const LIFE = 3000000;
const kinds = {
  commandExecution: "command_execution", fileChange: "file_change",
  mcpToolCall: "mcp_tool_call", webSearch: "web_search", imageGeneration: "image_generation",
};
// The provider's own error code decides what the user is told.
export function codexFailure(error, token) {
  const info = error?.codexErrorInfo;
  const code = typeof info === "string" ? info : Object.keys(info || {})[0] || "";
  const text = String(error?.message || "");
  if (/usageLimit|rateLimit|SpendLimit|sessionBudget/.test(code) || /usage limit|429\b/i.test(text))
    return Error("QUOTA");
  if (token && (code === "unauthorized" || tokenRejected(text))) return new TokenRejected();
  if (code === "unauthorized" || /\b401\b|unauthorized/i.test(text))
    return Error("Phiên không hợp lệ. Đăng nhập lại AI.");
  if (code === "modelNotFound" || /model\b[^.]*\bnot (?:supported|found|available)|unsupported model/i.test(text))
    return Object.assign(Error("Model không dùng được với tài khoản này."), { model: true });
  if (code === "contextWindowExceeded") return Error("Nội dung quá dài với model này. Hãy chia nhỏ yêu cầu.");
  if (/Overloaded|Capacity/i.test(code)) return Error("Nhà cung cấp đang bận.");
  return Error("Codex chưa trả kết quả hoàn chỉnh. Kiểm tra tài khoản, kết nối và quyền.");
}

// One Codex thread that stays open. A message can join the turn in progress,
// and each turn can use another model. Read-only: nothing here can grant more.
export class CodexSession {
  persistent = true;
  constructor(opts, seat, launch = box) {
    this.opts = opts;
    this.seat = seat;
    this.waits = new Map();
    this.next = 0;
    this.spent = {};
    this.meter = { size: 0 };
    this.child = launch({ ...opts, write: false, params: ["app-server"], timeout: LIFE });
    execute(this.child, { interactive: true, meter: this.meter, onLine: (e) => this.receive(e) })
      .then(({ log }) => this.end(codexFailure({ message: log }, opts.accessToken)), (e) => this.end(e));
  }
  write(message) {
    if (!this.closed) this.child.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");
  }
  call(method, params, limit = 30000) {
    if (this.closed) return Promise.reject(this.closed);
    const id = ++this.next;
    return new Promise((ok, fail) => {
      const timer = setTimeout(() => {
        this.waits.delete(id);
        fail(Error("Codex không phản hồi."));
      }, limit);
      this.waits.set(id, {
        ok: (v) => { clearTimeout(timer); ok(v); },
        fail: (e) => { clearTimeout(timer); fail(e); },
      });
      this.write({ id, method, params });
    });
  }
  end(error) {
    this.closed ||= error;
    for (const w of this.waits.values()) w.fail(this.closed);
    this.waits.clear();
    this.turn?.fail(this.closed);
  }
  receive(e) {
    if (e.id !== undefined && e.method) {
      // Codex asks for more rights. This session never has any to give.
      if (/requestApproval$/.test(e.method)) this.write({ id: e.id, result: { decision: "decline" } });
      else this.write({ id: e.id, error: { code: -32601, message: "Not available" } });
      return;
    }
    if (e.id !== undefined) {
      const w = this.waits.get(e.id);
      this.waits.delete(e.id);
      if (e.error) w?.fail(codexFailure(e.error, this.opts.accessToken));
      else w?.ok(e.result);
      return;
    }
    const v = e.params || {}, turn = this.turn;
    if (!turn || (v.threadId && v.threadId !== this.thread)) return;
    if (e.method === "turn/started") turn.id ||= v.turn?.id;
    else if (e.method === "item/agentMessage/delta") {
      this.text = (this.text || "") + v.delta;
      this.seat.partial = clean(this.text).slice(-3000);
    } else if (e.method === "item/started" || e.method === "item/completed") {
      const item = v.item || {};
      if (item.type === "agentMessage" && e.method === "item/completed") {
        this.text = "";
        // A steered turn may file its first answer as commentary. Keep requests to the Hub.
        if (item.phase === "commentary" && !item.text.includes("```hub")) this.step(item.text);
        else turn.said.push(item.text);
      } else if (kinds[item.type])
        this.step(parseEvent("codex", {
          type: e.method === "item/started" ? "item.started" : "item.completed",
          item: { type: kinds[item.type], command: item.command },
        }).step);
    } else if (e.method === "thread/tokenUsage/updated") this.total = v.tokenUsage?.total;
    else if (e.method === "warning")
      console.warn("CLI notice codex", clean(v.message).replace(/[\s\p{Cc}]+/gu, " ").slice(0, 300));
    else if (e.method === "turn/completed" && (!turn.id || v.turn?.id === turn.id)) {
      if (v.turn.status === "completed") turn.ok();
      else turn.fail(codexFailure(v.turn.error, this.opts.accessToken));
    }
  }
  step(text) {
    if (text) this.seat.step = clean(text).replace(/\s+/g, " ").slice(0, 110);
  }
  async start() {
    await this.call("initialize", { clientInfo: { name: "memory_hub", version: "2.0.0" } });
    this.write({ method: "initialized" });
    const { thread } = await this.call("thread/start", {
      cwd: "/work", sandbox: "read-only", approvalPolicy: "never", ephemeral: true,
      // The Hub calls helpers itself, so each one is visible and counted.
      config: { agents: { enabled: false }, features: { multi_agent: false, multi_agent_v2: false, goals: false } },
    });
    this.thread = thread.id;
  }
  async ask(text, { model, effort, speed } = {}) {
    await (this.ready ||= this.start());
    const turn = (this.turn = { said: [], ...Promise.withResolvers() });
    turn.ok = turn.resolve;
    turn.fail = turn.reject;
    turn.promise.catch(() => {});
    this.text = "";
    // The output cap applies to each turn, not to the whole session.
    this.meter.size = 0;
    const timer = setTimeout(() => {
      turn.fail(Error("Đã dừng một lượt chạy quá 8 phút."));
      this.close();
    }, TURN);
    try {
      const started = await this.call("turn/start", {
        threadId: this.thread, input: [{ type: "text", text, text_elements: [] }],
        ...(model && { model }), ...(effort && { effort }),
        ...(speed && { serviceTier: speed === "fast" ? "fast" : "default" }),
      });
      turn.id ||= started?.turn?.id;
      await turn.promise;
    } finally {
      clearTimeout(timer);
      this.turn = null;
      this.seat.partial = "";
    }
    const answer = turn.said.join("\n\n").trim();
    if (!answer) throw codexFailure({});
    return { text: clean(answer).slice(0, 400000), parts: turn.said.map((t) => clean(t).slice(0, 400000)), usage: this.usage() };
  }
  // The thread reports a running total. Charge each turn for its own part.
  usage() {
    const now = this.total;
    if (!now) return;
    const past = this.spent;
    this.spent = now;
    const part = (k) => (now[k] || 0) - (past[k] || 0);
    return tokens("codex", {
      input_tokens: part("inputTokens"), cached_input_tokens: part("cachedInputTokens"),
      output_tokens: part("outputTokens"), total_tokens: part("totalTokens"),
    });
  }
  // True only when Codex confirms the message joined the running turn.
  async steer(text) {
    const id = this.turn?.id;
    if (!id) return false;
    try {
      await this.call("turn/steer", {
        threadId: this.thread, expectedTurnId: id, input: [{ type: "text", text, text_elements: [] }],
      }, 8000);
      return true;
    } catch {
      return false;
    }
  }
  close() {
    this.end(this.closed || Error("Đã dừng."));
    this.child.kill("SIGKILL");
  }
}
