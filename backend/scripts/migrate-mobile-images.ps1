param([switch]$Apply)

$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "../..")).Path
$mobile = Join-Path $root "mobile-app"
$csvPath = Join-Path $PSScriptRoot "central-image-mapping-report.csv"

$rows = Import-Csv $csvPath | Where-Object {
    $_.Source -eq "mobile" -and
    $_.MappingStatus -eq "URL_AVAILABLE" -and
    $_.SecureUrl.Trim() -match '^https://res\.cloudinary\.com/yvf288wf/'
}

$map = @{}
foreach ($row in $rows) {
    $local = $row.LocalPath.Trim() -replace '/', '\'
    $key = [IO.Path]::GetFullPath((Join-Path $root $local))
    $key = $key.ToLowerInvariant()
    $url = $row.SecureUrl.Trim()

    if ($map.ContainsKey($key) -and $map[$key] -ne $url) {
        throw "Conflicting mapping: $local"
    }
    $map[$key] = $url
}

# Add SHA256-recovered Cloudinary URLs
$recoveryPath = Join-Path $PSScriptRoot "mobile-url-recovery-audit.csv"
$recoveryRows = Import-Csv $recoveryPath
$recoveredCount = 0

foreach ($row in $recoveryRows) {
    if ($row.Status -ne "URL_RECOVERED" -or
        [string]::IsNullOrWhiteSpace($row.RecoveredUrl)) {
        continue
    }

    $local = $row.Image.Trim() -replace '/', '\'

    if ($local -match '(?i)stitchgrid-logo\.png$') {
        continue
    }

    $key = [IO.Path]::GetFullPath(
        (Join-Path $root $local)
    ).ToLowerInvariant()

    $url = $row.RecoveredUrl.Trim()

    if ($url -notmatch '^https://res\.cloudinary\.com/yvf288wf/') {
        throw "Invalid recovered URL: $local"
    }

    if ($map.ContainsKey($key) -and $map[$key] -ne $url) {
        throw "Conflicting recovered mapping: $local"
    }

    if (!$map.ContainsKey($key)) {
        $map[$key] = $url
        $recoveredCount++
    }
}

$extensions = @(".ts", ".tsx", ".js", ".jsx")
$files = Get-ChildItem $mobile -Recurse -File | Where-Object {
    $extensions -contains $_.Extension.ToLowerInvariant() -and
    $_.FullName -notmatch '\\(node_modules|\.expo|\.git|android|ios|dist|build)\\'
}

$pattern = 'require\(\s*(["''])(?<path>[^"'']+\.(?:png|jpe?g|webp|gif))\1\s*\)'
$results = @()
$totalMatched = 0
$totalUnmapped = 0
$backupRoot = Join-Path $PSScriptRoot ("mobile-image-migration-backup\" + (Get-Date -Format "yyyyMMdd-HHmmss"))

foreach ($file in $files) {
    $content = [IO.File]::ReadAllText($file.FullName)
    $matches = [regex]::Matches($content, $pattern)
    if ($matches.Count -eq 0) { continue }

    $updated = $content
    $fileMatched = 0
    $fileUnmapped = 0

    foreach ($match in $matches) {
        $relative = $match.Groups["path"].Value

        if ($relative -match '^(https?:|@/)') {
            $fileUnmapped++
            continue
        }

        $assetPath = [IO.Path]::GetFullPath(
            (Join-Path $file.DirectoryName $relative)
        ).ToLowerInvariant()

        if ($map.ContainsKey($assetPath)) {
            $replacement = '{ uri: "' + $map[$assetPath] + '" }'
            $updated = $updated.Replace($match.Value, $replacement)
            $fileMatched++
        } else {
            $fileUnmapped++
        }
    }

    $totalMatched += $fileMatched
    $totalUnmapped += $fileUnmapped

    $results += [PSCustomObject]@{
        File = $file.FullName.Substring($root.Length + 1)
        Total = $matches.Count
        Mapped = $fileMatched
        Unmapped = $fileUnmapped
    }

    if ($Apply -and $fileMatched -gt 0 -and $updated -ne $content) {
        $relativeFile = $file.FullName.Substring($mobile.Length + 1)
        $backupFile = Join-Path $backupRoot $relativeFile
        New-Item -ItemType Directory -Force -Path (Split-Path $backupFile) | Out-Null
        [IO.File]::Copy($file.FullName, $backupFile, $true)

        $bytes = [IO.File]::ReadAllBytes($file.FullName)
        $hasBom = $bytes.Length -ge 3 -and
            $bytes[0] -eq 239 -and $bytes[1] -eq 187 -and $bytes[2] -eq 191
        $encoding = New-Object System.Text.UTF8Encoding($hasBom)
        [IO.File]::WriteAllText($file.FullName, $updated, $encoding)
    }
}

$report = Join-Path $PSScriptRoot "mobile-image-migration-audit.csv"
$results | Export-Csv $report -NoTypeInformation -Encoding UTF8

"`nMODE: " + $(if ($Apply) { "APPLY" } else { "DRY RUN - NO FILES CHANGED" })
"Mapping assets: $($map.Count)"
"Matched require references: $totalMatched"
"Unmapped require references: $totalUnmapped"
"Files containing image references: $($results.Count)"
"Audit report: $report"

if ($Apply) { "Backup folder: $backupRoot" }

$results | Format-Table -AutoSize
