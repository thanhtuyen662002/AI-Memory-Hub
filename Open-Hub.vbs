Option Explicit
Dim sh, fs, code, profile, choice, env
Set sh = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
sh.CurrentDirectory = fs.GetParentFolderName(WScript.ScriptFullName)
Set env = sh.Environment("Process")
env("AIMH_PRIMARY") = "0"
If WScript.Arguments.Count = 1 Then env("AIMH_VPS_FOLDER") = WScript.Arguments(0)
profile = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\AI-Memory-Hub\profile.json"
If fs.FileExists(sh.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\AI-Memory-Hub\primary\merged") Then
  env("AIMH_PRIMARY") = "1"
ElseIf fs.FileExists(profile) And fs.FileExists(sh.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\AI-Memory-Hub\primary\profile.json") Then
  If InStr(fs.OpenTextFile(profile, 1).ReadAll, """direct"":""separate""") > 0 Then
    choice = MsgBox("Yes = Mo kho rieng laptop" & vbCrLf & "No = Ghep hoac mo kho chinh" & vbCrLf & "Cancel = Huy", 35, "Memory Hub")
    If choice = 2 Then WScript.Quit
    If choice = 7 Then env("AIMH_PRIMARY") = "1"
  End If
End If
On Error Resume Next
code = sh.Run("node.exe agent/open.mjs", 0, True)
If code = 2 Then
  MsgBox "Cong 47830 dang duoc dung. De doi kho, hay khoi dong lai Windows va chon kho can mo.", 48, "Memory Hub"
  WScript.Quit
End If
If Err.Number <> 0 Or code <> 0 Then MsgBox "Memory Hub chua san sang. Kiem tra Node.js 24, ho so may va cong 47830.", 48, "Memory Hub"
