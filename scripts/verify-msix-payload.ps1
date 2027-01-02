param(
    [Parameter(Mandatory = $true)][string]$Package,
    [string]$Executable = "target/release/winmato-app.exe",
    [string]$ThirdPartyNotices
)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression.FileSystem
$expected = [ordered]@{
    'winmato-app.exe' = $Executable
    'LICENSE.txt' = 'LICENSE'
    'Assets/Logo44.png' = 'src-tauri/icons/Square44x44Logo.png'
    'Assets/Logo50.png' = 'src-tauri/icons/StoreLogo.png'
    'Assets/Logo150.png' = 'src-tauri/icons/Square150x150Logo.png'
}
if ($PSBoundParameters.ContainsKey('ThirdPartyNotices')) {
    if ([string]::IsNullOrWhiteSpace($ThirdPartyNotices)) { throw 'Expected notice path missing' }
    $expected['THIRD-PARTY-NOTICES.txt'] = $ThirdPartyNotices
}
$archive = [IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $Package).Path)
try {
    $entries = @{}
    foreach ($entry in $archive.Entries) {
        $name = $entry.FullName.Replace('\', '/')
        if ($entries.ContainsKey($name)) { throw 'Duplicate package entry' }
        $entries[$name] = $entry
    }
    foreach ($name in $expected.Keys) {
        if (-not $entries.ContainsKey($name)) { throw 'Expected package payload missing' }
        $file = Get-Item -LiteralPath $expected[$name]
        if ($file.PSIsContainer -or $entries[$name].Length -ne $file.Length) {
            throw 'Package payload length mismatch'
        }
        $stream = $entries[$name].Open()
        try {
            $actualHash = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash
        } finally { $stream.Dispose() }
        if ($actualHash -cne (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash) {
            throw 'Package payload hash mismatch'
        }
    }
    if (-not $expected.Contains('THIRD-PARTY-NOTICES.txt') -and $entries.ContainsKey('THIRD-PARTY-NOTICES.txt')) {
        throw 'Unexpected notice file'
    }
    foreach ($required in @('AppxManifest.xml', 'AppxBlockMap.xml', '[Content_Types].xml')) {
        if (-not $entries.ContainsKey($required)) { throw 'Required package metadata missing' }
    }
} finally { $archive.Dispose() }
Write-Host 'MSIX executable, MIT license, branding assets and optional notice verified by SHA-256'
