import { parentPort, workerData } from "node:worker_threads";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { modelFiles } from "./model.mjs";
// `engine`: where Hub Windows keeps the two packages, which are not part of it.
export async function encoder(folder, engine) {
  const own = engine && createRequire(join(engine, "engine.js"));
  const { Tokenizer } = own ? own("@huggingface/tokenizers") : await import("@huggingface/tokenizers");
  const ort = own ? own("onnxruntime-node") : await import("onnxruntime-node");
  const file = (name) => {
    const raw = readFileSync(join(folder, name));
    if (createHash("sha256").update(raw).digest("hex") !== modelFiles[name])
      throw Error("Invalid model file");
    return raw;
  };
  const tokenizer = new Tokenizer(
    JSON.parse(file("tokenizer.json")),
    JSON.parse(file("tokenizer_config.json")),
  );
  const session = await ort.InferenceSession.create(
    file("model_quantized.onnx"),
    {
      intraOpNumThreads: 2,
      interOpNumThreads: 1,
      executionMode: "sequential",
      executionProviders: ["cpu"],
      // Faster by nothing here, and it would keep what the longest text took.
      enableCpuMemArena: false,
    },
  );
  return async (texts) => {
    if (!texts.length) return [];
    const ids = texts.map((t) => {
      const a = tokenizer.encode(t).ids;
      return a.length <= 512 ? a : a.slice(0, 511).concat(2);
    });
    const w = Math.max(...ids.map((a) => a.length)),
      n = ids.length * w;
    const inputs = new BigInt64Array(n).fill(1n),
      mask = new BigInt64Array(n);
    ids.forEach((a, i) => {
      a.forEach((x, j) => {
        inputs[i * w + j] = BigInt(x);
        mask[i * w + j] = 1n;
      });
    });
    const tensor = (data) => new ort.Tensor("int64", data, [ids.length, w]);
    const result = await session.run({
      input_ids: tensor(inputs),
      attention_mask: tensor(mask),
      token_type_ids: tensor(new BigInt64Array(n)),
    });
    const data = result.last_hidden_state.data;
    return ids.map((a, i) => {
      const v = new Float32Array(384);
      for (let j = 0; j < a.length; j++)
        for (let k = 0; k < 384; k++) v[k] += data[(i * w + j) * 384 + k];
      const norm = Math.hypot(...v);
      if (!(norm > 0)) throw Error("Empty vector");
      return v.map((x) => x / norm);
    });
  };
}
// On the VPS a thread, in Hub Windows a program that ends with the Hub.
const alone = !parentPort && process.argv[2] === "--serve" && process.send;
if (parentPort || alone) {
  const say = alone ? (v) => process.connected && process.send(v) : (v) => parentPort.postMessage(v);
  if (alone) process.on("disconnect", () => process.exit());
  const encode = await (alone ? encoder(process.argv[3], process.argv[4]) : encoder(workerData)).catch((e) => {
    if (!alone) throw e;
    say({ failed: e.code || "E5" });
  });
  if (encode) {
    (alone ? process : parentPort).on("message", async ({ id, texts }) => {
      try {
        say({ id, vectors: await encode(texts) });
      } catch {
        say({ id, error: true });
      }
    });
    say({ ready: true });
  }
}
