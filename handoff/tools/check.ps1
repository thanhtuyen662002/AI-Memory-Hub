# pwsh -NoProfile -File handoff/tools/check.ps1
# Types, both builds, and all unit tests in four groups at the same time (about a minute).
$ErrorActionPreference = 'Stop'
$root = Split-Path (Split-Path $PSScriptRoot)
Set-Location $root
$logs = Join-Path $root '.local/check'; New-Item -ItemType Directory -Force $logs | Out-Null
$files = @(Get-ChildItem tests/*.test.mjs | Sort-Object Length -Descending | ForEach-Object { "tests/$($_.Name)" })
$jobs = @()
$jobs += Start-ThreadJob { Set-Location $using:root; node node_modules/typescript/bin/tsc --noEmit *> "$using:logs/types.txt"; "types $LASTEXITCODE" }
$jobs += Start-ThreadJob { Set-Location $using:root; node node_modules/vite/bin/vite.js build *> "$using:logs/dist.txt"; "local page $LASTEXITCODE" }
$jobs += Start-ThreadJob { Set-Location $using:root; $env:HUB_OUT = '.local/peek'; node enterprise/build.mjs *> "$using:logs/web.txt"; "website $LASTEXITCODE" }
foreach ($g in 0..3) {
  $part = @(for ($i = $g; $i -lt $files.Count; $i += 4) { $files[$i] })
  $jobs += Start-ThreadJob { Set-Location $using:root; node --test @using:part *> "$using:logs/unit$using:g.txt"; "unit group $using:g $LASTEXITCODE" }
}
$jobs | Wait-Job -Timeout 240 | Receive-Job
Get-ChildItem "$logs/unit*.txt" | Select-String -Pattern '^ℹ (pass|fail) |^✖ ' | ForEach-Object { "$($_.Filename): $($_.Line)" } | Select-Object -Unique
