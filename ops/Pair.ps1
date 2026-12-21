param([Parameter(Mandatory)][ValidateSet('export','import')][string]$Action,[Parameter(Mandatory)][string]$File,[string]$Identity)
$ErrorActionPreference='Stop'
$dir=Join-Path $env:LOCALAPPDATA 'AI-Memory-Hub'
if($Action -eq 'import'){
 if(-not $Identity){throw 'Identity required'}
 $Identity=(Resolve-Path -LiteralPath $Identity).Path
 New-Item -ItemType Directory -Force $dir|Out-Null
 $me=[System.Security.Principal.WindowsIdentity]::GetCurrent().Name
 icacls.exe $dir /inheritance:r /grant:r "${me}:(OI)(CI)F" | Out-Null
 if($LASTEXITCODE){throw 'Profile ACL failed'}
}
$OutputEncoding=[System.Text.UTF8Encoding]::new($false)
$pass=Read-Host -MaskInput 'Passphrase (14+ characters)'
try{
 if ($Action -eq 'export' -and $pass -cne (Read-Host -MaskInput 'Confirm passphrase')){throw 'Passphrases differ'}
 $pass | node "$PSScriptRoot\..\agent\transfer.mjs" $Action $File $Identity
 if($LASTEXITCODE){throw 'Pairing failed'}
}finally{Clear-Variable pass}

