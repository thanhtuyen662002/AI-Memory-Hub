// Start the Windows worker without a window. Problems stay readable in this one.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

function stop(text) {
  console.error(text);
  process.exit(1);
}
if (Number(process.versions.node.split(".")[0]) < 24)
  stop(
    "Hub Windows cần Node.js 24 trở lên, máy này đang dùng bản " +
      process.versions.node +
      ". Tải bản mới tại https://nodejs.org rồi mở lại tệp này.",
  );
console.log("Đang mở Hub Windows…");
const child = spawn(
  process.execPath,
  [fileURLToPath(new URL("./finora.mjs", import.meta.url)), "--hidden"],
  {
    detached: true,
    windowsHide: true,
    stdio: ["ignore", "ignore", "ignore", "ipc"],
  },
);
const failed = () =>
  stop("Chưa mở được Hub Windows. Tải lại Hub Windows từ trang web và cài lại rồi thử lại.");
child.once("error", failed);
child.once("exit", (code) => (code ? failed() : process.exit(0)));
// A worker that failed also disconnects. Give its exit code time to arrive.
child.once("disconnect", () => setTimeout(() => process.exit(0), 500));
child.unref();
