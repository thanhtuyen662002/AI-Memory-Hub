import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";

// A dialog can end up lost behind other windows. Asking again replaces it.
let open;

// Only return the path selected in Windows. Never load a key in the browser.
export async function choosePath(kind) {
  open?.abort();
  const mine = (open = new AbortController());
  const ps = join(
    process.env.SystemRoot,
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  const folder = kind === "folder" || kind === "vps";
  const script = [
    "$env:PSModulePath=Join-Path $PSHOME 'Modules'",
    "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)",
    "Add-Type -AssemblyName System.Windows.Forms",
    folder
      ? "$d=[Windows.Forms.FolderBrowserDialog]::new();$d.Description='AI Memory Hub · Chọn thư mục " +
        (kind === "vps" ? "VPS" : "dự án") +
        "'"
      : "$d=[Windows.Forms.OpenFileDialog]::new();$d.Title='AI Memory Hub · Chọn khóa SSH riêng trên máy này';$d.CheckFileExists=$true",
    // Windows keeps a dialog above its owner only when the owner is on screen.
    "$w=[Windows.Forms.Form]::new();$w.TopMost=$true;$w.ShowInTaskbar=$false;$w.Opacity=0;$w.FormBorderStyle='None';$w.StartPosition='CenterScreen';$w.Show();$w.Activate()",
    "try{if($d.ShowDialog($w) -eq 'OK'){[Console]::Write($d." +
      (folder ? "SelectedPath" : "FileName") +
      ")}}finally{$d.Dispose();$w.Dispose()}",
  ].join(";");
  try {
    const { stdout } = await promisify(execFile)(
      ps,
      ["-NoProfile", "-STA", "-Command", script],
      {
        timeout: 180000,
        windowsHide: true,
        encoding: "utf8",
        signal: mine.signal,
      },
    );
    return stdout.trim();
  } catch {
    if (mine.signal.aborted) return "";
    throw Error(
      "Hộp chọn đã đóng mà chưa chọn thư mục. Bấm Chọn thư mục để mở lại hoặc dán đường dẫn vào ô.",
    );
  } finally {
    if (open === mine) open = undefined;
  }
}
