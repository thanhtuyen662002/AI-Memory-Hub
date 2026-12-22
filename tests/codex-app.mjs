// A made-up `codex app-server`: the same messages, no program and no network.
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";

// `reply({ text, turn, app })` gives the answer of a turn: a text, a list of
// messages, { error } or nothing at all, for a turn that never ends by itself.
// `own` is what the thread runs on when nobody chooses anything.
export function codexApp(reply, own = {}) {
  const apps = [];
  const launch = (opts) => {
    const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough() });
    const app = { opts, sent: [], texts: [], ran: [], running: true, turn: 0, total: 0 };
    const first = { model: "gpt-6.2-sol", effort: null, serviceTier: null, ...own }, now = { ...first };
    apps.push(app);
    child.kill = app.exit = () => {
      if (!app.running) return;
      app.running = false;
      child.stdout.end();
      child.stderr.end();
      child.emit("close", null);
    };
    const say = (v) => app.running && child.stdout.write(JSON.stringify(v) + "\n");
    const tell = (method, params) => say({ method, params: { threadId: "t", ...params } });
    app.tell = tell;
    // A question to the Hub, for example for more rights.
    app.request = (id, method) => say({ id, method, params: {} });
    app.end = (status, error) => tell("turn/completed", { turn: { id: "u" + app.turn, status, error } });
    let rest = "";
    child.stdin.on("data", async (d) => {
      const lines = (rest + d).split("\n");
      rest = lines.pop();
      for (const m of lines.map((l) => JSON.parse(l))) {
        app.sent.push(m);
        const ok = (result) => say({ id: m.id, result });
        if (m.method === "initialize") ok({});
        if (m.method === "thread/start") ok({ thread: { id: "t" }, model: first.model, reasoningEffort: first.effort, serviceTier: first.serviceTier });
        if (m.method === "turn/steer") app.steer === false ? say({ id: m.id, error: { message: "no turn" } }) : ok({ turnId: m.params.expectedTurnId });
        if (m.method === "turn/interrupt") {
          ok({});
          app.end("interrupted");
        }
        if (m.method !== "turn/start") continue;
        const turn = ++app.turn, text = m.params.input[0].text;
        app.texts.push(text);
        // What a turn sets holds for the ones after it. Only the speed goes away with null.
        for (const k of Object.keys(now)) if (m.params[k] || (k === "serviceTier" && m.params[k] === null)) now[k] = m.params[k];
        app.ran.push({ ...now });
        ok({ turn: { id: "u" + turn } });
        const tuning = Object.fromEntries(Object.entries(now).filter(([k, v]) => v !== first[k]));
        const value = await reply({ text, turn, app, opts, tuning });
        if (value === undefined) continue;
        if (value.error) {
          app.end("failed", value.error);
          continue;
        }
        app.total += 100;
        for (const t of [value].flat()) tell("item/completed", { item: { type: "agentMessage", text: t, phase: null } });
        tell("thread/tokenUsage/updated", { tokenUsage: { total: { totalTokens: app.total, inputTokens: app.total - 10, outputTokens: 10 } } });
        app.end("completed");
      }
    });
    return child;
  };
  return { apps, launch };
}
