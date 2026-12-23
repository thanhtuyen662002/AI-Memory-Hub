# The only handle to this job belongs to the wrapper. Even a forced stop of
# the wrapper closes it, including when a CLI leaves a grandchild running.
$ErrorActionPreference = 'Stop'
trap { exit 125 }
$ownerProcess = [Diagnostics.Process]::GetProcessById([int]$env:HUB_PROBE_PARENT)
$env:HUB_PROBE_PARENT = $null
$env:HUB_PROBE_WRAPPER = $null
$env:PSModulePath = Join-Path $PSHOME 'Modules'

# Windows PowerShell 5.1 compiles Add-Type through a legacy ANSI response
# file. Bind just the three job functions in memory, without a compiler.
$assemblyName = New-Object Reflection.AssemblyName('HubProbeJob')
$assembly = [AppDomain]::CurrentDomain.DefineDynamicAssembly($assemblyName, 'Run')
$builder = $assembly.DefineDynamicModule('Job').DefineType('JobApi', 'Public')
function Add-JobFunction([string]$name, [Type]$result, [Type[]]$parameters) {
    $method = $builder.DefinePInvokeMethod($name, 'kernel32.dll', 'Public,Static,PinvokeImpl',
        'Standard', $result, $parameters, 'Winapi', 'Unicode')
    $method.SetImplementationFlags('PreserveSig')
}
Add-JobFunction 'CreateJobObjectW' ([IntPtr]) @([IntPtr], [IntPtr])
Add-JobFunction 'SetInformationJobObject' ([bool]) @([IntPtr], [int], [byte[]], [int])
Add-JobFunction 'AssignProcessToJobObject' ([bool]) @([IntPtr], [IntPtr])
$api = $builder.CreateType()
$job = $api::CreateJobObjectW([IntPtr]::Zero, [IntPtr]::Zero)
if ($job -eq [IntPtr]::Zero) { exit 125 }
$size = if ([IntPtr]::Size -eq 8) { 144 } else { 112 }
$limits = [byte[]]::new($size)
[BitConverter]::GetBytes(0x2000).CopyTo($limits, 16) # KILL_ON_JOB_CLOSE
if (-not $api::SetInformationJobObject($job, 9, $limits, $size)) { exit 125 }
if (-not $api::AssignProcessToJobObject($job, [IntPtr]::new(-1))) { exit 125 }

function Start-ProbePump($from, $to) {
    $worker = [PowerShell]::Create()
    $null = $worker.AddScript({
        param($source, $target)
        $ErrorActionPreference = 'Stop'
        $bytes = [byte[]]::new(8192)
        while (($count = $source.Read($bytes, 0, $bytes.Length)) -gt 0) {
            $target.Write($bytes, 0, $count)
            $target.Flush()
        }
    }).AddArgument($from).AddArgument($to)
    return @{ Worker = $worker; Pending = $worker.BeginInvoke() }
}

$child = New-Object System.Diagnostics.Process
$child.StartInfo.UseShellExecute = $false
$child.StartInfo.CreateNoWindow = $true
$child.StartInfo.FileName = $env:HUB_PROBE_PROGRAM
$child.StartInfo.Arguments = $env:HUB_PROBE_ARGS
$env:HUB_PROBE_PROGRAM = $null
$env:HUB_PROBE_ARGS = $null
$child.StartInfo.RedirectStandardInput = $true
$child.StartInfo.RedirectStandardOutput = $true
$child.StartInfo.RedirectStandardError = $true
if ($ownerProcess.HasExited) { exit 125 }
try { if (-not $child.Start()) { exit 125 } } catch { exit 125 }
$inbound = Start-ProbePump ([Console]::OpenStandardInput()) $child.StandardInput.BaseStream
$outbound = Start-ProbePump $child.StandardOutput.BaseStream ([Console]::OpenStandardOutput())
$errorsOut = Start-ProbePump $child.StandardError.BaseStream ([Console]::OpenStandardError())
while (-not $child.WaitForExit(50)) {
    if ($ownerProcess.HasExited) { exit 125 }
    if ($inbound -and $inbound.Pending.IsCompleted) {
        $child.StandardInput.Close()
        $inbound = $null
    }
}
foreach ($stream in $outbound, $errorsOut) {
    if (-not $stream.Pending.AsyncWaitHandle.WaitOne(2000)) { exit 124 }
    $null = $stream.Worker.EndInvoke($stream.Pending)
}
if ($child.ExitCode -in 124,125) { exit 1 }
exit $child.ExitCode
