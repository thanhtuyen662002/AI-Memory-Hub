param([string]$Sources="",[switch]$SelfTest)
$ErrorActionPreference="Stop"
$env:PSModulePath=Join-Path $PSHOME "Modules"
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class HubWindow { [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); }'
if ($SelfTest -or !$Sources) {Write-Output '{}';exit}
$hwnd=[HubWindow]::GetForegroundWindow()
$proc=Get-Process -Name ChatGPT,Claude -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -eq $hwnd -and $hwnd -ne [IntPtr]::Zero } | Select-Object -First 1
if(!$proc){Write-Output '{}'; exit}
$id=if($proc.ProcessName -eq 'Claude'){'claude'}else{'openai'}
if($id -notin $Sources.Split(',')){Write-Output '{}';exit}
$exe=$proc.Path
$publisher=if($id -eq 'claude'){'Anthropic'}else{'OpenAI'}
$store=$exe.StartsWith("$env:ProgramFiles\WindowsApps\",[StringComparison]::OrdinalIgnoreCase) -and (Split-Path -Leaf $exe) -in 'Claude.exe','ChatGPT.exe' -and $exe -match "\\$publisher[.][^\\]+\\"
if(!$store){
 $signature=Get-AuthenticodeSignature -LiteralPath $exe
 if($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch "(?i)(CN|O)=$publisher\b"){Write-Output '{}';exit}
}
$root=[System.Windows.Automation.AutomationElement]::FromHandle($hwnd)
$tree=[System.Windows.Automation.TreeScope]::Descendants
$cls=[System.Windows.Automation.AutomationElement]::ControlTypeProperty
$doc=$root.FindFirst($tree,([System.Windows.Automation.PropertyCondition]::new($cls,[System.Windows.Automation.ControlType]::Document)))
$parts=New-Object 'System.Collections.Generic.List[string]'
if($doc -and !$doc.Current.IsPassword){
 $walk=[System.Windows.Automation.TreeWalker]::ControlViewWalker
 $script:seen=0
 function Read-ChatNode($elem,$depth){
  if($depth -gt 38 -or $script:seen++ -gt 7000){throw "Too many nodes"}
  $info=$elem.Current
  $type=$info.ControlType.ProgrammaticName
  if($info.IsPassword -or $type -in 'ControlType.Edit','ControlType.Button','ControlType.Menu','ControlType.MenuBar','ControlType.ToolBar','ControlType.Tab','ControlType.Tree','ControlType.ComboBox','ControlType.Document'){return}
  if($type -eq 'ControlType.Text' -and $info.Name){$parts.Add($info.Name);return}
  $child=$walk.GetFirstChild($elem)
  while($child){Read-ChatNode $child ($depth+1);$child=$walk.GetNextSibling($child)}
 }
 $child=$walk.GetFirstChild($doc)
 while($child){Read-ChatNode $child 1;$child=$walk.GetNextSibling($child)}
}
if($hwnd -ne [HubWindow]::GetForegroundWindow()){Write-Output '{}';exit}
@{source=$id;window=$root.Current.Name;parts=$parts.ToArray()}|ConvertTo-Json -Depth 4 -Compress
