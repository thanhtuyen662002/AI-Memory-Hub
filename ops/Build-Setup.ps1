# One file that installs Hub Windows: the package of Package-Windows.ps1, Node.js
# and the program that opens it. Run Build-Codex.ps1 first, it fetches the Go SDK.
param([string]$Out = "$PSScriptRoot\..\.local\Cai-Hub-Windows.exe", [string]$Zip = "$PSScriptRoot\..\.local\AI-Memory-Hub-Windows.zip")
$ErrorActionPreference = 'Stop'
$nodeVersion = 'v24.22.1'
# win-x64/node.exe in https://nodejs.org/dist/v24.22.1/SHASUMS256.txt
$nodeHash = 'd702daa815eabbff763c7d3808e235cf031cf2ca70211b56847bc72f51e240e5'
$root = Split-Path $PSScriptRoot
$local = Join-Path $root '.local'
$exe = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Out)
$go = Join-Path $local 'go1.27.5\go\bin\go.exe'
if (!(Test-Path -LiteralPath $go)) { throw 'Run ops\Build-Codex.ps1 first' }
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem

# A folder per build, so two builds never mix.
$work = Join-Path ([IO.Path]::GetTempPath()) ('hub-setup-' + [guid]::NewGuid())
$null = New-Item -ItemType Directory -Path $work
try {
  $nodeZip = Join-Path $local "node-$nodeVersion-hub.zip"
  if (!(Test-Path -LiteralPath $nodeZip)) {
    $node = (Get-Command node.exe).Source
    # The command can be a link of a version manager.
    $node = & $node -p 'require("fs").realpathSync(process.execPath)'
    if ((Get-FileHash -LiteralPath $node -Algorithm SHA256).Hash -ne $nodeHash) { throw "Install Node.js $nodeVersion (x64) from nodejs.org to build this" }
    $from = Split-Path $node
    $level = [IO.Compression.CompressionLevel]::SmallestSize
    $partial = Join-Path $work 'node.zip'
    $archive = [IO.Compression.ZipFile]::Open($partial, 'Create')
    try {
      $add = { param($file, $name) $null = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file, $name, $level) }
      & $add $node 'node.exe'
      & $add (Join-Path $from 'LICENSE') 'LICENSE'
      # The Hub installs the AI programs with npm. Its manuals are not needed.
      $npm = Join-Path $from 'node_modules\npm'
      foreach ($f in Get-ChildItem -LiteralPath $npm -Recurse -File) {
        $name = $f.FullName.Substring($npm.Length + 1).Replace('\', '/')
        if ($name -notmatch '^(?:docs|man)/') { & $add $f.FullName "node_modules/npm/$name" }
      }
    } finally { $archive.Dispose() }
    Move-Item -LiteralPath $partial -Destination $nodeZip
  }
  Copy-Item -Path (Join-Path $root 'windows\hub\*') -Destination $work -Recurse
  $parts = Join-Path $work 'setup\parts'
  $null = New-Item -ItemType Directory -Path $parts -Force
  Copy-Item -LiteralPath $Zip -Destination (Join-Path $parts 'hub.zip')
  Copy-Item -LiteralPath $nodeZip -Destination (Join-Path $parts 'node.zip')
  $buildEnv = @{GOENV='off'; GOTOOLCHAIN='local'; GOWORK='off'; GOFLAGS=''; GOARCH='amd64'; GOOS='windows'; CGO_ENABLED='0'; GOPROXY='off'; GOROOT=(Join-Path $local 'go1.27.5\go')}
  $previous = @{}
  Push-Location $work
  try {
    foreach ($k in $buildEnv.Keys) {
      $previous[$k] = [Environment]::GetEnvironmentVariable($k)
      [Environment]::SetEnvironmentVariable($k, $buildEnv[$k])
    }
    $flags = '-H=windowsgui -s -w -buildid='
    $open = Join-Path $parts 'open.exe'
    & $go build -trimpath -buildvcs=false "-ldflags=$flags" -o $open ./open
    if ($LASTEXITCODE) { throw 'Hub Windows build failed' }
    & (Join-Path $PSScriptRoot 'Dress-Exe.ps1') -Exe $open -Name 'Hub Windows'
    & $go vet ./...
    if ($LASTEXITCODE) { throw 'Setup check failed' }
    & $go test -count=1 -trimpath ./...
    if ($LASTEXITCODE) { throw 'Setup tests failed' }
    $built = Join-Path $work 'setup.exe'
    & $go build -trimpath -buildvcs=false "-ldflags=$flags" -o $built ./setup
    if ($LASTEXITCODE) { throw 'Setup build failed' }
    & (Join-Path $PSScriptRoot 'Dress-Exe.ps1') -Exe $built -Name 'Cài Hub Windows'
  } finally {
    foreach ($k in $previous.Keys) { [Environment]::SetEnvironmentVariable($k, $previous[$k]) }
    Pop-Location
  }
  $null = New-Item -ItemType Directory -Force -Path (Split-Path $exe)
  Move-Item -LiteralPath $built -Destination $exe -Force
  Get-FileHash -LiteralPath $exe
} finally { Remove-Item -LiteralPath $work -Recurse -Force }
