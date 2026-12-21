import { extract, getSession } from "./ingest.mjs";
import { client, dir } from "./client.mjs";
import {
  readFileSync,
  existsSync,
  realpathSync,
  statSync,
  writeFileSync,
  readdirSync,
  unlinkSync,
  mkdirSync,
} from "node:fs";
import { join, resolve, relative, isAbsolute } from "node:path";
import { homedir } from "node:os";
import { secret, stable, seal, open, clean } from "./log.mjs";
const pending = join(dir, "capture-queue");
function configFor(folder) {
  return Object.values(
    JSON.parse(readFileSync(join(dir, "bindings.json"), "utf8")),
  ).find((v) => v.capture && v.folder === folder);
}
export function queued(base = dir) {
  try {
    return readdirSync(join(base, "capture-queue"))
      .filter((x) => x.endsWith(".queue"))
      .sort();
  } catch (e) {
    if (e.code === "ENOENT") return [];
    throw e;
  }
}
// Rotate past broken files and paused folders so later sessions still get a turn.
export function queueBatch(names, cursor) {
  const next = names.findIndex((name) => name > cursor);
  const i = Math.max(0, next);
  return names.slice(i).concat(names.slice(0, i)).slice(0, 12);
}
let cursor = "";
export async function drain() {
  const batch = queueBatch(queued(), cursor);
  cursor = batch.at(-1) || "";
  for (const name of batch) {
    const path = join(pending, name);
    try {
      const job = open(
        Buffer.from(secret(dir, "vault.key"), "hex"),
        JSON.parse(readFileSync(path, "utf8")),
      );
      if (configFor(job.folder)?.project !== job.project) continue;
      await client(job);
      unlinkSync(path);
    } catch {}
  }
}
async function hook() {
  if (process.env.HUB_MANAGED === "1") return;
  let input = "";
  process.stdin.setEncoding("utf8");
  for await (const data of process.stdin) input += data;
  const meta = JSON.parse(input),
    source = process.argv[2];
  const folder = realpathSync(meta.cwd);
  const trusted = configFor(folder);
  if (!trusted) return;
  const roots = {
    claudecode: ".claude",
    codex: ".codex",
    antigravity: ".gemini",
  };
  if (!Object.hasOwn(roots, source)) return;
  const settings = join(dir, "source-settings.json");
  const opt =
    existsSync(settings) && JSON.parse(readFileSync(settings, "utf8"))[source];
  if (!opt?.enabled || opt.mode !== "all" || opt.project !== trusted.project)
    return;
  const path = realpathSync(meta.transcript_path || meta.transcriptPath);
  const rel = relative(realpathSync(join(homedir(), roots[source])), path);
  if (
    rel.startsWith("..") ||
    isAbsolute(rel) ||
    !path.endsWith(".jsonl") ||
    statSync(path).size > 24000000
  )
    return;
  const session = getSession(source, { path });
  const lines = readFileSync(path, "utf8")
    .split(/\r?\n/)
    .flatMap((line, index) => {
      try {
        const obj = JSON.parse(line);
        const msg = extract(obj, source, obj.ordinal ?? index);
        return msg?.text ? [JSON.stringify(msg)] : [];
      } catch {
        return [];
      }
    });
  if (!lines.length) return;
  const job = {
    op: "capture",
    source,
    project: trusted.project,
    alias: opt.alias,
    folder,
    session,
    raw: lines.join("\n"),
  };
  mkdirSync(pending, { recursive: true });
  const env = { id: session, kind: "queue" };
  env.blob = seal(Buffer.from(secret(dir, "vault.key"), "hex"), env, job);
  writeFileSync(
    join(pending, stable(session + job.raw) + ".queue"),
    JSON.stringify(env),
  );
  await drain();
}
if (import.meta.main)
  hook().catch(() => {
    process.stderr.write(
      "Memory Hub: chưa thu được phiên. Kiểm tra thư mục và cấu hình hook.\n",
    );
  });
