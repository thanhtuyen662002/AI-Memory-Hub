import { useCallback, useEffect, useState, type ComponentType } from "react";
import "./theme.css";
import "./ui.css";
import "./room.css";
import "./settings.css";
import { hosted } from "./transport";
import type { Me } from "./hub";
import { Room } from "./room";
import { useRoom, type Room as State } from "./room-state";
import { MemoryPage } from "./memory-page";
import { Settings } from "./settings";
import { Guard, Overlays } from "./ui";

// Saved links to screens that no longer exist still land somewhere useful.
const moved: [RegExp, string][] = [
  [/^#(server|hybrid\/infra)$/, "#settings/server"],
  [/^#hybrid\/files$/, "#settings/sync"],
  [/^#hybrid\/accounts/, "#settings/accounts"],
  [/^#hybrid(\/.*)?$/, "#settings"],
  [/^#sources$/, hosted ? "#settings/import" : "#settings/sources"],
  [/^#(tree|knowledge)$/, "#work"],
  [/^#(overview|simulate)(\/.*)?$/, "#work"],
];
type Page = ComponentType<{ room: State; me?: Me; go: (hash: string) => void }>;
function current() {
  const hash = location.hash;
  const rule = moved.find(([from]) => from.test(hash));
  const next = rule ? hash.replace(...rule) : hash;
  if (next !== hash) history.replaceState(null, "", next);
  return next;
}
// `home`: the start page of the Windows program. The website starts in the room.
import {useWorkAlerts} from "./workload";
export function App({ me, home: Home }: { me?: Me; home?: Page }) {
  const [memory] = useState(() => /^#(tree|knowledge)$/.test(location.hash));
  // Settings lie over a page, which stays as it is below them.
  const [at, set] = useState(() => ({ route: current(), below: current() }));
  const navigate = useCallback(
    (route: string) => set((old) => ({ route, below: route.startsWith("#settings") ? old.below : route })),
    [],
  );
  const room = useRoom();
  useWorkAlerts(room);
  useEffect(() => {
    const change = () => navigate(current());
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, [navigate]);
  // The back button closes settings and returns to the start page. It does not leave the Hub.
  const go = useCallback(
    (hash: string) => {
      const from = location.hash,
        over = hash.startsWith("#settings");
      if (over ? !from.startsWith("#settings") : from === "#home" && hash !== from) history.pushState(over ? { over } : null, "", hash);
      else history.replaceState(history.state, "", hash);
      navigate(hash);
    },
    [navigate],
  );
  // The website only shows the memory. Until the first answer nothing says which one it is.
  const memoryOnly = hosted && (!room.data || !!room.data.memoryOnly);
  const start = Home && at.below === "#home";
  const close = useCallback(() => {
    if (history.state?.over) history.back();
    else go(start ? "#home" : "#work" + (room.task && "/" + room.task));
  }, [go, start, room.task]);
  return (
    <>
      <Guard key={start ? "home" : memoryOnly ? "memory" : "room"}>
        {start ? <Home room={room} me={me} go={go} /> : memoryOnly ? <MemoryPage room={room} me={me} go={go} /> : <Room room={room} me={me} go={go} memory={memory} />}
      </Guard>
      {at.route.startsWith("#settings") && (!hosted || room.data) && (
        <Settings
          at={at.route.slice(10)}
          go={(at) => go("#settings" + (at && "/" + at))}
          close={close}
          room={room}
          me={me}
        />
      )}
      <Overlays />
    </>
  );
}
