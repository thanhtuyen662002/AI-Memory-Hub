import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
export function configureVaultSwitch(gate, dir, primary) {
  // What the button opens: the laptop's own data, or the data shared with the PC.
  gate.switchTo = primary ? "own" : "main";
  const destination = join(dir, primary ? ".." : "primary");
  gate.vaultState = () => {
    if (!existsSync(join(destination, "profile.json")))
      return primary ? "incomplete" : "unpaired";
    try {
      const next = JSON.parse(
        readFileSync(join(destination, "profile.json"), "utf8").replace(
          /^\uFEFF/,
          "",
        ),
      );
      if (
        !next.ip ||
        (!next.member && !next.key) ||
        ![
          "vault.key",
          "access",
          "oracle_hosts",
          ...(next.member ? ["link.key"] : []),
        ].every((n) => existsSync(join(destination, n)))
      )
        return "incomplete";
      return "ready";
    } catch {
      return "incomplete";
    }
  };
  if (!primary)
    gate.pairPrimary = async () => {
      const { first } = await import("./first.mjs");
      const { directSession } = await import("./direct.mjs");
      return first(
        destination,
        false,
        directSession(destination, undefined, undefined, true),
        true,
      );
    };
}
