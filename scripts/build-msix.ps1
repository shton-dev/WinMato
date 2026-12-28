param(
    [string]$Executable = "target/release/winview-app.exe",
    [string]$Output = "target/msix/WinView-Tool.msix",
    [switch]$TestUpgrade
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
$sdk = Join-Path ${env:ProgramFiles(x86)} "Windows Kits\10\bin"
$makeAppx = Get-ChildItem $sdk -Filter MakeAppx.exe -Recurse -File |
    Where-Object { $_.Directory.Name -eq "x64" } |
    Sort-Object { [version]$_.Directory.Parent.Name } -Descending |
    Select-Object -First 1
if (-not $makeAppx) { throw "Windows SDK MakeAppx.exe not found" }
$stage = Join-Path ([IO.Path]::GetTempPath()) ("winview-msix-" + [guid]::NewGuid())
$destination = [IO.Path]::GetFullPath($Output)
try {
    New-Item -ItemType Directory -Path "$stage/Assets" -Force | Out-Null
    Copy-Item $exe "$stage/winview-app.exe"
    Add-Type -AssemblyName System.Drawing
    # Temporary development assets; replace with approved branding before submission.
    foreach ($size in @(44, 50, 150)) {
        $bitmap = [System.Drawing.Bitmap]::new($size, $size)
        $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
        try {
            $graphics.Clear([System.Drawing.Color]::FromArgb(30, 64, 175))
            $pen = [System.Drawing.Pen]::new([System.Drawing.Color]::White, [float]($size / 16))
            try {
                $graphics.DrawRectangle($pen, [float]($size*.2), [float]($size*.2), [float]($size*.6), [float]($size*.45))
                $graphics.DrawLine($pen, [float]($size*.5), [float]($size*.65), [float]($size*.5), [float]($size*.8))
            } finally { $pen.Dispose() }
            $bitmap.Save("$stage/Assets/Logo$size.png", [System.Drawing.Imaging.ImageFormat]::Png)
        } finally { $graphics.Dispose(); $bitmap.Dispose() }
    }
    @"
<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
 xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
 xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
 IgnorableNamespaces="uap rescap">
  <Identity Name="WinViewTool.Development" Publisher="CN=WinViewTool Development" Version="$packageVersion" ProcessorArchitecture="x64" />
  <Properties>
    <DisplayName>WinView Tool Development</DisplayName>
    <PublisherDisplayName>WinView Tool Development</PublisherDisplayName>
    <Logo>Assets\Logo50.png</Logo>
  </Properties>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.17763.0" MaxVersionTested="10.0.26100.0" />
  </Dependencies>
  <Resources><Resource Language="ja-jp" /></Resources>
  <Applications>
    <Application Id="WinView" Executable="winview-app.exe" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements DisplayName="WinView Tool Development" Description="Windows system information tool"
       Square150x150Logo="Assets\Logo150.png" Square44x44Logo="Assets\Logo44.png" BackgroundColor="transparent" />
    </Application>
  </Applications>
  <Capabilities><rescap:Capability Name="runFullTrust" /></Capabilities>
</Package>
"@ | Set-Content "$stage/AppxManifest.xml" -Encoding utf8
    New-Item -ItemType Directory -Path (Split-Path $destination) -Force | Out-Null
    & $makeAppx.FullName pack /d $stage /p $destination /o
    if ($LASTEXITCODE -ne 0) { throw "MakeAppx failed: $LASTEXITCODE" }
    Get-FileHash $destination -Algorithm SHA512
} finally {
    Remove-Item $stage -Recurse -Force
}
