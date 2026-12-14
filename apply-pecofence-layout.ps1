<#
.SYNOPSIS
    Reproduces the minimal Win11 PecoFence desktop layout on any Windows 11 PC.
.DESCRIPTION
    - Resolution/DPI adaptive via live `pecofence-cli monitor list` workArea
    - Objective app frequency ranking via running processes + pinned taskbar + BAM + Prefetch
    - Builds top-right rolled-up hover drawers (Folders / Documents) + bottom stacked short-over-long center-out icon rows
    - Optional safe Chinese renaming (.lnk shortcuts only; never touches raw .exe files)
    - Supports -DryRun for zero-mutation preview
.EXAMPLE
    pwsh -File .\apply-pecofence-layout.ps1 -InstallDir "D:\Program Files\PecoFence" -DryRun
.EXAMPLE
    pwsh -File .\apply-pecofence-layout.ps1 -InstallDir "D:\Program Files\PecoFence" -RenameToChinese
#>
[CmdletBinding()]
param(
    [string]$InstallDir = "D:\Program Files\PecoFence",
    [string]$PresetPath = (Join-Path $PSScriptRoot "pecofence-settings-preset.json"),
    [double]$TopRowShare = 0.35,
    [switch]$RenameToChinese,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$cli = Join-Path $InstallDir "pecofence-cli.exe"
if (-not (Test-Path $cli)) {
    throw "pecofence-cli.exe not found at: $cli. Please extract PecoFence portable or pass -InstallDir."
}

# 1. Verify PecoFence is running
$statusJson = & $cli status 2>&1
if ($LASTEXITCODE -ne 0) {
    throw "PecoFence is not running. Start pecofence.exe --portable first. Details: $statusJson"
}
$status = $statusJson | ConvertFrom-Json
Write-Host "[INFO] Connected to PecoFence v$($status.appVersion) (PID $($status.pid), RAM $([math]::Round($status.memoryMb,1)) MB)"

# Load preset JSON
if (-not (Test-Path $PresetPath)) {
    throw "Preset file not found: $PresetPath"
}
$preset = Get-Content $PresetPath -Raw -Encoding UTF8 | ConvertFrom-Json

# 2. Detect primary monitor usable workArea
$monitors = & $cli monitor list | ConvertFrom-Json
$mon = $monitors | Where-Object { $_.primary -eq $true } | Select-Object -First 1
if (-not $mon) { $mon = $monitors[0] }
$workX = [int]$mon.workArea.x
$workY = [int]$mon.workArea.y
$workW = [int]$mon.workArea.w
$workH = [int]$mon.workArea.h
Write-Host "[INFO] Primary monitor workArea: x=$workX y=$workY w=$workW h=$workH (full=$($mon.rect.w)x$($mon.rect.h))"

# 3. Collect real app usage signals on target PC (running, pinned, BAM, Prefetch)
$runningExes = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path } | ForEach-Object {
    [void]$runningExes.Add([System.IO.Path]::GetFileNameWithoutExtension($_.Path))
}

$pinnedNames = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
$tbDir = Join-Path $env:APPDATA "Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar"
if (Test-Path $tbDir) {
    Get-ChildItem $tbDir -Filter "*.lnk" -ErrorAction SilentlyContinue | ForEach-Object {
        [void]$pinnedNames.Add($_.BaseName)
    }
}

$bamMap = @{}
$bamRoot = 'HKLM:\SYSTEM\CurrentControlSet\Services\bam\State\UserSettings'
if (Test-Path $bamRoot) {
    Get-ChildItem $bamRoot -ErrorAction SilentlyContinue | ForEach-Object {
        $props = Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue
        if ($props) {
            $props.PSObject.Properties | Where-Object { $_.Value -is [byte[]] -and $_.Value.Length -ge 8 } | ForEach-Object {
                $ft = [BitConverter]::ToInt64($_.Value, 0)
                $dt = try { [DateTime]::FromFileTime($ft) } catch { $null }
                if ($dt -and $dt.Year -ge 2020) {
                    $bn = [System.IO.Path]::GetFileNameWithoutExtension($_.Name).ToLowerInvariant()
                    if (-not $bamMap.ContainsKey($bn) -or $dt -gt $bamMap[$bn]) { $bamMap[$bn] = $dt }
                }
            }
        }
    }
}

$pfMap = @{}
if (Test-Path "C:\Windows\Prefetch") {
    Get-ChildItem "C:\Windows\Prefetch\*.pf" -ErrorAction SilentlyContinue | ForEach-Object {
        $bn = (($_.BaseName -split '-')[0] -replace '\.EXE$','').ToLowerInvariant()
        if (-not $pfMap.ContainsKey($bn) -or $_.LastWriteTime -gt $pfMap[$bn]) { $pfMap[$bn] = $_.LastWriteTime }
    }
}

function Get-RecencyPoints([datetime]$dt, [double]$maxPts) {
    $days = ((Get-Date) - $dt).TotalDays
    if ($days -lt 0) { $days = 0 }
    if ($days -le 1) { return $maxPts }
    if ($days -le 7) { return [math]::Round($maxPts * 0.75, 1) }
    if ($days -le 30) { return [math]::Round($maxPts * 0.45, 1) }
    if ($days -le 90) { return [math]::Round($maxPts * 0.2, 1) }
    return [math]::Round($maxPts * 0.05, 1)
}

function Arrange-CenterOut([object[]]$arr) {
    $n = $arr.Count
    if ($n -le 1) { return $arr }
    $out = New-Object object[] $n
    $mid = [int][math]::Floor(($n - 1) / 2)
    $out[$mid] = $arr[0]
    $step = 1
    $idx = 1
    while ($idx -lt $n) {
        if ($mid + $step -lt $n -and $idx -lt $n) { $out[$mid + $step] = $arr[$idx]; $idx++ }
        if ($mid - $step -ge 0 -and $idx -lt $n) { $out[$mid - $step] = $arr[$idx]; $idx++ }
        $step++
    }
    return $out
}

# 4. Identify existing fences (supports both zh-CN and en-US default names)
$allFences = & $cli fence list --fields id,title,kind,itemCount | ConvertFrom-Json
$topRowTitle = $preset.fenceProfiles.bottomPyramidRows.topRowTitle
$botRowTitle = $preset.fenceProfiles.bottomPyramidRows.bottomRowTitle

$botFence = $allFences | Where-Object { $_.title -in @($botRowTitle, 'Programs', '应用程序') } | Select-Object -First 1
if (-not $botFence) {
    throw "Could not locate main programs fence ('$botRowTitle' or 'Programs')."
}
$botRowTitle = $botFence.title
$topFence = $allFences | Where-Object { $_.title -eq $topRowTitle } | Select-Object -First 1

$drawerFences = @()
foreach ($cand in @('文件夹', 'Folders', '文件与文档', 'Files & Documents', 'Documents')) {
    $df = $allFences | Where-Object { $_.title -eq $cand } | Select-Object -First 1
    if ($df -and ($drawerFences.id -notcontains $df.id)) { $drawerFences += $df }
}

# Gather all program items across topRow (if exists) + botRow
$progItems = @()
if ($topFence) {
    $progItems += (& $cli item list --fence $topFence.id --fields id,name,ext,kind,path,shortcutTarget | ConvertFrom-Json)
}
$progItems += (& $cli item list --fence $botFence.id --fields id,name,ext,kind,path,shortcutTarget | ConvertFrom-Json)

# Score every program item by objective evidence
$scored = foreach ($it in $progItems) {
    $exe = if ($it.shortcutTarget) {
        [System.IO.Path]::GetFileNameWithoutExtension($it.shortcutTarget).ToLowerInvariant()
    } else {
        ($it.name -replace '\.exe$','').ToLowerInvariant()
    }
    if ($exe -eq 'wscript' -and $it.name -match 'Antigravity|反重力') { $exe = 'antigravity' }

    $score = 0.0
    if ($runningExes.Contains($exe)) { $score += 100 }
    if ($pinnedNames.Contains($it.name) -or $pinnedNames.Contains($exe)) { $score += 60 }
    if ($bamMap.ContainsKey($exe)) { $score += Get-RecencyPoints $bamMap[$exe] 100 }
    if ($pfMap.ContainsKey($exe)) { $score += Get-RecencyPoints $pfMap[$exe] 60 }
    if ($it.name -match '此电脑|This PC') { $score += 55 }
    if ($it.name -match '微信|WeChat|QQ|Telegram|电报|Brave|Chrome|谷歌|勇敢') { $score += 25 }
    # Background hardware/security controllers rarely clicked manually
    if ($it.name -match 'MSI Center|微星|Myth\.Cool|散热|NVIDIA|显卡|火绒') { $score -= 180 }

    [PSCustomObject]@{
        Id    = $it.id
        Name  = $it.name
        Ext   = $it.ext
        Exe   = $exe
        Score = [math]::Round($score, 1)
    }
}

$ranked = $scored | Sort-Object @{Expression='Score';Descending=$true}, @{Expression='Name';Ascending=$true}
$totalCount = $ranked.Count
Write-Host "[INFO] Collected $totalCount program icons across bottom rows."

# Adaptive split: short top row (~35%) over long bottom row (~65%)
$maxColsPerRow = [math]::Max(8, [int][math]::Floor(($workW * $preset.fenceProfiles.bottomPyramidRows.placement.maxRowWidthRatio) / 73))
$topCount = if ($totalCount -le 10) {
    $totalCount
} else {
    $idealTop = [int][math]::Round($totalCount * $TopRowShare)
    $minTop = [math]::Max(4, $totalCount - $maxColsPerRow)
    [math]::Max($minTop, [math]::Min($idealTop, [int][math]::Floor($maxColsPerRow * 0.7)))
}
$botCount = $totalCount - $topCount

$topRanked = if ($topCount -gt 0) { @($ranked[0..($topCount - 1)]) } else { @() }
$botRanked = if ($botCount -gt 0) { @($ranked[$topCount..($totalCount - 1)]) } else { @() }

$topVisual = Arrange-CenterOut $topRanked
$botVisual = Arrange-CenterOut $botRanked

Write-Host "`n=== PLANNED FREQUENCY RANKING & PYRAMID LAYOUT ==="
Write-Host "Max columns per row for workW=${workW}px: $maxColsPerRow"
Write-Host "Row 1 ($topRowTitle, $topCount items, left -> center -> right):"
Write-Host ("  " + (($topVisual | ForEach-Object { "$($_.Name)($($_.Score))" }) -join ' | '))
if ($botCount -gt 0) {
    Write-Host "Row 2 ($botRowTitle, $botCount items, left -> center -> right):"
    Write-Host ("  " + (($botVisual | ForEach-Object { "$($_.Name)($($_.Score))" }) -join ' | '))
}
Write-Host "Top-right drawers detected: $(($drawerFences.title) -join ', ')"

# Detect optional left-column Cyberpunk HUD plugin fences
$hudSpecs = @(
    @{ Pattern='时钟|Clock';   Height=176 },
    @{ Pattern='天气|Weather'; Height=166 },
    @{ Pattern='监控|Monitor'; Height=224 }
)
$hudFences = @()
foreach ($hs in $hudSpecs) {
    $hf = $allFences | Where-Object { $_.title -match $hs.Pattern } | Select-Object -First 1
    if ($hf) { $hudFences += [PSCustomObject]@{ Id=$hf.id; Title=$hf.title; Height=$hs.Height } }
}
if ($hudFences.Count -gt 0) {
    Write-Host "Left-column Cyber HUD widgets detected: $(($hudFences.Title) -join ', ')"
}

# Plan optional Chinese renames (.lnk ONLY)
$chineseMap = @{}
$preset.optionalShortcutChineseMap.PSObject.Properties | ForEach-Object { $chineseMap[$_.Name] = $_.Value }
$plannedRenames = @()
if ($RenameToChinese) {
    foreach ($it in $progItems) {
        if ($it.ext -eq '.lnk') {
            foreach ($k in $chineseMap.Keys) {
                if ($it.name -eq $k -or ($k -eq 'IntelliJ IDEA' -and $it.name -like 'IntelliJ IDEA*')) {
                    $plannedRenames += [PSCustomObject]@{ Id=$it.id; Old=$it.name; New=$chineseMap[$k] }
                    break
                }
            }
        }
    }
    Write-Host "`nPlanned safe .lnk renames ($($plannedRenames.Count)):"
    foreach ($r in $plannedRenames) { Write-Host "  $($r.Old) -> $($r.New)" }
}

if ($DryRun) {
    Write-Host "`n[DRY-RUN] Preview complete. Zero changes were made. Re-run without -DryRun to apply."
    exit 0
}

# ==============================================================================
# 5. APPLY GLOBAL SETTINGS
# ==============================================================================
Write-Host "`n>>> Applying global settings..."
foreach ($prop in $preset.globalSettings.PSObject.Properties) {
    $val = if ($null -eq $prop.Value) { "null" } elseif ($prop.Value -is [bool]) { $prop.Value.ToString().ToLowerInvariant() } else { [string]$prop.Value }
    & $cli settings set $prop.Name $val | Out-Null
}

# ==============================================================================
# 6. CONFIGURE TOP-RIGHT ROLLED-UP DRAWERS
# ==============================================================================
Write-Host ">>> Configuring top-right drawers..."
$drawerCfg = $preset.fenceProfiles.topDrawers
$cursorRight = $workX + $workW - [int]$drawerCfg.placement.rightMarginPx
# Place from right to left so they stay neatly aligned to top-right
$reversedDrawers = @($drawerFences)
[array]::Reverse($reversedDrawers)
foreach ($df in $reversedDrawers) {
    foreach ($opt in $drawerCfg.options.PSObject.Properties) {
        if ($opt.Name -eq 'rolledUp') { continue }
        $v = if ($opt.Value -is [bool]) { $opt.Value.ToString().ToLowerInvariant() } else { [string]$opt.Value }
        & $cli fence set $df.id $opt.Name $v | Out-Null
    }
    $targetW = [math]::Max(240, [math]::Min(420, [int]($df.itemCount * 68 + 60)))
    & $cli fence resize $df.id --w $targetW | Out-Null
    & $cli fence fit $df.id | Out-Null
    $xPos = [int]($cursorRight - $targetW)
    & $cli fence move $df.id --x $xPos --y ([int]$drawerCfg.placement.y) | Out-Null
    & $cli fence roll $df.id | Out-Null
    $cursorRight = $xPos - [int]$drawerCfg.placement.gapBetweenDrawersPx
}

# ==============================================================================
# 7. CONFIGURE BOTTOM PYRAMID ROWS (HIGH-FREQ TOP + REST BOTTOM)
# ==============================================================================
Write-Host ">>> Configuring bottom stacked transparent rows..."
$rowOpts = $preset.fenceProfiles.bottomPyramidRows.options
$rowPlace = $preset.fenceProfiles.bottomPyramidRows.placement

if ($botCount -gt 0 -and -not $topFence) {
    & $cli fence create --title $topRowTitle --rect "$($workX + 200),$($workY + $workH - 250),900,120" | Out-Null
    $topFence = (& $cli fence list --fields id,title | ConvertFrom-Json) | Where-Object { $_.title -eq $topRowTitle } | Select-Object -First 1
}

$activeRows = if ($botCount -gt 0) { @($topFence.id, $botFence.id) } else { @($botFence.id) }
foreach ($fid in $activeRows) {
    foreach ($opt in $rowOpts.PSObject.Properties) {
        if ($opt.Name -eq 'rolledUp') { continue }
        $v = if ($opt.Value -is [bool]) { $opt.Value.ToString().ToLowerInvariant() } else { [string]$opt.Value }
        & $cli fence set $fid $opt.Name $v | Out-Null
    }
    & $cli fence unroll $fid | Out-Null
}

# Move items to their respective rows
if ($botCount -gt 0) {
    $topIds = @($topVisual | ForEach-Object { $_.Id })
    $botIds = @($botVisual | ForEach-Object { $_.Id })
    & $cli item move @topIds --to $topFence.id | Out-Null
    & $cli item move @botIds --to $botFence.id | Out-Null
}

# Size widths dynamically so each row fits on 1 row cleanly
function Fit-SingleRow([string]$fid, [int]$count, [int]$maxW) {
    $w = [math]::Min($maxW, [math]::Max(360, $count * 73 + 50))
    & $cli fence resize $fid --w $w | Out-Null
    & $cli fence fit $fid | Out-Null
    $info = & $cli fence get $fid | ConvertFrom-Json
    while ($info.fit.rows -gt 1 -and $w + 80 -le $maxW) {
        $w += 80
        & $cli fence resize $fid --w $w | Out-Null
        & $cli fence fit $fid | Out-Null
        $info = & $cli fence get $fid | ConvertFrom-Json
    }
    return $info
}

$maxAllowedW = [int][math]::Floor($workW * $rowPlace.maxRowWidthRatio)
$fBotInfo = Fit-SingleRow $botFence.id ([math]::Max(1, $botCount)) $maxAllowedW
$fTopInfo = if ($botCount -gt 0) { Fit-SingleRow $topFence.id $topCount $maxAllowedW } else { $null }

$botY = [int]($workY + $workH - [int]$rowPlace.bottomMarginPx - $fBotInfo.rect.h)
$botX = [int][math]::Round($workX + ($workW - $fBotInfo.rect.w) / 2)
if ($fTopInfo) {
    $topY = [int]($botY - $fTopInfo.rect.h - [int]$rowPlace.gapBetweenRowsPx)
    $topX = [int][math]::Round($workX + ($workW - $fTopInfo.rect.w) / 2)
}

# ==============================================================================
# 8. WRITE EXACT CENTER-OUT manualIndex VIA SAFE EXPORT -> IMPORT
# ==============================================================================
Write-Host ">>> Applying center-out manualIndex order..."
$tmpExp = Join-Path $env:TEMP "pecofence_kit_exp.json"
$tmpImp = Join-Path $env:TEMP "pecofence_kit_imp.json"
& $cli config export $tmpExp | Out-Null
$cfg = Get-Content $tmpExp -Raw -Encoding UTF8 | ConvertFrom-Json

function Set-FenceManualOrder($fenceObj, [string[]]$orderedIds) {
    $refMap = @{}
    foreach ($ref in $fenceObj.items) { $refMap[$ref.itemId] = $ref }
    $newRefs = New-Object System.Collections.ArrayList
    $pos = 0
    foreach ($id in $orderedIds) {
        if ($refMap.ContainsKey($id)) {
            $r = $refMap[$id]
            $r.manualIndex = $pos
            [void]$newRefs.Add($r)
            $refMap.Remove($id)
            $pos++
        }
    }
    foreach ($rem in $refMap.Values) {
        $rem.manualIndex = $pos
        [void]$newRefs.Add($rem)
        $pos++
    }
    $fenceObj.items = @($newRefs)
}

$topIdList = @($topVisual | ForEach-Object { $_.Id })
$botIdList = if ($botCount -gt 0) { @($botVisual | ForEach-Object { $_.Id }) } else { $topIdList }

foreach ($prop in $cfg.layouts.PSObject.Properties) {
    foreach ($f in $prop.Value.fences) {
        if ($botCount -gt 0 -and $f.id -eq $topFence.id) { Set-FenceManualOrder $f $topIdList }
        elseif ($f.id -eq $botFence.id) { Set-FenceManualOrder $f $botIdList }
    }
}

$jsonOut = $cfg | ConvertTo-Json -Depth 30
[System.IO.File]::WriteAllText($tmpImp, $jsonOut, (New-Object System.Text.UTF8Encoding($false)))
& $cli config import $tmpImp | Out-Null
Remove-Item $tmpExp, $tmpImp -Force -ErrorAction SilentlyContinue

# IMPORTANT: Re-apply exact screen coordinates AFTER config import (prevents left-taskbar X offset bug)
& $cli fence move $botFence.id --x $botX --y $botY | Out-Null
if ($fTopInfo) {
    & $cli fence move $topFence.id --x $topX --y $topY | Out-Null
}

# Align optional left-column Cyberpunk HUD widgets (if installed by user)
if ($hudFences.Count -gt 0) {
    Write-Host ">>> Aligning $($hudFences.Count) left-column Cyber HUD widget(s)..."
    $hudX = $workX + 36
    $hudY = $workY + 32
    $hudW = 380
    $hudGap = 8
    foreach ($hf in $hudFences) {
        & $cli fence set $hf.Id opacity transparent | Out-Null
        & $cli fence set $hf.Id transparentOnHover true | Out-Null
        & $cli fence set $hf.Id titleOnHover never | Out-Null
        & $cli fence resize $hf.Id --w $hudW --h $hf.Height | Out-Null
        & $cli fence move $hf.Id --x $hudX --y $hudY | Out-Null
        $hudY += $hf.Height + $hudGap
    }
}

# ==============================================================================
# 9. OPTIONAL SAFE CHINESE SHORTCUT RENAMING (.lnk ONLY)
# ==============================================================================
if ($RenameToChinese -and $plannedRenames.Count -gt 0) {
    Write-Host ">>> Renaming $($plannedRenames.Count) .lnk shortcuts to Chinese..."
    foreach ($r in $plannedRenames) {
        & $cli item rename $r.Id $r.New 2>&1 | Out-Null
    }
}

# ==============================================================================
# 10. SNAPSHOT + EXPORT BACKUP + VERIFICATION
# ==============================================================================
$dateTag = (Get-Date).ToString("yyyy-MM-dd")
$snapName = "minimal-desktop-$dateTag"
$backupFile = Join-Path (Join-Path $InstallDir "config") "pecofence-saved-$dateTag.json"

& $cli snapshot save $snapName | Out-Null
& $cli config export $backupFile | Out-Null

Write-Host "`n=== VERIFICATION SUMMARY ==="
& $cli fence list --fields title,rect,fit,rolledUp,iconAlign,opacity
Write-Host "Saved snapshot: $snapName"
Write-Host "Exported backup: $backupFile"
