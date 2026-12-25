param([Parameter(Mandatory)][string]$Folder,[string]$AdminEmail)
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path (Split-Path $PSScriptRoot))
try {
  npm.cmd run build
  if ($LASTEXITCODE -ne 0) { throw 'Hub build failed' }
  node ops/web/release.mjs key $Folder
  if ($LASTEXITCODE -ne 0) { throw 'Release card failed' }
  & .\ops\Package-Windows.ps1 -Release .local\windows-release.json
  & .\ops\Build-Codex.ps1
  & .\ops\Build-Setup.ps1
  node ops/pack-search.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Search package failed' }
  npm.cmd run build:web
  if ($LASTEXITCODE -ne 0) { throw 'Web build failed' }
  Copy-Item -LiteralPath .local\AI-Memory-Hub-Windows.zip -Destination .local\enterprise\public\Finora-Windows.zip
  Copy-Item -LiteralPath .local\Cai-Hub-Windows.exe -Destination .local\enterprise\public\Cai-Hub-Windows.exe
  Copy-Item -LiteralPath .local\Hub-Tim-Y.zip -Destination .local\enterprise\public\Hub-Tim-Y.zip
  node ops/web/release.mjs sign $Folder
  if ($LASTEXITCODE -ne 0) { throw 'Release signature failed' }
  $seed = ''
  if ($AdminEmail) {
    $file = Join-Path (Resolve-Path .local) 'first-admin.dpapi'
    if (Test-Path -LiteralPath $file) {
      $ticket = [Net.NetworkCredential]::new('', ((Get-Content -LiteralPath $file -Raw) | ConvertTo-SecureString)).Password
    } else {
      $ticket = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32)).ToLowerInvariant()
      ConvertFrom-SecureString (ConvertTo-SecureString $ticket -AsPlainText -Force) | Set-Content -LiteralPath $file -Encoding ascii -NoNewline
    }
    $digest = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::ASCII.GetBytes($ticket))).ToLowerInvariant()
    $seed = @{email=$AdminEmail;digest=$digest} | ConvertTo-Json -Compress
  }
  $seed | node ops/web/deploy.mjs $Folder
  if ($LASTEXITCODE -ne 0) { throw 'Web deployment failed' }
} finally { Pop-Location }
