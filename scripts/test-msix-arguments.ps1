$ErrorActionPreference = "Stop"
$script = Join-Path $PSScriptRoot "build-msix.ps1"
$valid = @{
    Store = $true
    PackageName = "Example.WinMato"
    Publisher = "CN=Example"
    PublisherDisplayName = "Example"
    DisplayName = "WinMato"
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
Assert-Rejected @{ PackageName = "Example.WinMato" } "Store identity arguments require -Store"
foreach ($case in @(
    @{ Key = "PackageName"; Value = "WinMato.Development"; Error = "Invalid or development package identity" },
    @{ Key = "Publisher"; Value = "CN=WinMato Development"; Error = "Invalid or development package identity" },
    @{ Key = "PackageName"; Value = "invalid/name"; Error = "Invalid or development package identity" },
    @{ Key = "StoreVersion"; Value = "1.0.0.1"; Error = "Expected four-part Store version ending in .0" },
    @{ Key = "StoreVersion"; Value = "0.1.0.0"; Error = "Store version component out of range" },
    @{ Key = "StoreVersion"; Value = "1.65536.0.0"; Error = "Store version component out of range" }
)) {
    $arguments = $valid.Clone()
    $arguments[$case.Key] = $case.Value
    Assert-Rejected $arguments $case.Error
}
Assert-Rejected @{ SubmissionCandidate = $true } "SubmissionCandidate requires Store mode"
$arguments = $valid.Clone()
$arguments.SubmissionCandidate = $true
Assert-Rejected $arguments "SubmissionCandidate requires reviewed third-party notices"
$fixture = Join-Path ([IO.Path]::GetTempPath()) ("winmato-notice-test-" + [guid]::NewGuid())
try {
    $arguments.ThirdPartyNotices = $fixture
    Assert-Rejected $arguments "Third-party notices file missing"
    [IO.File]::WriteAllBytes($fixture, [byte[]]@())
    Assert-Rejected $arguments "Invalid third-party notices file"
    [IO.File]::WriteAllText($fixture, 'WINMATO-NOTICES-DRAFT-NOT-FOR-DISTRIBUTION')
    Assert-Rejected $arguments "Unreviewed third-party notices draft"
} finally {
    if (Test-Path -LiteralPath $fixture) { Remove-Item -LiteralPath $fixture -Force }
}
Write-Host "MSIX argument validation: 14 cases passed"
