import { createRoot } from "react-dom/client";
import "../../../enterprise/fonts.css";
import { connectRoom } from "../../../src/transport";
import { App } from "../../../src/main";
import { answer, state } from "./data.js";

window.hub = state;
connectRoom(answer, true);
const me = {
  email: "chu@finora.test",
  team: "Finora",
  out: { label: "Đăng xuất", run() {} },
  parts: [],
};
createRoot(document.getElementById("root")).render(<App me={me} />);
