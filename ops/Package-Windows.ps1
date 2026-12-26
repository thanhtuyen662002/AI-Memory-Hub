# Run after npm ci and npm run build. Ship runtime JS only, never SSH fixtures.
# -Release: the card of ops/web/release.mjs. Without it the Hub does not update itself.
param([string]$Out = "$PSScriptRoot\..\.local\AI-Memory-Hub-Windows.zip", [string]$Release)
$ErrorActionPreference = 'Stop'
$zip = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Out)
$null = New-Item -ItemType Directory -Force -Path (Split-Path $zip)
# Another tar on the PATH may not know ZIP files.
$tar = "$env:SystemRoot\System32\tar.exe"
Push-Location (Split-Path $PSScriptRoot)
try {
    $files = @(
        'src/mentions.mjs',
        'agent/game-qa.cjs','agent/game-assets.cjs','agent/game-audio.cjs',
        'node_modules/playwright-core/index.js','node_modules/playwright-core/package.json','node_modules/playwright-core/browsers.json',
        'node_modules/playwright-core/LICENSE','node_modules/playwright-core/NOTICE','node_modules/playwright-core/ThirdPartyNotices.txt',
        'node_modules/playwright-core/lib/bootstrap.js','node_modules/playwright-core/lib/coreBundle.js','node_modules/playwright-core/lib/package.js',
        'node_modules/playwright-core/lib/utilsBundle.js','node_modules/playwright-core/lib/utilsBundle.js.LICENSE','node_modules/playwright-core/lib/serverRegistry.js','node_modules/playwright-core/lib/serverRegistry.js.LICENSE',
        'ops/Install-Extension.ps1', 'ops/Read-Chat.ps1',
        'Finora-Windows.cmd', 'windows/hub.ico',
        'package-lock.json', 'package.json', 'docs/HUONG-DAN.vi.md', 'docs/NGHIEM-THU.vi.md', 'docs/FINORA-WEB.vi.md',
        'node_modules/safer-buffer/safer.js', 'node_modules/bcrypt-pbkdf/index.js',
        'node_modules/yauzl/index.js','node_modules/yauzl/crc32.js','node_modules/yauzl/fd-slicer.js','node_modules/pend/index.js',
        'node_modules/tweetnacl/nacl-fast.js',
        # The words of a PDF. Drawing it, fonts and scripts stay behind.
        'node_modules/pdfjs-dist/legacy/build/pdf.min.mjs','node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'
    )
    foreach ($name in 'yauzl','pend','ssh2','asn1','safer-buffer','bcrypt-pbkdf','tweetnacl','pdfjs-dist') {
        $files += "node_modules/$name/package.json", "node_modules/$name/LICENSE"
    }
    # The AIs work here as they do on the VPS. Its accounts and its database stay there.
    foreach ($name in 'schema','files','engine','sandbox','arm','brief','browser-login','codex-live','codex-token','crew','draft',
        'order','profile-routing','reply','room','saves','talks','team-build','warm') { $files += "server/$name.mjs" }
    foreach ($folder in 'agent','extension','dist','node_modules/ssh2/lib','node_modules/asn1/lib') {
        $files += @(Get-ChildItem -LiteralPath $folder -Recurse -File | Where-Object {
            $_.Extension -in '.js','.mjs','.html','.svg','.png','.woff2','.css' -or $_.Name -eq 'manifest.json'
        } | ForEach-Object { (Resolve-Path -Relative $_.FullName).Substring(2).Replace('\','/') })
    }
    # Unconnected draft modules stay in the source tree until a later release.
    $files = @($files | Where-Object { $_ -notmatch '^agent/(workbench|history|decision|rehearsal|work-team|project-checks)\.mjs$' })
    if ($files -notcontains 'agent/direct.mjs' -or $files -notcontains 'dist/index.html') { throw 'Missing build' }
    & $tar -a -cf $zip @files
    if ($LASTEXITCODE -ne 0) { throw 'ZIP failed' }
    # On top lies one file to open. The older Hub of a single person has its own in ops.
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::Open($zip, 'Update')
    $null = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, "$PWD\Open-Hub.vbs", 'ops/Open-Hub.vbs')
    if ($Release) { $null = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, (Resolve-Path -LiteralPath $Release).ProviderPath, 'agent/release.json') }
    $archive.Dispose()
    $items = @(& $tar -tf $zip)
    if ($LASTEXITCODE -ne 0 -or ($items -match '(?:\.key|\.aimh|\.aimember|\.db|\.pem|\.sqlite|\.env|\.log)$|profile.json|\.local/|/test/')) { throw 'Unexpected ZIP entry' }
    Get-FileHash -LiteralPath $zip
} finally { Pop-Location }
