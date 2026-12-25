import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
export const modelFiles = {
  "tokenizer_config.json":
    "a1d6bc8734a6f635dc158508bef000f8e2e5a759c7d92f984b2c86e5ff53425b",
  "tokenizer.json":
    "0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39",
  "model_quantized.onnx":
    "f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193",
};
// ONNX Runtime 1.30.0 and the tokenizer for Windows (ops/pack-search.mjs), in one
// number over the name and the content of every file.
export const engine = { name: "engine-1.30.0", hash: "9bb6cd54879563b5d278207c4587d385fc172b3d5d12ac3ff8caf1db93ac43c0" };
export function treeHash(dir) {
  const all = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => !e.isDirectory()).map((e) => {
    if (!e.isFile()) throw Error("Link in the package");
    const path = join(e.parentPath, e.name);
    return path.slice(dir.length + 1).replaceAll("\\", "/") + " " + sha(readFileSync(path));
  });
  return sha(all.sort().join("\n"));
}
const sha = (data) => createHash("sha256").update(data).digest("hex");
