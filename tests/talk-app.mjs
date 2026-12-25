// Made-up Codex, Claude Code and Antigravity that keep their sessions, the way
// the real ones answered on 25/12/2026. No program and no network.
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PassThrough } from "node:stream";

// `answer({ text, id, who, opts, tool })` gives the words of a turn, or { error }.
export function talkApps(answer = () => "Đã rõ.") {
  const files = new Map(), kept = () => [...disk.keys()].filter((id) => !files.has(id) || existsSync(files.get(id)));
  const disk = new Map(), turns = [], state = { running: 0, full: 0.1, wiped: [] };
  const launch = (opts) => {
    mkdirSync(opts.home, { recursive: true });
    const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), exitCode: null, signalCode: null });
    let open = true, rest = "", serial = 1000;
    state.running++;
    const waits = new Map(), say = (v) => open && child.stdout.write(JSON.stringify(v) + "\n");
    const end = (code) => {
      if (!open) return;
      open = false;
      state.running--;
      child.exitCode = code;
      child.stdout.end();
      child.stderr.end();
      child.emit("close", code);
    };
    child.kill = () => (end(null), true);
    const turn = async (id, text, tool) => {
      turns.push({ id, text, agent: opts.id, home: opts.home, work: opts.work, params: opts.params });
      const said = await answer({ text, id, opts, tool, turn: turns.length });
      if (!said.error) disk.get(id)?.push(text, said);
      return said;
    };
    const { params } = opts, after = (flag) => params[params.indexOf(flag) + 1];
    if (params[0] === "conversations") {
      for (const id of params.slice(3)) if (disk.delete(id)) state.wiped.push(id);
      setImmediate(end, 0);
      return child;
    }
    if (params[0] !== "app-server") {
      const claude = opts.id === "claudecode", flag = claude ? "--resume" : "--conversation";
      child.stdin.setEncoding("utf8").on("data", (d) => (rest += d)).on("end", async () => {
        const old = params.includes(flag) && after(flag), id = old || randomUUID();
        const text = claude ? rest : JSON.parse(rest).message.content;
        // Claude Code has no command to delete a talk. The Hub deletes its file.
        const file = join(opts.home, ".claude", "projects", "x", id + ".jsonl");
        if (old && (!disk.has(old) || (claude && !existsSync(file)))) {
          const error = "No conversation found with session ID: " + old;
          say(claude ? { type: "result", is_error: true, session_id: old, errors: [error] } : { event: "result", result: { conversation_id: old, status: "ERROR", response: "", error } });
          return end(1);
        }
        if (!old) disk.set(id, []);
        if (claude) {
          mkdirSync(join(file, ".."), { recursive: true });
          writeFileSync(file, "{}");
          files.set(id, file);
        }
        say(claude ? { type: "system", subtype: "init", session_id: id } : { event: "init", conversation_id: id, init: {} });
        const said = await turn(id, text);
        if (said.error) {
          say(claude ? { type: "result", is_error: true, session_id: id, result: said.error } : { event: "result", result: { conversation_id: id, status: "ERROR", error: said.error } });
          return end(1);
        }
        const used = Math.round(state.full * 1e6);
        if (claude) {
          say({ type: "assistant", session_id: id, message: { content: [], usage: { input_tokens: used } } });
          say({ type: "result", is_error: false, session_id: id, result: said, usage: { input_tokens: used }, modelUsage: { x: { contextWindow: 1e6 } } });
        } else say({ event: "result", result: { conversation_id: id, status: "SUCCESS", response: said, usage: { input_tokens: used } } });
        end(0);
      });
      return child;
    }
    let total = 0;
    child.stdin.on("end", () => end(0));
    child.stdin.on("data", async (d) => {
      const lines = (rest + d).split("\n");
      rest = lines.pop();
      for (const m of lines.map((l) => JSON.parse(l))) {
        const ok = (result) => say({ id: m.id, result }), bad = (message) => say({ id: m.id, error: { code: -32600, message } });
        if (!m.method) waits.get(m.id)?.(m.result || m.error);
        else if (m.method === "initialize") ok({});
        else if (m.method === "thread/delete") {
          if (disk.delete(m.params.threadId)) state.wiped.push(m.params.threadId);
          ok({});
        } else if (m.method === "thread/start" || m.method === "thread/resume") {
          const id = m.params.threadId || randomUUID();
          if (m.params.threadId && !disk.has(id)) bad("no rollout found for thread id " + id);
          else {
            if (!m.params.threadId && !m.params.ephemeral) disk.set(id, []);
            Object.assign(child, { thread: id, asked: m.params });
            ok({ thread: { id }, model: "gpt-6.2-sol", reasoningEffort: null, serviceTier: null });
          }
        } else if (m.method === "turn/start") {
          const tell = (method, more) => say({ method, params: { threadId: child.thread, ...more } });
          ok({ turn: { id: "u" } });
          const tool = (name, args, namespace = "hub") => new Promise((done) => {
            waits.set(++serial, done);
            say({ id: serial, method: "item/tool/call", params: { threadId: child.thread, turnId: "u", callId: "c", namespace, tool: name, arguments: args } });
          });
          const said = await turn(child.thread, m.params.input[0].text, tool);
          if (said.error) {
            tell("turn/completed", { turn: { id: "u", status: "failed", error: { message: said.error } } });
            continue;
          }
          tell("item/completed", { item: { type: "agentMessage", text: said, phase: null } });
          total += 100;
          tell("thread/tokenUsage/updated", { tokenUsage: { total: { totalTokens: total, inputTokens: total - 10, outputTokens: 10 }, last: { totalTokens: state.full * 1000 }, modelContextWindow: 1000 } });
          tell("turn/completed", { turn: { id: "u", status: "completed" } });
        }
      }
    });
    return child;
  };
  return { launch, disk, kept, turns, state };
}
