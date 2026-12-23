// The mark of a release of Hub Windows. `key` goes into the package: when it
// was packed and who signs. `sign` is what the website tells about the package.
// The VPS key signs, and it is never on the VPS.
// node ops/web/release.mjs key|sign <folder>
import { createPrivateKey, createPublicKey, sign } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { genuine, seal, sha } from "../../agent/update.mjs";
import { credentials } from "../../agent/vps.mjs";

const [what, folder] = process.argv.slice(2), card = ".local/windows-release.json", web = ".local/enterprise/public/";
const secret = createPrivateKey(credentials(folder).key.getPrivatePEM());
if (what === "key") {
  // A fresh clone has no such folder yet.
  mkdirSync(".local", { recursive: true });
  writeFileSync(card, JSON.stringify({ at: Date.now(), key: createPublicKey(secret).export({ type: "spki", format: "pem" }) }));
} else if (what === "sign") {
  const { at, key } = JSON.parse(readFileSync(card, "utf8")), data = readFileSync(web + "Finora-Windows.zip");
  const r = { at, size: data.length, hash: sha(data) };
  r.sign = sign(secret.asymmetricKeyType === "rsa" ? "sha512" : null, seal(r), secret).toString("base64");
  if (!genuine(r, key)) throw Error("The signature does not fit the package");
  writeFileSync(web + "Finora-Windows.json", JSON.stringify(r));
} else throw Error("key or sign");
