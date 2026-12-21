Option Explicit
Dim sh, fs, code
Set sh = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
sh.CurrentDirectory = fs.GetParentFolderName(WScript.ScriptFullName)
On Error Resume Next
code = sh.Run("node.exe agent/open.mjs", 0, True)
If Err.Number <> 0 Or code <> 0 Then MsgBox "Memory Hub chua san sang. Kiem tra Node.js 24, ho so may va cong 47830.", 48, "Memory Hub"
