[CmdletBinding()]
param([Parameter(Position=0)][string]$GameRoot,[switch]$DryRun)
$ErrorActionPreference = "Stop"
try {
  . (Join-Path $PSScriptRoot "DeckRead.Common.ps1")
  $root = Resolve-DeckReadGameRoot $GameRoot
  $paths = Get-DeckReadPaths $root
  $manifestPath = Join-Path $paths.SnapshotDir "manifest.json"
  if (-not (Test-Path -LiteralPath $manifestPath -PathType Leaf)) { throw "No DeckRead rollback snapshot exists under $root." }
  if (-not $DryRun) { Assert-DeckReadGameStopped $root }
  $manifest = [System.IO.File]::ReadAllText($manifestPath,$script:DeckReadUtf8Strict) | ConvertFrom-Json
  if ($manifest.schema -ne 1 -or $manifest.mod -ne "DeckRead") { throw "Unrecognized rollback manifest; nothing changed." }
  if (-not [bool]$manifest.completed) { throw "The last DeckRead operation did not complete; automatic rollback refused. Backup files are preserved in $($paths.SnapshotDir)." }
  $currentMod = Get-DeckReadFileState $paths.ModTxt
  $currentScript = Get-DeckReadFileState $paths.Script
  if ($currentMod.Sha256 -cne $manifest.after.ModTxtSha -or $currentScript.Sha256 -cne $manifest.after.ScriptSha) { throw "mod.txt or DeckRead/script.js changed after the recorded operation. Refusing to overwrite; inspect or restore manually." }
  $modBackup = Join-Path $paths.SnapshotDir "mod.txt.before"
  $scriptBackup = Join-Path $paths.SnapshotDir "script.js.before"
  if ([bool]$manifest.before.ModTxtExists -and -not (Test-Path -LiteralPath $modBackup -PathType Leaf)) { throw "Rollback backup is missing mod.txt.before; nothing changed." }
  if ([bool]$manifest.before.ScriptExists -and -not (Test-Path -LiteralPath $scriptBackup -PathType Leaf)) { throw "Rollback backup is missing script.js.before; nothing changed." }
  $restoreMod = [bool]$manifest.before.ModTxtExists
  $restoreScript = [bool]$manifest.before.ScriptExists
  if ($DryRun) {
    [pscustomobject][ordered]@{ status = "would-rollback"; root = $root; dryRun = $true; undidAction = $manifest.action; restoreModTxt = $restoreMod; restoreInstalledScript = $restoreScript } | ConvertTo-Json -Depth 5 -Compress
    exit 0
  }
  if ($restoreScript) { Write-DeckReadFileAtomic -Path $paths.Script -Bytes ([System.IO.File]::ReadAllBytes($scriptBackup)) } else { [System.IO.File]::Delete($paths.Script); Remove-DeckReadEmptyDir $paths.ScriptDir }
  if ($restoreMod) { Write-DeckReadFileAtomic -Path $paths.ModTxt -Bytes ([System.IO.File]::ReadAllBytes($modBackup)) } else { [System.IO.File]::Delete($paths.ModTxt) }
  Remove-Item -LiteralPath $paths.BackupRoot -Recurse -Force
  [pscustomobject][ordered]@{ status = "rolled-back"; root = $root; undidAction = $manifest.action; restoredModTxt = $restoreMod; deckReadInstalled = $restoreScript; rollbackAvailable = $false } | ConvertTo-Json -Depth 5 -Compress
  exit 0
} catch { [Console]::Error.WriteLine("DeckRead rollback: " + $_.Exception.Message); exit 1 }
