export const ids = [
  "claude",
  "claudecode",
  "openai",
  "codex",
  "gemini",
  "antigravity",
];
const exact = (v, keys) =>
  v &&
  Object.getPrototypeOf(v) === Object.prototype &&
  Object.keys(v).sort().join("/") === [...keys].sort().join("/");
export function valid(v) {
  return !!(
    exact(v, ["at", "sources"]) &&
    Number.isSafeInteger(v.at) &&
    v.at > 0 &&
    v.at < Date.now() + 60000 &&
    exact(v.sources, ids) &&
    ids.every((id) => {
      const s = v.sources[id];
      return (
        exact(s, ["version", "stream", "hook", "login", "found"]) &&
        (s.version === null ||
          (typeof s.version === "string" &&
            /^\d+(?:[.-](?:\d+|alpha|beta|rc)){1,8}$/.test(s.version) &&
            s.version.length <= 42)) &&
        typeof s.stream === "boolean" &&
        typeof s.found === "boolean" &&
        typeof s.hook === "boolean" &&
        ["unknown", "signedIn", "signedOut"].includes(s.login) &&
        (s.found || (!s.stream && !s.version && s.login === "unknown"))
      );
    })
  );
}
export function decode(raw) {
  if (Buffer.byteLength(raw) > 4096) throw Error("oversize");
  const v = JSON.parse(raw);
  if (!valid(v)) throw Error("invalid snapshot");
  return v;
}
