import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";

// Only return the path selected in Windows. Never load a key in the browser.
export async function choosePath(kind) {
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
    "$w=[Windows.Forms.Form]::new();$w.TopMost=$true",
    "try{if($d.ShowDialog($w) -eq 'OK'){[Console]::Write($d." +
      (folder ? "SelectedPath" : "FileName") +
      ")}}finally{$d.Dispose();$w.Dispose()}",
  ].join(";");
  const { stdout } = await promisify(execFile)(
    ps,
    ["-NoProfile", "-STA", "-Command", script],
    { timeout: 180000, windowsHide: true, encoding: "utf8" },
  );
  return stdout.trim();
}
