// The page of a Hub that runs on this PC. The website mounts <App> itself.
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import { Accounts } from "./accounts";
import { Home } from "./home";
import { App } from "./main";

createRoot(document.getElementById("root")!).render(<Accounts>{(me) => <App me={me} home={Home} />}</Accounts>);
