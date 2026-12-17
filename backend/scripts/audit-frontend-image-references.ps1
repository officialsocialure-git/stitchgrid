$ErrorActionPreference = "Stop"

$projectRoot = (Get-Location).Path
$frontendRoot = Join-Path $projectRoot "frontend"
$sourceRoot = Join-Path $frontendRoot "src"
$mappingPath = Join-Path $projectRoot "backend/scripts/central-image-mapping-report.csv"
$outputPath = Join-Path $projectRoot "backend/scripts/frontend-image-reference-audit.csv"

if (-not (Test-Path $mappingPath)) { throw "Mapping report not found: $mappingPath" }
if (-not (Test-Path $sourceRoot)) { throw "Frontend source directory not found: $sourceRoot" }

$mapping = Import-Csv -Path $mappingPath
$lookup = @{}
foreach ($row in $mapping) {
    if ($row.Source -ne "frontend") { continue }
    $local = ([string]$row.LocalPath).Replace("\", "/")
    $marker = "frontend/public/images/"
    $idx = $local.IndexOf($marker, [StringComparison]::OrdinalIgnoreCase)
    if ($idx -ge 0) {
        $relative = $local.Substring($idx + $marker.Length).ToLowerInvariant()
        $lookup[$relative] = $row
    }
}

$extensions = @(".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif")
$keepNames = @("stitchgrid-logo.png", "stitchgrid-logo-dark.png", "stitchgrid-logo-transparent.png", "stitchgrid-symbol.png", "icon.png", "stitchgrid-app-icon.png")
$results = [System.Collections.Generic.List[object]]::new()
$pattern = '(?i)/images/([^"''\s\)\}]+)'

$files = Get-ChildItem -Path $sourceRoot -Recurse -File | Where-Object {
    $_.Extension -in @(".ts", ".tsx", ".js", ".jsx", ".css", ".scss")
}

foreach ($file in $files) {
    $lineNo = 0
    foreach ($line in [System.IO.File]::ReadLines($file.FullName)) {
        $lineNo++
        foreach ($match in [regex]::Matches($line, $pattern)) {
            $relative = $match.Groups[1].Value.Trim().TrimEnd([char[]]@("'", '"'))
            $relative = $relative.Replace("\", "/")
            try { $relative = [uri]::UnescapeDataString($relative) } catch {}
            $normalized = $relative.ToLowerInvariant()
            $extension = [System.IO.Path]::GetExtension($normalized).ToLowerInvariant()
            $fileName = [System.IO.Path]::GetFileName($normalized)
            $status = "MAPPING_MISSING"
            $publicId = ""
            $secureUrl = ""
            $notes = ""

            if ($keepNames -contains $fileName) {
                $status = "KEEP_LOCAL"
                $notes = "Brand/app icon excluded from CDN migration."
            } elseif ($extension -notin $extensions) {
                $status = "KEEP_LOCAL"
                $notes = "Non-image asset (for example video); not part of image migration."
            } elseif ($lookup.ContainsKey($normalized)) {
                $row = $lookup[$normalized]
                if ($row.SecureUrl) {
                    $status = "READY_TO_MIGRATE"
                    $publicId = $row.PublicId
                    $secureUrl = $row.SecureUrl
                    $notes = "Exact local path matched mapping report."
                } else {
                    $notes = "Mapping row found but SecureUrl is empty."
                }
            } else {
                $notes = "No exact frontend path match in central mapping report."
            }

            $results.Add([pscustomobject]@{
                SourceFile = $file.FullName.Substring($projectRoot.Length).TrimStart("\")
                LineNumber = $lineNo
                LocalReference = "/images/" + $relative
                Status = $status
                PublicId = $publicId
                SecureUrl = $secureUrl
                Notes = $notes
            })
        }
    }
}

$results | Sort-Object SourceFile, LineNumber, LocalReference -Unique | Export-Csv -Path $outputPath -NoTypeInformation -Encoding UTF8
$summary = $results | Group-Object Status | Sort-Object Name
Write-Host "--- FRONTEND IMAGE REFERENCE AUDIT ---"
Write-Host "References found: $($results.Count)"
foreach ($item in $summary) { Write-Host "$($item.Name): $($item.Count)" }
Write-Host "Report: $outputPath"
