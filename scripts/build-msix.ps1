param(
    [string]$Executable = "target/release/winmato-app.exe",
    [string]$Output = "target/msix/WinMato.msix",
    [switch]$TestUpgrade,
    [switch]$Store,
    [string]$PackageName,
    [string]$Publisher,
    [string]$PublisherDisplayName,
    [string]$DisplayName,
    [string]$StoreVersion,
    [string]$ThirdPartyNotices,
    [switch]$SubmissionCandidate
)
$ErrorActionPreference = "Stop"
$exe = (Resolve-Path $Executable).Path
$config = Get-Content "src-tauri/tauri.conf.json" -Raw | ConvertFrom-Json
$version = [version]$config.version
if ($version.Revision -ne -1 -or $version.Build -lt 0) { throw "Expected three-part application version" }
if ($TestUpgrade) {
    if ($version.Build -ge 65535) { throw "Cannot increment package build version" }
    $version = [version]::new($version.Major, $version.Minor, ($version.Build + 1))
}
$packageVersion = "$($version.Major).$($version.Minor).$($version.Build).0"
if ($Store) {
    if ($TestUpgrade) { throw "Store and TestUpgrade cannot be combined" }
    foreach ($value in @($PackageName, $Publisher, $PublisherDisplayName, $DisplayName, $StoreVersion)) {
        if ([string]::IsNullOrWhiteSpace($value)) { throw "Store mode requires all Partner Center identity fields and StoreVersion" }
    }
    if ($PackageName -notmatch '^[A-Za-z0-9.-]{3,50}$' -or $PackageName -in @('WinMato.Development', 'WinViewTool.Development') -or $Publisher -in @('CN=WinMato Development', 'CN=WinViewTool Development')) {
        throw "Invalid or development package identity"
    }
    if ($StoreVersion -notmatch '^[0-9]+\.[0-9]+\.[0-9]+\.0$') { throw "Expected four-part Store version ending in .0" }
    $v = [version]$StoreVersion
    if ($v.Major -lt 1 -or $v.Major -gt 65535 -or $v.Minor -gt 65535 -or $v.Build -gt 65535) { throw "Store version component out of range" }
    $packageVersion = $v.ToString()
    if (-not $PSBoundParameters.ContainsKey('Output')) { $Output = "target/msix/WinMato-store.msix" }
} else {
    if ($PackageName -or $Publisher -or $PublisherDisplayName -or $DisplayName -or $StoreVersion) { throw "Store identity arguments require -Store" }
    $PackageName = "WinMato.Development"
    $Publisher = "CN=WinMato Development"
    $PublisherDisplayName = "WinMato Development"
    $DisplayName = "WinMato Development"
}
if ($SubmissionCandidate -and -not $Store) { throw "SubmissionCandidate requires Store mode" }
if ($SubmissionCandidate -and [string]::IsNullOrWhiteSpace($ThirdPartyNotices)) {
    throw "SubmissionCandidate requires reviewed third-party notices"
}
$notice = $null
if ($PSBoundParameters.ContainsKey('ThirdPartyNotices')) {
    if ([string]::IsNullOrWhiteSpace($ThirdPartyNotices) -or
        -not (Test-Path -LiteralPath $ThirdPartyNotices -PathType Leaf)) {
        throw "Third-party notices file missing"
    }
    $notice = Get-Item -LiteralPath $ThirdPartyNotices
    if ($notice.Length -eq 0 -or $notice.Length -gt 64MB -or
        ($notice.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "Invalid third-party notices file"
    }
    if ($SubmissionCandidate -and
        (Get-Content -LiteralPath $notice.FullName -TotalCount 1) -eq 'WINMATO-NOTICES-DRAFT-NOT-FOR-DISTRIBUTION') {
        throw "Unreviewed third-party notices draft"
    }
}
if ($SubmissionCandidate -and -not $PSBoundParameters.ContainsKey('Output')) {
    $Output = "target/msix/WinMato-submission-candidate.msix"
}
$PackageName = [System.Security.SecurityElement]::Escape($PackageName)
$Publisher = [System.Security.SecurityElement]::Escape($Publisher)
$PublisherDisplayName = [System.Security.SecurityElement]::Escape($PublisherDisplayName)
$DisplayName = [System.Security.SecurityElement]::Escape($DisplayName)
$sdk = Join-Path ${env:ProgramFiles(x86)} "Windows Kits\10\bin"
$makeAppx = Get-ChildItem $sdk -Filter MakeAppx.exe -Recurse -File |
    Where-Object { $_.Directory.Name -eq "x64" } |
    Sort-Object { [version]$_.Directory.Parent.Name } -Descending |
    Select-Object -First 1
if (-not $makeAppx) { throw "Windows SDK MakeAppx.exe not found" }
$stage = Join-Path ([IO.Path]::GetTempPath()) ("winmato-msix-" + [guid]::NewGuid())
$destination = [IO.Path]::GetFullPath($Output)
try {
    New-Item -ItemType Directory -Path "$stage/Assets" -Force | Out-Null
    Copy-Item $exe "$stage/winmato-app.exe"
    Copy-Item -LiteralPath 'LICENSE' -Destination "$stage/LICENSE.txt"
    if ($null -ne $notice) {
        Copy-Item -LiteralPath $notice.FullName -Destination "$stage/THIRD-PARTY-NOTICES.txt"
    }
    $logos = @{
        44 = "Square44x44Logo.png"
        50 = "StoreLogo.png"
        150 = "Square150x150Logo.png"
    }
    Add-Type -AssemblyName System.Drawing
    foreach ($size in @(44, 50, 150)) {
        $source = Join-Path "src-tauri/icons" $logos[$size]
        if (-not (Test-Path -LiteralPath $source -PathType Leaf)) {
            throw "Missing branding asset: $source. Run npm run tauri -- icon assets/branding/icon.svg first."
        }
        $image = [System.Drawing.Image]::FromFile((Resolve-Path $source).Path)
        try {
            if ($image.Width -ne $size -or $image.Height -ne $size) {
                throw "Invalid branding asset dimensions: $source"
            }
        } finally { $image.Dispose() }
        Copy-Item -LiteralPath $source -Destination "$stage/Assets/Logo$size.png"
    }
    @"
<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
 xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
 xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
 IgnorableNamespaces="uap rescap">
  <Identity Name="$PackageName" Publisher="$Publisher" Version="$packageVersion" ProcessorArchitecture="x64" />
  <Properties>
    <DisplayName>$DisplayName</DisplayName>
    <PublisherDisplayName>$PublisherDisplayName</PublisherDisplayName>
    <Logo>Assets\Logo50.png</Logo>
  </Properties>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.17763.0" MaxVersionTested="10.0.26100.0" />
  </Dependencies>
  <Resources><Resource Language="ja-jp" /></Resources>
  <Applications>
    <Application Id="WinMato" Executable="winmato-app.exe" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements DisplayName="$DisplayName" Description="Windows system information tool"
       Square150x150Logo="Assets\Logo150.png" Square44x44Logo="Assets\Logo44.png" BackgroundColor="transparent" />
    </Application>
  </Applications>
  <Capabilities><rescap:Capability Name="runFullTrust" /></Capabilities>
</Package>
"@ | Set-Content "$stage/AppxManifest.xml" -Encoding utf8
    New-Item -ItemType Directory -Path (Split-Path $destination) -Force | Out-Null
    & $makeAppx.FullName pack /d $stage /p $destination /o
    if ($LASTEXITCODE -ne 0) { throw "MakeAppx failed: $LASTEXITCODE" }
    $verifyArgs = @{ Package = $destination; Executable = $exe }
    if ($null -ne $notice) { $verifyArgs.ThirdPartyNotices = $notice.FullName }
    try {
        & (Join-Path $PSScriptRoot "verify-msix-payload.ps1") @verifyArgs
    } catch {
        Remove-Item -LiteralPath $destination -Force
        throw "MSIX payload verification failed"
    }
    Get-FileHash $destination -Algorithm SHA512
} finally {
    Remove-Item $stage -Recurse -Force
}
