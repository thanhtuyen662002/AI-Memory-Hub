import { Work } from "./work";
import { hosted } from "./transport";
import { readStatus } from "./infra";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "./style.css";
import "./layout.css";
import { Accounts } from "./accounts";
import "./cli.css";
import "./hybrid.css";
import "./panes.css";

// Saved links to the former header pages still land somewhere useful.
function current() {
  const hash = location.hash;
  const next =
    hash === "#server"
      ? "#hybrid/infra"
      : /^#(overview|simulate)(\/|$)/.test(hash)
        ? "#work"
        : hash;
  if (next !== hash) history.replaceState(null, "", next);
  return next;
}
export function App() {
  const [route, navigate] = useState(current),
    [link, mark] = useState<"wait" | "on" | "off">("wait");
  const asking = useRef(false);
  useEffect(() => {
    const change = () => navigate(current());
    const check = async () => {
      if (asking.current) return;
      asking.current = true;
      try {
        await readStatus();
        mark("on");
      } catch {
        mark("off");
      } finally {
        asking.current = false;
      }
    };
    addEventListener("hashchange", change);
    void check();
    const timer = setInterval(() => {
      if (!document.hidden) void check();
    }, 30000);
    return () => {
      removeEventListener("hashchange", change);
      clearInterval(timer);
    };
  }, []);
  return (
    <>
      <header>
        <div className="wrap top">
          <div className="brand">
            <img src="/hub.svg" alt="" />
            Memory Hub
          </div>
          <span className={"signal " + (link === "off" ? "offline" : "")}>
            <i />
            {link === "off"
              ? "Mất kết nối"
              : link === "on"
                ? "Đã kết nối VPS"
                : "Đang kết nối"}
          </span>
        </div>
      </header>
      <Work
        route={route}
        replace={(hash) => {
          history.replaceState(null, "", hash);
          navigate(hash);
        }}
      />
    </>
  );
}
if (!hosted)
  createRoot(document.getElementById("root")!).render(
    <Accounts>
      <App />
    </Accounts>,
  );
