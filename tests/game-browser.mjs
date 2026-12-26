import { randomUUID } from "node:crypto";
import { roomPictures, picture } from "../agent/attachments.mjs";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { commandCard } from "../agent/box-packages.mjs";
import { commandSession } from "../agent/box-session.mjs";
import { digest, discard } from "../server/files.mjs";

const root = mkdtempSync(join(tmpdir(), "qa-smoke-"));
const files = [
  {
    path: "index.html",
    text: '<link rel="icon" href="data:,"><button onclick="this.innerText=42">Play</button><canvas></canvas>',
  },
  {
    path: "package.json",
    text: JSON.stringify({
      scripts: {
        test: 'node -e "console.log(1)"',
        build:
          "node -e \"require('fs').mkdirSync('dist');require('fs').copyFileSync('index.html','dist/index.html')\"",
      },
    }),
  },
];
const session = commandSession(
  {
    card: digest(JSON.stringify(commandCard(files))),
    download: false,
    shareQA: true,
  },
  files,
  root,
);
try {
  const task = randomUUID(),
    project = "QA",
    msg = randomUUID();
  const log = {
    dir: root,
    key: Buffer.alloc(32, 5),
    events: new Map([[msg, { type: "user", task, project }]]),
  };
  const media = roomPictures(log, project, task, msg, () => true);
  let png;
  const metadata = new Map();
  const run = (steps, options = {}) =>
    session.run(
      {
        family: "node",
        command: JSON.stringify([
          "hub-game",
          JSON.stringify({
            steps,
            ...options,
            width: 360,
            height: 640,
            mobile: true,
          }),
        ]),
      },
      files,
      [],
      {
        video: media.video,
        async save(data) {
          assert.equal(Buffer.from(data, "base64").readUInt32BE(), 0x89504e47);
          png = Buffer.from(data, "base64");
          return "ok.png";
        },
      },
      { assetCache: root, metadata },
      () => true,
    );
  const r = await run([["shot"], ["click", "button"], ["key", "Space"]]);
  console.log(r.text);
  assert.ok(r.ok);
  const info = JSON.parse(r.text);
  assert.equal(info.screenshots.length, 2);
  assert.equal(info.performance.text, "42");
  const wav = Buffer.alloc(8044);
  wav.write("RIFF");
  wav.writeUInt32LE(8036, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(8000, 40);
  for (const [name, bytes] of [
    ["reference.png", png],
    ["silence.wav", wav],
    ["empty.zip", Buffer.from("504b0506" + "00".repeat(18), "hex")],
  ]) {
    writeFileSync(join(root, name), bytes);
    metadata.set(name, { binary: true, size: bytes.length });
  }
  const match = await run(
    [
      ["click", "button"],
      ["key", "Space"],
    ],
    {
      record: true,
      audioFile: "silence.wav",
      zip: "empty.zip",
      assets: ["silence.wav", "reference.png"],
      baseline: "reference.png",
    },
  );
  console.log(match.text);
  assert.ok(match.ok);
  assert.deepEqual(
    match.content.map((c) => c.type),
    ["inputImage", "inputAudio"],
  );
  assert.equal(
    match.content[1].audioUrl,
    "data:audio/wav;base64," + wav.toString("base64"),
  );
  const [clip] = picture(log, project, task, { action: "list", msg }).items;
  assert.match(clip.name, /\.webm$/);
  const data = picture(log, project, task, {
    action: "open",
    msg,
    ref: clip.id,
  }).data;
  assert.equal(Buffer.from(data, "base64").length, clip.size);
  assert.equal(JSON.parse(match.text).visual.diff, 0);
  assert.equal(JSON.parse(match.text).assets[0].channels[0].silent, true);
  const failed = await run([["inspect", "console.error('bad frame')"]]);
  assert.equal(failed.ok, false);
  assert.match(failed.text, /bad frame/);
} finally {
  await session.close();
  discard(root);
}
