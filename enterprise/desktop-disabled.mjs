// Build-time boundary. No desktop runner, installation, SSH or native picker is
// linked into the HTTPS service, even if a future dispatcher exposes a new op.
import { renameSync, writeFileSync } from "node:fs";
function unavailable() {
  throw Error("Thao tác cần Hub Windows.");
}
export {
  unavailable as Inbox,
  unavailable as loadGemini,
  unavailable as settings,
  unavailable as queued,
  unavailable as drain,
  unavailable as run,
  unavailable as revision,
  unavailable as installed,
  unavailable as choosePath,
  unavailable as Desk,
  unavailable as Share,
};
export const webSources = [];
export const noFolder = "";
export function replaceFile(dir, name, data) {
  if (name !== "connector.json") unavailable();
  const path = dir + "/" + name;
  writeFileSync(path + ".next", data, { mode: 0o600 });
  renameSync(path + ".next", path);
}
