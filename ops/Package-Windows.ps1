# Run after npm ci and npm run build. Ship runtime JS only, never SSH fixtures.
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path $PSScriptRoot)
try {
    $null = New-Item -ItemType Directory -Force -Path .local
    $zip = Join-Path (Resolve-Path .local) 'AI-Memory-Hub-Windows.zip'
    $files = @(
        'src/mentions.mjs', 'server/files.mjs', 'server/schema.mjs',
        'ops/Install-Extension.ps1', 'ops/Read-Chat.ps1',
        'Open-Hub.cmd', 'Open-Hub.vbs', 'Login-Claude.cmd','Finora-Windows.cmd',
        'package-lock.json', 'package.json', 'docs/HUONG-DAN.vi.md', 'docs/NGHIEM-THU.vi.md', 'docs/FINORA-WEB.vi.md',
        'node_modules/safer-buffer/safer.js', 'node_modules/bcrypt-pbkdf/index.js',
        'node_modules/tweetnacl/nacl-fast.js'
    )
    foreach ($name in 'ssh2','asn1','safer-buffer','bcrypt-pbkdf','tweetnacl') {
        $files += "node_modules/$name/package.json", "node_modules/$name/LICENSE"
    }
    foreach ($folder in 'agent','extension','dist','node_modules/ssh2/lib','node_modules/asn1/lib') {
        $files += @(Get-ChildItem -LiteralPath $folder -Recurse -File | Where-Object {
            $_.Extension -in '.js','.mjs','.html','.svg','.png','.woff2','.css' -or $_.Name -eq 'manifest.json'
        } | ForEach-Object { (Resolve-Path -Relative $_.FullName).Substring(2).Replace('\','/') })
    }
    if ($files -notcontains 'agent/direct.mjs' -or $files -notcontains 'dist/index.html') { throw 'Missing build' }
    tar.exe -a -cf $zip @files
    if ($LASTEXITCODE -ne 0) { throw 'ZIP failed' }
    $items = @(tar.exe -tf $zip)
    if ($LASTEXITCODE -ne 0 -or ($items -match '(?:\.key|\.aimh|\.aimember|\.db|\.pem|\.sqlite|\.env|\.log)$|profile.json|\.local/|/test/')) { throw 'Unexpected ZIP entry' }
    Get-FileHash -LiteralPath $zip
} finally { Pop-Location }
