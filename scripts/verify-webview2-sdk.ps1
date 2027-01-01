# Compare the locked crate's native x64 loader files with the SDK package
# identified in its upstream update-bindings source. No binaries are published.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$metadataJson = cargo metadata --locked --format-version 1 --filter-platform x86_64-pc-windows-msvc
if ($LASTEXITCODE -ne 0) { throw 'Cargo metadata failed' }
$metadata = $metadataJson | ConvertFrom-Json
$packages = @($metadata.packages | Where-Object { $_.name -ceq 'webview2-com-sys' -and $_.version -ceq '0.39.1' })
if ($packages.Count -ne 1) { throw 'WebView2 crate version changed; review required' }
$crate = Split-Path -Parent $packages[0].manifest_path
$vcs = Get-Content -LiteralPath (Join-Path $crate '.cargo_vcs_info.json') -Raw | ConvertFrom-Json
if ($vcs.git.sha1 -cne 'edc2caf886175ccaebe86078c9cfe1ae2a187328') { throw 'WebView2 source revision changed; review required' }

$sdkVersion = '1.0.3800.47'
$url = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$sdkVersion/microsoft.web.webview2.$sdkVersion.nupkg"
$temp = Join-Path ([IO.Path]::GetTempPath()) ("winmato-sdk-review-" + [guid]::NewGuid())
$reportPath = 'target/release-review/webview2-sdk-evidence.json'
if (Test-Path -LiteralPath $reportPath) { Remove-Item -LiteralPath $reportPath -Force }
New-Item -ItemType Directory -Path $temp | Out-Null
try {
    $package = Join-Path $temp 'sdk.nupkg'
    Invoke-WebRequest -Uri $url -OutFile $package -TimeoutSec 90 -MaximumRedirection 0
    if ((Get-Item -LiteralPath $package).Length -gt 64MB) { throw 'SDK package exceeds review size limit' }
    $sdkHash = (Get-FileHash -LiteralPath $package -Algorithm SHA256).Hash.ToLowerInvariant()
    $archive = [IO.Compression.ZipFile]::OpenRead($package)
    try {
        $matched = @()
        foreach ($name in @('WebView2Loader.dll', 'WebView2Loader.dll.lib', 'WebView2LoaderStatic.lib')) {
            $path = "build/native/x64/$name"
            $entries = @($archive.Entries | Where-Object { $_.FullName -ceq $path })
            if ($entries.Count -ne 1) { throw 'Expected SDK loader entry missing or duplicated' }
            $entry = $entries[0]
            $local = Get-Item -LiteralPath (Join-Path $crate "x64/$name")
            if ($local.Length -ne $entry.Length -or $entry.Length -gt 16MB) { throw 'SDK loader length mismatch' }
            $stream = $entry.Open()
            try { $hash = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash.ToLowerInvariant() }
            finally { $stream.Dispose() }
            if ($hash -cne (Get-FileHash -LiteralPath $local.FullName -Algorithm SHA256).Hash.ToLowerInvariant()) {
                throw 'SDK loader SHA-256 mismatch'
            }
            $matched += [ordered]@{ name = $name; bytes = $entry.Length; sha256 = $hash }
        }
        $notices = @()
        foreach ($entry in $archive.Entries) {
            if ($entry.Name -notmatch '(?i)license|notice|copyright|third.?party' -or $entry.Length -eq 0 -or $entry.Length -gt 4MB) { continue }
            $stream = $entry.Open()
            try { $hash = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash.ToLowerInvariant() }
            finally { $stream.Dispose() }
            $notices += [ordered]@{ archiveEntry = $entry.FullName; bytes = $entry.Length; sha256 = $hash }
        }
        $report = [ordered]@{
            crate = 'webview2-com-sys@0.39.1'
            upstreamRevision = $vcs.git.sha1
            sdk = "Microsoft.Web.WebView2@$sdkVersion"
            sdkArchiveSha256 = $sdkHash
            matchedX64LoaderFiles = $matched
            noticeCandidates = $notices
            limitation = 'File comparison only. SDK signature, final executable linkage, notice contents and legal compliance are not verified.'
        }
    } finally { $archive.Dispose() }
    New-Item -ItemType Directory -Path 'target/release-review' -Force | Out-Null
    $report | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $reportPath -Encoding utf8
    Write-Host "WebView2 SDK comparison: $($matched.Count) loader files matched; $($notices.Count) notice candidates"
} finally {
    Remove-Item -LiteralPath $temp -Recurse -Force
}
