import { client } from "./client.mjs";
function reply(v) {
  const data = Buffer.from(JSON.stringify(v)),
    head = Buffer.alloc(4);
  head.writeUInt32LE(data.length);
  process.stdout.write(Buffer.concat([head, data]));
}
let data = Buffer.alloc(0);
process.stdin.on("data", async (chunk) => {
  data = Buffer.concat([data, chunk]);
  if (data.length < 4) return;
  const len = data.readUInt32LE(0);
  if (len > 1800000) {
    process.exitCode = 1;
    process.stdin.destroy();
    return;
  }
  if (data.length < 4 + len) return;
  process.stdin.pause();
  try {
    const o = JSON.parse(data.subarray(4, 4 + len).toString("utf8"));
    if (o.type === "ping") {
      await client({ op: "context", project: "Cá nhân", text: "Ping" });
      reply({ ok: true });
    } else if (o.type === "state") {
      reply({
        ok: true,
        ...(await client({ op: "webstate", source: o.source })),
      });
    } else if (o.type === "capture") {
      const { project, alias, source, thread, messages } = o;
      const v = await client({
        op: "webcapture",
        project,
        alias,
        source,
        thread,
        messages,
      });
      reply({ ok: !v.blocked });
    } else reply({ ok: false });
  } catch {
    reply({ ok: false });
  }
});
