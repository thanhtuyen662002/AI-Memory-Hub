param([Parameter(Mandatory)][ValidatePattern('^[a-p]{32}$')][string]$ExtensionId,[ValidateSet('Chrome','Edge')][string]$Browser='Chrome')
$ErrorActionPreference='Stop'
$dir=Join-Path $env:LOCALAPPDATA 'AI-Memory-Hub'
if(!(Test-Path -LiteralPath "$dir\client")){throw 'Run Open-Hub.vbs first'}
$node=(Get-Command node.exe).Source
$script=(Resolve-Path "$PSScriptRoot\..\agent\native.mjs").Path
$entry=Join-Path $dir 'native.cmd'
('@echo off'+"`r`n"+'"'+$node+'" "'+$script+'"')|Set-Content -LiteralPath $entry -Encoding ascii
$name='vn.memoryhub.capture'
$manifest=Join-Path $dir "native-$Browser.json"
$registration=@{name=$name;description='Memory Hub';path=$entry;type='stdio';allowed_origins=@("chrome-extension://$ExtensionId/")} | ConvertTo-Json
[IO.File]::WriteAllText($manifest,$registration,[Text.UTF8Encoding]::new($false))
$vendor=if($Browser -eq 'Edge'){'Microsoft\Edge'}else{'Google\Chrome'}
$key="HKCU:\Software\$vendor\NativeMessagingHosts\$name"
New-Item -Path $key -Force|Out-Null
Set-Item -Path $key -Value $manifest
Write-Output 'Memory Hub native host registered for current user.'
