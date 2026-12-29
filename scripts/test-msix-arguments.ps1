$ErrorActionPreference = "Stop"
$script = Join-Path $PSScriptRoot "build-msix.ps1"
$valid = @{
    Store = $true
    PackageName = "Example.WinView"
    Publisher = "CN=Example"
    PublisherDisplayName = "Example"
    DisplayName = "WinView Tool"
    StoreVersion = "1.0.0.0"
}
function Assert-Rejected {
    param([hashtable]$Arguments, [string]$Expected)
    $caught = $false
    try { & $script @Arguments }
    catch {
        if ($_.Exception.Message -ne $Expected) { throw }
        $caught = $true
    }
    if (-not $caught) { throw "Invalid arguments were accepted: $Expected" }
}
Assert-Rejected @{ Store = $true } "Store mode requires all Partner Center identity fields and StoreVersion"
Assert-Rejected @{ Store = $true; TestUpgrade = $true } "Store and TestUpgrade cannot be combined"
Assert-Rejected @{ PackageName = "Example.WinView" } "Store identity arguments require -Store"
foreach ($case in @(
    @{ Key = "PackageName"; Value = "WinViewTool.Development"; Error = "Invalid or development package identity" },
    @{ Key = "Publisher"; Value = "CN=WinViewTool Development"; Error = "Invalid or development package identity" },
    @{ Key = "PackageName"; Value = "invalid/name"; Error = "Invalid or development package identity" },
    @{ Key = "StoreVersion"; Value = "1.0.0.1"; Error = "Expected four-part Store version ending in .0" },
    @{ Key = "StoreVersion"; Value = "0.1.0.0"; Error = "Store version component out of range" },
    @{ Key = "StoreVersion"; Value = "1.65536.0.0"; Error = "Store version component out of range" }
)) {
    $arguments = $valid.Clone()
    $arguments[$case.Key] = $case.Value
    Assert-Rejected $arguments $case.Error
}
Write-Host "MSIX argument validation: 9 cases passed"
