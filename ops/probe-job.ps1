# The only handle to this job belongs to the wrapper. Even a forced stop of
# the wrapper closes it, including when a CLI leaves a grandchild running.
$ErrorActionPreference = 'Stop'
trap { exit 125 }
$ownerProcess = [Diagnostics.Process]::GetProcessById([int]$env:HUB_PROBE_PARENT)
$env:HUB_PROBE_PARENT = $null
$env:HUB_PROBE_WRAPPER = $null
$env:PSModulePath = Join-Path $PSHOME 'Modules'
Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Threading.Tasks;
using System.Runtime.InteropServices;
public static class ProbeJob {
    // Forward every RPC immediately, even when the sender keeps stdin open.
    public static Task Pump(Stream from, Stream to) {
        return Task.Factory.StartNew(delegate {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = from.Read(buffer, 0, buffer.Length)) > 0) {
                to.Write(buffer, 0, count);
                to.Flush();
            }
        }, TaskCreationOptions.LongRunning);
    }
    [DllImport("kernel32.dll")] static extern IntPtr CreateJobObject(IntPtr a, IntPtr n);
    [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr j, int c, byte[] b, int n);
    [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr j, IntPtr p);
    public static void Join() {
        IntPtr job = CreateJobObject(IntPtr.Zero, IntPtr.Zero);
        byte[] limits = new byte[IntPtr.Size == 8 ? 144 : 112];
        BitConverter.GetBytes(0x2000).CopyTo(limits, 16); // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        if (job == IntPtr.Zero || !SetInformationJobObject(job, 9, limits, limits.Length)
            || !AssignProcessToJobObject(job, new IntPtr(-1))) throw new Exception("job");
    }
}
'@
try { [ProbeJob]::Join() } catch { exit 125 }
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
$inbound = [ProbeJob]::Pump([Console]::OpenStandardInput(), $child.StandardInput.BaseStream)
$outbound = [ProbeJob]::Pump($child.StandardOutput.BaseStream, [Console]::OpenStandardOutput())
$errorsOut = [ProbeJob]::Pump($child.StandardError.BaseStream, [Console]::OpenStandardError())
while (-not $child.WaitForExit(50)) {
    if ($ownerProcess.HasExited) { exit 125 }
    if ($inbound -and $inbound.IsCompleted) {
        $child.StandardInput.Close()
        $inbound = $null
    }
}
if (-not $outbound.Wait(2000) -or -not $errorsOut.Wait(2000)) { exit 124 }
if ($child.ExitCode -in 124,125) { exit 1 }
exit $child.ExitCode
