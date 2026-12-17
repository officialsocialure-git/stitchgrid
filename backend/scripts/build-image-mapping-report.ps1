$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Split-Path -Parent $scriptDir
$projectRoot = Split-Path -Parent $backendDir

$planPath = Join-Path $scriptDir "static-upload-plan-full-backup.json"
$legacyReportPath = Join-Path $scriptDir "static-upload-report-backup.csv"
$retryReportPath = Join-Path $scriptDir "static-upload-report.csv"
$retryPlanPath = Join-Path $scriptDir "static-upload-retry-plan.json"
$centralReportPath = Join-Path $scriptDir "central-image-upload-report.csv"
$outputPath = Join-Path $scriptDir "central-image-mapping-report.csv"

$plan = Get-Content $planPath -Raw | ConvertFrom-Json
$legacyRows = Import-Csv $legacyReportPath
$retryRows = Import-Csv $retryReportPath
$centralRows = Import-Csv $centralReportPath

$urlByPublicId = @{}
foreach ($row in @($legacyRows) + @($retryRows) + @($centralRows)) {
    if ($row.PublicId -and $row.SecureUrl -and $row.Status -eq "SUCCESS") {
        $urlByPublicId[$row.PublicId] = $row.SecureUrl
    }
}

$retryPlan = Get-Content $retryPlanPath -Raw | ConvertFrom-Json
$correctedIdByHash = @{}
foreach ($row in $retryPlan) {
    if ($row.Hash -and $row.PublicId) {
        $correctedIdByHash[$row.Hash.ToUpperInvariant()] = [string]$row.PublicId
    }
}

$results = [System.Collections.Generic.List[object]]::new()
$seenHashes = @{}

foreach ($item in $plan) {
    $hash = ([string]$item.Hash).ToUpperInvariant()
    $sourcePath = [string]$item.SourcePath
    $source = ""
    $localPath = $sourcePath

    if ($sourcePath -match "\\frontend\\public\\images\\(.+)$") {
        $source = "frontend"
        $localPath = "frontend/public/images/" + $Matches[1]
    } elseif ($sourcePath -match "\\mobile-app\\assets\\(.+)$") {
        $source = "mobile"
        $localPath = "mobile-app/assets/" + $Matches[1]
    }

    $publicId = [string]$item.PublicId
    if ($correctedIdByHash.ContainsKey($hash)) {
        $publicId = $correctedIdByHash[$hash]
    }

    $secureUrl = ""
    if ($urlByPublicId.ContainsKey($publicId)) {
        $secureUrl = $urlByPublicId[$publicId]
    }

    $mappingStatus = if ($secureUrl) { "URL_AVAILABLE" } else { "URL_NEEDS_RECOVERY" }
    $notes = if ($secureUrl) { "" } else { "Upload record exists, but no SecureUrl was found in the saved CSV reports. Do not guess or construct the URL." }

    $results.Add([pscustomobject]@{
        Source = $source
        LocalPath = $localPath
        OriginalName = [string]$item.OriginalName
        Hash = $hash
        PublicId = $publicId
        SecureUrl = $secureUrl
        MappingStatus = $mappingStatus
        Notes = $notes
    })
    $seenHashes[$hash] = $true
}

# Add newly uploaded central images that are not part of the original static plan.
foreach ($row in $centralRows) {
    if ($row.Status -ne "SUCCESS" -or -not $row.SecureUrl) { continue }
    $hash = ([string]$row.Hash).ToUpperInvariant()
    if ($seenHashes.ContainsKey($hash)) { continue }

    $localPath = if ($row.Source -eq "frontend") {
        "frontend/public/images/" + [string]$row.File
    } elseif ($row.Source -eq "mobile") {
        "mobile-app/assets/" + [string]$row.File
    } else {
        "backend/uploads/new-images/" + [string]$row.File
    }

    $results.Add([pscustomobject]@{
        Source = [string]$row.Source
        LocalPath = $localPath
        OriginalName = [System.IO.Path]::GetFileName([string]$row.File)
        Hash = $hash
        PublicId = [string]$row.PublicId
        SecureUrl = [string]$row.SecureUrl
        MappingStatus = "URL_AVAILABLE"
        Notes = "Uploaded by the central uploader."
    })
    $seenHashes[$hash] = $true
}

$results | Export-Csv -Path $outputPath -NoTypeInformation -Encoding UTF8
$available = @($results | Where-Object MappingStatus -eq "URL_AVAILABLE").Count
$needsRecovery = @($results | Where-Object MappingStatus -eq "URL_NEEDS_RECOVERY").Count

Write-Host ""
Write-Host "--- IMAGE MAPPING REPORT ---"
Write-Host "Mapping rows: $($results.Count)"
Write-Host "Secure URLs available: $available"
Write-Host "URLs needing recovery: $needsRecovery"
Write-Host "Report: $outputPath"
