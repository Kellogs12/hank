# dx.bi installer for Stremio Enhanced (Windows)
#   irm https://github.com/Kellogs12/hank/releases/latest/download/install.ps1 | iex
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$baseUrl = if ($env:DXBI_BASE_URL) { $env:DXBI_BASE_URL } else { 'https://github.com/Kellogs12/hank/releases/latest/download' }
$data = Join-Path $env:APPDATA 'stremio-enhanced'

Write-Host "HANK - installing into: $data" -ForegroundColor White
$plugins = Join-Path $data 'plugins'
New-Item -ItemType Directory -Force -Path $plugins | Out-Null

$tmp = Join-Path ([IO.Path]::GetTempPath()) ("dxbi-" + [Guid]::NewGuid())
New-Item -ItemType Directory -Path $tmp | Out-Null

# Hank's plugin-signing public key (tv/plugin-signing.pub, the one the TV and phone apps use): the
# plugin is only installed when its signature checks out with it, so a file swapped on the download
# server (or anywhere on the way) is refused
$hankKey = 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEBtX8Qutw9g1pmAu1YtVFXWTpdE2o8zOa0wovXFzpH4+WOpYeI1zVThh03q+FzsF4Xh9s8LWPvbGimNq8lNmhpA=='

# Checks a P-256 ECDSA (SHA-256) signature with what ships in Windows: Windows PowerShell 5.1 runs on
# .NET Framework, which can't read the key file or the signature's format itself, so both are unpacked here
function Test-HankSignature([byte[]]$data, [byte[]]$der) {
    # the key: 91 bytes of SubjectPublicKeyInfo ending in 04 || X || Y
    $spki = [Convert]::FromBase64String($hankKey)
    $params = New-Object System.Security.Cryptography.ECParameters
    $params.Curve = [System.Security.Cryptography.ECCurve+NamedCurves]::nistP256
    $point = New-Object System.Security.Cryptography.ECPoint
    $point.X = [byte[]]$spki[27..58]
    $point.Y = [byte[]]$spki[59..90]
    $params.Q = $point
    # the signature: DER SEQUENCE { INTEGER r, INTEGER s } -> r || s, 32 bytes each
    if ($der.Length -lt 8 -or $der[0] -ne 0x30) { return $false }
    $i = 2
    if ($der[1] -band 0x80) { $i = 2 + ($der[1] -band 0x7f) }
    $raw = New-Object byte[] 64
    foreach ($half in 0, 32) {
        if ($der[$i] -ne 0x02) { return $false }
        $len = $der[$i + 1]
        $int = [byte[]]$der[($i + 2)..($i + 1 + $len)]
        # (a leading 00 keeps it positive; a short one is padded)
        while ($int.Length -gt 32 -and $int[0] -eq 0) { $int = [byte[]]$int[1..($int.Length - 1)] }
        if ($int.Length -gt 32) { return $false }
        [Array]::Copy($int, 0, $raw, $half + 32 - $int.Length, $int.Length)
        $i += 2 + $len
    }
    $ecdsa = [System.Security.Cryptography.ECDsa]::Create($params)
    try { return $ecdsa.VerifyData($data, $raw, [System.Security.Cryptography.HashAlgorithmName]::SHA256) }
    finally { $ecdsa.Dispose() }
}

function Save-DxbiDownload($name, $file) {
    # a brief network hiccup shouldn't end the install: up to 4 tries, a few seconds apart
    for ($try = 1; ; $try++) {
        try {
            Invoke-WebRequest -Uri "$baseUrl/$name" -OutFile $file -UseBasicParsing
            break
        } catch {
            if ($try -ge 4) { Write-Host ''; throw }
            Start-Sleep -Seconds (2 * $try)
        }
    }
}

function Get-DxbiFile($name, $dest) {
    Write-Host ("  downloading {0,-18}" -f $name) -NoNewline
    $file = Join-Path $tmp $name
    Save-DxbiDownload $name $file
    # sanity check: the file must be the real Hank mod, not an error page
    # (-Raw can't be combined with -TotalCount in Windows PowerShell 5.1, so join the lines instead)
    $head = (Get-Content -Path $file -TotalCount 6) -join "`n"
    if ($head -notmatch '@name Hank') {
        Write-Host ''
        throw "Download of $name looks wrong - aborting, nothing was changed."
    }
    # (a release's signature goes up a few minutes after the plugin itself)
    try { Save-DxbiDownload "$name.sig" "$file.sig" }
    catch { throw "$name's signature isn't there - aborting, nothing was changed. A new release gets its signature a few minutes after it's published: try again shortly." }
    $sig = [Convert]::FromBase64String((Get-Content -Path "$file.sig" -Raw).Trim())
    if (-not (Test-HankSignature ([IO.File]::ReadAllBytes($file)) $sig)) {
        Write-Host ''
        throw "$name isn't signed with Hank's key - aborting, nothing was changed."
    }
    Move-Item -Force -Path $file -Destination (Join-Path $dest $name)
    Write-Host ' ok (signature checked)' -ForegroundColor Green
}

try {
    Get-DxbiFile 'dxbi.plugin.js' $plugins
} finally {
    Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}

Write-Host ''
Write-Host 'Done. Now in Stremio Enhanced:' -ForegroundColor White
Write-Host '  1. Restart the app'
Write-Host '  2. Settings -> Enhanced -> Plugins -> switch "Hank" on (the theme is built in)'
Write-Host ''
Write-Host 'Made for Stremio Enhanced 1.2.0 (the latest full release, not a preview build).'
Write-Host 'Tip: turn off Dynamic Hero, Horizontal Navigation, Enhanced Covers and Enhanced Title Bar if you use them.'
