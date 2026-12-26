param([string]$Metadata="$HOME\Downloads\Thong-tin-dang-nhap-VPS-Oracle.txt",[string]$Identity="$HOME\Downloads\ssh-key-2026-12-07.key")
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$info=Get-Content -Raw -LiteralPath $Metadata
$ip=[regex]::Match($info,'opc@(\d+\.\d+\.\d+\.\d+)').Groups[1].Value
$f=[regex]::Matches($info,'SHA256:[\w+/=]+')
if(!$ip -or $f.Count -ne 2){throw 'Invalid connection data'}
$dir=Join-Path $env:LOCALAPPDATA 'AI-Memory-Hub'
$kh=Join-Path $dir 'oracle_hosts'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$me=[System.Security.Principal.WindowsIdentity]::GetCurrent().Name
icacls.exe $dir /inheritance:r /grant:r "${me}:(OI)(CI)F" | Out-Null
if($LASTEXITCODE){throw 'Cannot secure profile'}
if(!((ssh-keygen -lf $Identity) -cmatch [regex]::Escape($f[1].Value))){throw 'Identity mismatch'}
$raw=ssh-keyscan -T 8 -t ed25519 $ip 2>$null
if(!$raw -or !(($raw | ssh-keygen -lf -) -cmatch [regex]::Escape($f[0].Value))){throw 'Host mismatch'}
$raw | Set-Content -Encoding ascii -LiteralPath $kh
$opts=@('-i',$Identity,'-o','BatchMode=yes','-o','ConnectTimeout=12','-o','IdentitiesOnly=yes','-o','HostKeyAlgorithms=ssh-ed25519','-o','StrictHostKeyChecking=yes','-o',"UserKnownHostsFile=$kh")
@{ip=$ip;key=$Identity} | ConvertTo-Json | Set-Content -Encoding UTF8 "$dir\profile.json"
if(!(Test-Path -LiteralPath "$dir\access")){
  node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))" | Set-Content -Encoding ascii "$dir\access"
}
npm.cmd run build
if($LASTEXITCODE){throw 'Build failed'}
$bundle=Join-Path $dir 'release.tar.gz'
tar.exe -czf $bundle dist server agent/runner.mjs agent/permissions.mjs agent/models.mjs agent/meter.mjs agent/cli.mjs agent/log.mjs agent/secrets.mjs agent/words.mjs agent/card.mjs agent/reader-tools.mjs agent/team-plan.mjs agent/draft-tools.mjs agent/peer-view.mjs agent/internal-tools.mjs agent/catalog-rules.mjs agent/disk-project.mjs agent/disk-ops.mjs ops/install.sh ops/memory-hub-m0.service ops/aimh-engine.service
if($LASTEXITCODE){throw 'Bundle failed'}
$stage=ssh @opts "opc@$ip" 'umask 077; mktemp -d /tmp/aimh.XXXXXXXXXX'
if($LASTEXITCODE -or $stage -notmatch '^/tmp/aimh\.[a-zA-Z0-9]{10}$'){throw 'Cannot create deployment directory'}
try {
scp @opts -q $bundle "$dir\access" "opc@${ip}:$stage/"
if($LASTEXITCODE){throw 'Upload failed'}
ssh @opts "opc@$ip" "cd $stage && tar -xzf release.tar.gz && bash ops/install.sh"
if($LASTEXITCODE){throw 'Install failed'}
} finally {
ssh @opts "opc@$ip" "cd /tmp && rm -r -- '$stage'"
if($LASTEXITCODE){throw 'Cannot clean staging folder'}
}
Write-Output 'Memory Hub ready.'




