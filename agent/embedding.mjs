import { parentPort, workerData } from "node:worker_threads";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { Tokenizer } from "@huggingface/tokenizers";
import * as ort from "onnxruntime-node";
import { modelFiles } from "./model.mjs";
export async function encoder(folder) {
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
if (parentPort) {
  const encode = await encoder(workerData);
  parentPort.postMessage({ ready: true });
  parentPort.on("message", async ({ id, texts }) => {
    try {
      parentPort.postMessage({ id, vectors: await encode(texts) });
    } catch {
      parentPort.postMessage({ id, error: true });
    }
  });
}
