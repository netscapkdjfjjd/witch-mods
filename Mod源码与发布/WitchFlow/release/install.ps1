[CmdletBinding()]
param(
    [string]$GameDir = $env:WITCHFLOW_GAME_DIR
)

$ErrorActionPreference = 'Stop'
$modName = 'WitchFlow'
$manifestName = 'mod.txt'
$payload = Join-Path $PSScriptRoot 'WitchFlow\script.js'

if (-not (Test-Path -LiteralPath $payload -PathType Leaf)) {
    throw "Payload not found: $payload"
}

if ([string]::IsNullOrWhiteSpace($GameDir)) {
    $candidates = New-Object System.Collections.Generic.List[string]
    $candidates.Add('D:\steam\steamapps\common\魔女黏糊笔记')
    try {
        foreach ($process in Get-Process) {
            try {
                $exe = $process.Path
                if ($exe -and (Split-Path -Leaf $exe) -like '*魔女黏糊笔记*') {
                    $candidates.Add((Split-Path -Parent $exe))
                }
            } catch { }
        }
    } catch { }
    foreach ($candidate in $candidates) {
        if ((Test-Path -LiteralPath (Join-Path $candidate $manifestName) -PathType Leaf) -and
            (Test-Path -LiteralPath (Join-Path $candidate 'mod') -PathType Container)) {
            $GameDir = $candidate
            break
        }
    }
}

if ([string]::IsNullOrWhiteSpace($GameDir)) {
    throw 'Game folder not found. Pass -GameDir or set WITCHFLOW_GAME_DIR.'
}
$GameDir = $GameDir.TrimEnd('\')
$manifest = Join-Path $GameDir $manifestName
$modRoot = Join-Path $GameDir 'mod'
if (-not (Test-Path -LiteralPath $manifest -PathType Leaf)) { throw "Not a game folder (missing mod.txt): $GameDir" }
if (-not (Test-Path -LiteralPath $modRoot -PathType Container)) { throw "Not a game folder (missing mod folder): $GameDir" }

$utf8 = New-Object System.Text.UTF8Encoding($false)
$raw = [System.IO.File]::ReadAllText($manifest, [System.Text.Encoding]::UTF8)
$backup = $manifest + '.witchflow-original.bak'
if (-not (Test-Path -LiteralPath $backup -PathType Leaf)) {
    [System.IO.File]::WriteAllText($backup, $raw, $utf8)
}

$clean = $raw.TrimStart([char]0xFEFF)
$lines = @([System.Text.RegularExpressions.Regex]::Split($clean, "\r\n|\n|\r") | Where-Object { $_ -ne '' })
$kept = @($lines | Where-Object { $_ -notmatch '^\s*WitchFlow\s*:\s*(on|off)\s*$' })
# The stock loader evaluates entries in order and shares its loop variable `i`
# with evaluated scripts. AllAssets declares `var i` at top level and can stop
# that loop, so entries placed after it are never evaluated. Put WitchFlow
# first; keep every other entry in its original relative order.
$enabledLine = $modName + ':on'
$updated = @($enabledLine) + @($kept)
[System.IO.File]::WriteAllText($manifest, (($updated -join "`r`n") + "`r`n"), $utf8)

$targetDir = Join-Path $modRoot $modName
New-Item -ItemType Directory -Path $targetDir -Force | Out-Null
$target = Join-Path $targetDir 'script.js'
Copy-Item -LiteralPath $payload -Destination $target -Force
$srcHash = (Get-FileHash -LiteralPath $payload -Algorithm SHA256).Hash
$dstHash = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash
if ($srcHash -ne $dstHash) { throw 'Installed script hash mismatch.' }

Write-Host ("Installed {0} into {1}" -f $modName, $targetDir)
Write-Host ("Enabled in {0}. Restart the game to load it." -f $manifest)
Write-Host 'To roll back: run uninstall.cmd (or uninstall.ps1 -GameDir <path>).'
