// The two Windows programs this website hands out.
import { download } from "./hub";
import { remote } from "./transport";

// The build writes in the checksum of the sign-in helper it ships, or nothing.
export const helperHash: string = import.meta.env.VITE_CODEX_SHA256 || "";
export const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
export const sha256 = async (data: BufferSource) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", data)));

// The Hub for Windows, or the small program that helps to sign in to ChatGPT.
export async function downloadWindows(helper = false) {
  const file: Blob = await remote(helper ? "codexInstaller" : "windowsInstaller");
  // The helper is not signed, so never save one that differs from this release.
  if (helper && (await sha256(await file.arrayBuffer())) !== helperHash)
    throw Error("Tệp không khớp bản phát hành. Hãy tải lại trang rồi thử lại.");
  download(helper ? "Finora-Codex.exe" : "Cai-Hub-Windows.exe", file);
}
