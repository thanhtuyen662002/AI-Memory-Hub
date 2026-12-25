# Gives a program its icon, its name in the Task Manager and its manifest: no
# administrator, sharp on every screen, and the controls of today's Windows.
param([Parameter(Mandatory)][string]$Exe, [Parameter(Mandatory)][string]$Name, [string]$Icon = "$PSScriptRoot\..\windows\hub.ico")
$ErrorActionPreference = 'Stop'
if (!('HubResource' -as [type])) {
  Add-Type -TypeDefinition @'
using System; using System.IO; using System.Text; using System.Runtime.InteropServices; using System.ComponentModel;
public static class HubResource {
  [DllImport("kernel32", CharSet=CharSet.Unicode, SetLastError=true)] static extern IntPtr BeginUpdateResource(string file, bool clean);
  [DllImport("kernel32", SetLastError=true)] static extern bool UpdateResource(IntPtr h, IntPtr type, IntPtr name, ushort lang, byte[] data, int size);
  [DllImport("kernel32", SetLastError=true)] static extern bool EndUpdateResource(IntPtr h, bool discard);
  static void Put(IntPtr h, int type, int name, byte[] data) { if (!UpdateResource(h, (IntPtr)type, (IntPtr)name, 1033, data, data.Length)) throw new Win32Exception(); }
  // A block of the version: length, value length, kind, key, value, children.
  static byte[] Block(string key, byte[] value, int valueLength, bool text, params byte[][] children) {
    var m = new MemoryStream(); var w = new BinaryWriter(m);
    Action pad = () => { while (m.Length % 4 != 0) w.Write((byte)0); };
    w.Write((ushort)0); w.Write((ushort)valueLength); w.Write((ushort)(text ? 1 : 0)); w.Write(Encoding.Unicode.GetBytes(key + "\0")); pad();
    w.Write(value);
    foreach (var c in children) { pad(); w.Write(c); }
    w.Flush(); var b = m.ToArray(); BitConverter.GetBytes((ushort)b.Length).CopyTo(b, 0); return b;
  }
  static byte[] Text(string key, string value) { return Block(key, Encoding.Unicode.GetBytes(value + "\0"), value.Length + 1, true); }
  public static void Dress(string exe, byte[] ico, string name, string manifest) {
    var h = BeginUpdateResource(exe, false); if (h == IntPtr.Zero) throw new Win32Exception();
    int n = BitConverter.ToUInt16(ico, 4); var group = new MemoryStream(); var g = new BinaryWriter(group); g.Write(ico, 0, 6);
    for (int i = 0; i < n; i++) {
      int o = 6 + 16 * i, size = BitConverter.ToInt32(ico, o + 8), at = BitConverter.ToInt32(ico, o + 12);
      var one = new byte[size]; Array.Copy(ico, at, one, 0, size); Put(h, 3, i + 1, one);
      g.Write(ico, o, 12); g.Write((ushort)(i + 1));
    }
    g.Flush(); Put(h, 14, 1, group.ToArray());
    var fixedInfo = new byte[52]; new uint[] { 0xFEEF04BD, 0x10000, 0x20000, 0, 0x20000, 0, 0x3f, 0, 0x40004, 1, 0, 0, 0 }.CopyTo(MemoryMarshal.Cast<byte, uint>(fixedInfo));
    var strings = Block("StringFileInfo", new byte[0], 0, true, Block("040904B0", new byte[0], 0, true,
      Text("CompanyName", "AI Memory Hub"), Text("FileDescription", name), Text("ProductName", "Hub Windows"), Text("FileVersion", "2.0.0"), Text("ProductVersion", "2.0.0")));
    var lang = Block("VarFileInfo", new byte[0], 0, true, Block("Translation", new byte[] { 9, 4, 0xB0, 4 }, 4, false));
    Put(h, 16, 1, Block("VS_VERSION_INFO", fixedInfo, 52, false, strings, lang));
    Put(h, 24, 1, Encoding.UTF8.GetBytes(manifest));
    if (!EndUpdateResource(h, false)) throw new Win32Exception();
  }
}
'@
}
$manifest = @'
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0">
 <dependency><dependentAssembly><assemblyIdentity type="win32" name="Microsoft.Windows.Common-Controls" version="6.0.0.0" processorArchitecture="*" publicKeyToken="6595b64144ccf1df" language="*"/></dependentAssembly></dependency>
 <trustInfo xmlns="urn:schemas-microsoft-com:asm.v3"><security><requestedPrivileges><requestedExecutionLevel level="asInvoker" uiAccess="false"/></requestedPrivileges></security></trustInfo>
 <compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1"><application><supportedOS Id="{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}"/></application></compatibility>
 <application xmlns="urn:schemas-microsoft-com:asm.v3"><windowsSettings><dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">true</dpiAware></windowsSettings></application>
</assembly>
'@
[HubResource]::Dress((Resolve-Path -LiteralPath $Exe).ProviderPath, [IO.File]::ReadAllBytes((Resolve-Path -LiteralPath $Icon)), $Name, $manifest)
