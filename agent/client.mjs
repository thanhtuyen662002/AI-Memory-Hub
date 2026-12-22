import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
const home = join(process.env.LOCALAPPDATA, "AI-Memory-Hub");
if (
  process.env.AIMH_PRIMARY !== "laptop" &&
  existsSync(join(home, "primary", "merged")) &&
  existsSync(join(home, "primary", "profile.json"))
)
  process.env.AIMH_PRIMARY = "1";
export const dir = join(
  process.env.LOCALAPPDATA,
  "AI-Memory-Hub",
  process.env.AIMH_PRIMARY === "1" ? "primary" : "",
);
export async function client(data) {
  const secret = readFileSync(join(dir, "client"), "utf8").trim();
  const r = await fetch("http://127.0.0.1:47830/hub/action", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + secret,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(18000),
    redirect: "error",
  });
  const v = await r.json();
  if (!r.ok) throw Error(v.error);
  return v;
}
