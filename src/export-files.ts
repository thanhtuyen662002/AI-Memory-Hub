// Reads the exports of chat services in the page and keeps only what the Hub
// stores, so a large export becomes a few small requests. Conversations and
// messages keep the ids they get in agent/memory.mjs, so a second import of the
// same export adds nothing. Nothing is imported, so a test can load this file.
type Any = Record<string, any>;
// The source is empty when nothing in the file names the service.
export type Chat = { source: string; id: unknown; title?: string; messages: Any[] };
export type Piece = { source: string; raw: string };

const silent = ["tool", "system", "developer", "thinking", "reasoning"];
const kept = ["content", "text", "title", "messageContent", "sender", "role", "type", "parent_message_uuid", "created_at", "create_time", "time", "timestamp"];
// Everything the Hub's parser looks at. A long file inside a message stays behind.
function message(msg: Any, place: unknown) {
  const m = msg?.message || msg;
  if (!m || typeof m !== "object" || silent.includes(m.author?.role || m.sender || m.role || m.type)) return [];
  const lean: Any = {};
  for (const k of kept) if (m[k] != null) lean[k] = m[k];
  if (m.author?.role) lean.author = { role: m.author.role };
  for (const k of ["attachments", "files"]) if (m[k]?.length) lean[k] = Array(m[k].length).fill(0);
  return [{ id: msg.id ?? m.uuid ?? m.id ?? place, parent: msg.parent, message: lean }];
}
const plain = (html: string) =>
  html
    .replace(/<br\s*\/?>|<\/(?:p|div|li|h\d|tr|pre)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(?:nbsp|#160);/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
const said = (role: string, content: unknown, id: number, time?: string) => ({ id, message: { role, content, time } });

const guess = (text: string) =>
  /claude|anthropic/i.test(text) ? "claude" : /gemini|bard/i.test(text) ? "gemini" : /gpt|openai/i.test(text) ? "openai" : "";
function conversation(x: Any, i: number, name: string): Chat[] {
  if (!x || typeof x !== "object") return [];
  const title = x.name || x.title,
    id = x.uuid || x.conversation_id || x.id || [title, x.created_at || x.create_time || i];
  if (x.mapping && typeof x.mapping === "object")
    return [{ source: "openai", id, title, messages: Object.entries<Any>(x.mapping).flatMap(([key, node]) => (node?.message ? message({ ...node, id: key }, key) : [])) }];
  if (Array.isArray(x.chat_messages)) return [{ source: "claude", id, title, messages: x.chat_messages.flatMap((m: Any, j: number) => message(m, j)) }];
  if (Array.isArray(x.messages)) return [{ source: guess(name + " " + (x.model || "")), id, title, messages: x.messages.flatMap((m: Any, j: number) => message(m, j)) }];
  if (x.titleUrl?.includes?.("gemini.google.com") || x.prompt || /gemini/i.test(x.header)) {
    const given = x.response || x.html || x.content,
      text = given
        ? typeof given === "string"
          ? given.replace(/<[^>]*>/g, " ")
          : given
        : plain((x.safeHtmlItem || []).map?.((v: Any) => v?.html || "").join("\n") || "");
    return [
      {
        source: "gemini",
        id: x.threadId || x.titleUrl || x.time || id,
        title,
        messages: [said("user", x.prompt || title, 0, x.time), ...(text ? [said("assistant", text, 1, x.time)] : [])],
      },
    ];
  }
  return [];
}

// What the command line programs write down while they work.
const wrapped = /^(?:<(?:environment_context|system-reminder|permissions instructions|app-context|skills_instructions|turn_aborted|subagent_notification|local-command-|command-name|ADDITIONAL_METADATA|USER_SETTINGS_CHANGE|system_instruction|user_instructions)\b|# AGENTS\.md instructions(?: for |\s*<INSTRUCTIONS>))/i;
function transcript(lines: Any[]): Chat[] {
  const has = (...types: string[]) => lines.some((x) => types.includes(x?.type));
  const source = has("response_item", "session_meta") ? "codex" : has("USER_INPUT", "PLANNER_RESPONSE") ? "antigravity" : lines.some((x) => x?.sessionId) ? "claudecode" : "";
  if (!source) return [];
  const chats = new Map<unknown, Chat>();
  let session: unknown = lines.find((x) => x?.type === "session_meta")?.payload?.id;
  lines.forEach((x, i) => {
    if (!x || x.isSidechain || x.isMeta || x.isCompactSummary) return;
    let m = x.message || x.payload || {};
    if (source === "antigravity") m = { role: { USER_INPUT: "user", PLANNER_RESPONSE: "assistant" }[x.type as string], content: x.content };
    else if (source === "codex" && m.type !== "message") return;
    if (!["user", "assistant", "human"].includes(m.role)) return;
    const parts = Array.isArray(m.content)
      ? m.content.filter((c: Any) => ["text", "input_text", "output_text"].includes(c?.type) && typeof c.text === "string").map((c: Any) => c.text)
      : [m.content];
    let text = parts.join("\n").trim();
    if (source === "antigravity" && m.role === "user") text = (text.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/)?.[1] ?? text.split("<ADDITIONAL_METADATA>")[0]).trim();
    if (!text || wrapped.test(text)) return;
    session ??= text.slice(0, 200);
    const id = x.sessionId || session;
    if (!chats.has(id)) chats.set(id, { source, id, title: text.split("\n")[0].slice(0, 90), messages: [] });
    chats.get(id)!.messages.push({ id: x.uuid ?? x.step_index ?? i, message: { role: m.role, content: text, timestamp: x.timestamp || x.created_at } });
  });
  return [...chats.values()];
}

// A copied page or a Markdown export: a line names who speaks.
const me = "you|user|human|me|prompt|bạn|người dùng|tôi",
  ai = "chatgpt|gpt[-\\w. ]*|claude|gemini|assistant|response|trợ lý|copilot|grok|deepseek";
const speaker = new RegExp(`^(#{1,6}\\s+|\\*\\*|__)?(?:(${me})|(?:${ai}))(?:\\s+(?:said|đã nói))?\\s*(:)?\\s*(?:\\*\\*|__)?\\s*(:)?\\s*(.*)$`, "iu");
function dialog(text: string, name: string): Chat[] {
  const turns: { role: string; lines: string[] }[] = [];
  let mark: string | undefined;
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(speaker);
    // A mark or a colon tells a heading from a sentence that starts with "You".
    // All headings of one file look the same.
    if (m && (m[3] || m[4] || (m[1] && !m[5])) && (mark ??= m[1] || "") === (m[1] || ""))
      turns.push({ role: m[2] ? "user" : "assistant", lines: m[5] ? [m[5]] : [] });
    else turns.at(-1)?.lines.push(line);
  }
  const all = turns.map((t) => ({ role: t.role, text: t.lines.join("\n").trim() })).filter((t) => t.text);
  if (!["user", "assistant"].every((role) => all.some((t) => t.role === role))) return [];
  return [
    {
      source: guess(name + " " + (text.match(/^\W*(claude|gemini|chatgpt)\b/im)?.[1] || "")),
      id: "text:" + all[0].text.slice(0, 200),
      title: name.replace(/\.\w+$/, ""),
      messages: all.map((t, i) => said(t.role, t.text, i)),
    },
  ];
}

const nothing = "Không tìm thấy cuộc trò chuyện trong tệp này.";
export function chats(raw: string, name: string): Chat[] {
  const text = raw.replace(/^\uFEFF/, "").trim();
  if (/^<(?:!doctype|html)/i.test(text))
    throw Error(
      /gemini|my ?activity|hoạt động của tôi/i.test(name + text.slice(0, 4000))
        ? "Bản Google Takeout này ở dạng HTML. Hãy xuất lại và chọn định dạng JSON cho “Hoạt động của tôi”."
        : "Hub không đọc được trang HTML. Hãy chọn tệp ZIP hoặc JSON trong bản xuất.",
    );
  let list: Any[] | undefined,
    lines = false;
  try {
    const json = JSON.parse(text);
    list = Array.isArray(json) ? json : Array.isArray(json?.conversations) ? json.conversations : [json];
  } catch {
    try {
      list = text.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
      lines = true;
    } catch {}
  }
  let found = list ? (lines ? transcript(list) : []) : dialog(text, name);
  if (list && !found.length) found = list.flatMap((x, i) => conversation(x, i, name));
  // Some tools save one conversation as a bare list of messages.
  if (list && !found.length && list.every((x) => x?.role || x?.sender || x?.author)) {
    const messages = list.flatMap((m, j) => message(m, j));
    const first = JSON.stringify(messages[0]?.message.content ?? messages[0]?.message.text ?? "").slice(0, 200);
    found = [{ source: guess(name), id: "text:" + first, title: name.replace(/\.\w+$/, ""), messages }];
  }
  found = found.filter((c) => c.messages.length);
  if (!found.length) throw Error(nothing);
  // Google lists the newest first.
  if (found[0].source === "gemini") found.sort((a, b) => String(a.messages[0].message.time || "").localeCompare(String(b.messages[0].message.time || "")));
  return found;
}

const heavy = (text: string) => new TextEncoder().encode(text).length;
// Requests of a size that also gets through on a slow connection. `long` counts
// the messages with more than a million characters, which the Hub refuses.
export function pieces(chats: Chat[], limit = 5e6): { parts: Piece[]; long: number } {
  const out: { source: string; items: string[]; size: number }[] = [];
  let long = 0;
  for (const { source: known, id, title, messages } of chats) {
    const source = known || "openai";
    let some: string[] = [],
      size = 0;
    const put = () => {
      let last = out.at(-1);
      if (!last || last.source !== source || last.size + size > limit) out.push((last = { source, items: [], size: 0 }));
      last.items.push(JSON.stringify({ conversation_id: id, title, messages: [] }).slice(0, -2) + some.join() + "]}");
      last.size += size;
      some = [];
      size = 0;
    };
    for (const m of messages) {
      const item = JSON.stringify(m),
        n = heavy(item);
      if (item.length > 1e6) {
        long++;
        continue;
      }
      if (size && size + n > limit) put();
      some.push(item);
      size += n;
    }
    if (some.length) put();
  }
  return { long, parts: out.map(({ source, items }) => ({ source, raw: "[" + items.join() + "]" })) };
}
