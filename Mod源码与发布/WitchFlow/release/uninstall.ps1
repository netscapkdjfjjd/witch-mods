[CmdletBinding()]
param(
    [string]$GameDir = $env:WITCHFLOW_GAME_DIR
)

$ErrorActionPreference = 'Stop'
$modName = 'WitchFlow'
$manifestName = 'mod.txt'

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

$utf8 = New-Object System.Text.UTF8Encoding($false)
$raw = [System.IO.File]::ReadAllText($manifest, [System.Text.Encoding]::UTF8)
$clean = $raw.TrimStart([char]0xFEFF)
$lines = @([System.Text.RegularExpressions.Regex]::Split($clean, "\r\n|\n|\r") | Where-Object { $_ -ne '' })
$kept = @($lines | Where-Object { $_ -notmatch '^\s*WitchFlow\s*:\s*(on|off)\s*$' })
$newText = if ($kept.Count -gt 0) { ($kept -join "`r`n") + "`r`n" } else { '' }
[System.IO.File]::WriteAllText($manifest, $newText, $utf8)

$targetDir = Join-Path $modRoot $modName
if (Test-Path -LiteralPath $targetDir -PathType Container) {
    Remove-Item -LiteralPath $targetDir -Recurse -Force
}

Write-Host ("Disabled {0} in {1}" -f $modName, $manifest)
Write-Host ("Removed {0}" -f $targetDir)
Write-Host 'Restart the game. Other mods were not changed.'
