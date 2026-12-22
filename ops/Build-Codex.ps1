# Reproducible single-file Windows build. Nothing is installed system-wide.
$ErrorActionPreference = "Stop"
$version = "go1.27.5"
$hash = "d32fac0b088b92c35df5c230fd5e8a71f3b68c5196c5c53dd349cbcb989e1847"
$root = Split-Path $PSScriptRoot
$local = Join-Path $root ".local"
$null = New-Item -ItemType Directory -Path $local -Force
$sdk = Join-Path $local $version
$go = Join-Path $sdk "go\bin\go.exe"
if (!(Test-Path -LiteralPath $go)) {
    $zip = Join-Path $local "$version.windows-amd64.zip"
    if (!(Test-Path -LiteralPath $zip)) {
        Invoke-WebRequest -Uri "https://dl.google.com/go/$version.windows-amd64.zip" -OutFile $zip
    }
    if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $hash) {throw "Go SDK hash mismatch"}
    [IO.Compression.ZipFile]::ExtractToDirectory($zip,$sdk)
}
$target = Join-Path $local "Finora-Codex.exe"
$buildEnv = @{GOENV="off"; GOTOOLCHAIN="local"; GOWORK="off"; GOFLAGS=""; GOARCH="amd64"; GOOS="windows"; CGO_ENABLED="0"; GOPROXY="off"; GOROOT=(Join-Path $sdk "go")}
$previous = @{}
Push-Location (Join-Path $root "windows\codex")
try {
    foreach ($k in $buildEnv.Keys) {
        $previous[$k] = [Environment]::GetEnvironmentVariable($k)
        [Environment]::SetEnvironmentVariable($k,$buildEnv[$k])
    }
    & $go test -count=1 -trimpath .
    if ($LASTEXITCODE) {throw "Codex helper tests failed"}
    & $go build -trimpath -buildvcs=false -ldflags="-H=windowsgui -s -w -buildid=" -o $target .
    if ($LASTEXITCODE) {throw "Codex helper build failed"}
    Get-FileHash -LiteralPath $target -Algorithm SHA256
} finally {
    foreach ($k in $previous.Keys) { [Environment]::SetEnvironmentVariable($k,$previous[$k]) }
    Pop-Location
}
