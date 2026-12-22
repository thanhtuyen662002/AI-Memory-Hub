# Only the original Windows user can read the local, DPAPI-protected invitation.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
try {
    $root = Split-Path (Split-Path $PSScriptRoot)
    $file = Join-Path $root '.local\first-admin.dpapi'
    $ticket = [Net.NetworkCredential]::new('', ((Get-Content -LiteralPath $file -Raw) | ConvertTo-SecureString)).Password
    if ($ticket -cnotmatch '^[a-f0-9]{64}$') { throw 'Invalid link' }
    $ticket | node (Join-Path $PSScriptRoot 'open-admin.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Unavailable' }
} catch {
    [void][System.Windows.Forms.MessageBox]::Show('Chua mo duoc lien ket. Kiem tra HTTPS cua memory.finora.io.vn va dung tai khoan Windows da trien khai.', 'Finora Memory')
}
