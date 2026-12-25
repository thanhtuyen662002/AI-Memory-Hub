// What the search by meaning needs beside its model: ONNX Runtime for Windows and
// the tokenizer, out of node_modules. Hub Windows fetches it once from the website
// and takes only these very files (`engine` in agent/model.mjs).
// node ops/pack-search.mjs [--hash]
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { engine, treeHash } from "../agent/model.mjs";

const files = [
  "onnxruntime-node/package.json",
  ...["index", "backend", "binding", "version"].map((n) => "onnxruntime-node/dist/" + n + ".js"),
  ...["onnxruntime.dll", "onnxruntime_binding.node"].map((n) => "onnxruntime-node/bin/napi-v6/win32/x64/" + n),
  "onnxruntime-common/package.json",
  ...readdirSync("node_modules/onnxruntime-common/dist/cjs").filter((n) => /\.js(?:on)?$/.test(n)).map((n) => "onnxruntime-common/dist/cjs/" + n),
  "@huggingface/tokenizers/package.json", "@huggingface/tokenizers/LICENSE", "@huggingface/tokenizers/dist/tokenizers.cjs",
];
const work = mkdtempSync(join(tmpdir(), "hub-search-")), out = ".local/Hub-Tim-Y.zip";
try {
  for (const f of files) {
    mkdirSync(dirname(join(work, "node_modules", f)), { recursive: true });
    cpSync(join("node_modules", f), join(work, "node_modules", f));
  }
  const hash = treeHash(work);
  if (process.argv[2] === "--hash") console.log(hash);
  else {
    if (hash !== engine.hash) throw Error("Other files than agent/model.mjs names. Run npm ci, or --hash after a new version.");
    mkdirSync(".local", { recursive: true });
    execFileSync(join(process.env.SystemRoot, "System32", "tar.exe"), ["-a", "-cf", join(work, "part.zip"), "-C", work, "node_modules"]);
    renameSync(join(work, "part.zip"), join(work, "done.zip"));
    cpSync(join(work, "done.zip"), out);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
