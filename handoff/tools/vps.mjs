// Reads one thing on the VPS. Only for a release the owner asked for.
// node handoff/tools/vps.mjs <folder with the two sign-in files> "<command>" [file sent as input]
import { readFileSync } from "node:fs";
import { credentials, connect } from "../../agent/vps.mjs";
const [folder, command, input] = process.argv.slice(2);
const c = await connect(credentials(folder));
try {
  console.log(await c.run(command, input ? readFileSync(input) : ""));
} catch (e) {
  console.log("ERR", e.message);
  process.exitCode = 1;
} finally {
  c.close();
}
