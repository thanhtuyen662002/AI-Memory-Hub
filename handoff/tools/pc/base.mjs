import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
export const R = join(dirname(fileURLToPath(import.meta.url)), "../../..");
export const need = createRequire(join(R, "package.json"));
// The programs of the repository itself.
export const S = R;
export const from = (p) => import(pathToFileURL(join(S, p)).href);
