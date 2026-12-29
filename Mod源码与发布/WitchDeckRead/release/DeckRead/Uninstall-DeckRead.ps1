[CmdletBinding()]
param([Parameter(Position=0)][string]$GameRoot,[switch]$DryRun,[switch]$PurgeBackup)
$ErrorActionPreference = "Stop"
try {
  . (Join-Path $PSScriptRoot "DeckRead.Common.ps1")
  $root = Resolve-DeckReadGameRoot $GameRoot
  $paths = Get-DeckReadPaths $root
  if (-not $DryRun) { Assert-DeckReadGameStopped $root }
  $modInfo = Read-DeckReadModInfo $paths.ModTxt
  $scriptState = Get-DeckReadFileState $paths.Script
  $other = @(Get-DeckReadOtherLines -Lines $modInfo.Lines)
  if ($other.Count -gt 0) { $outBytes = ConvertTo-DeckReadModBytes -Lines $other; $outSha = Get-DeckReadBytesHash $outBytes; $outExists = $true } else { $outBytes = $null; $outSha = $null; $outExists = $false }
  $changedMod = ($modInfo.Sha256 -ne $outSha)
  $changedScript = [bool]$scriptState.Exists
  if (-not $changedMod -and -not $changedScript) {
    $purged = $false
    if ($PurgeBackup -and -not $DryRun -and (Test-Path -LiteralPath $paths.BackupRoot)) { Remove-Item -LiteralPath $paths.BackupRoot -Recurse -Force; $purged = $true }
    [pscustomobject][ordered]@{ status = "already-uninstalled"; root = $root; changed = @(); keptOtherEntries = $other.Count; rollbackAvailable = (Test-DeckReadRollbackAvailable $paths); backupPurged = $purged } | ConvertTo-Json -Depth 5 -Compress
    exit 0
  }
  $changes = [System.Collections.Generic.List[string]]::new()
  if ($changedMod) { $changes.Add("mod.txt") }
  if ($changedScript) { $changes.Add("mod/DeckRead/script.js") }
  if ($DryRun) {
    [pscustomobject][ordered]@{ status = "would-uninstall"; root = $root; dryRun = $true; changed = $changes.ToArray(); keptOtherEntries = $other.Count; removeEmptyModTxt = (-not $outExists) } | ConvertTo-Json -Depth 5 -Compress
    exit 0
  }
  $before = [pscustomobject][ordered]@{ ModTxtExists = [bool]$modInfo.Exists; ModTxtSha = $modInfo.Sha256; ScriptExists = [bool]$scriptState.Exists; ScriptSha = $scriptState.Sha256 }
  $after = [pscustomobject][ordered]@{ ModTxtExists = $outExists; ModTxtSha = $outSha; ScriptExists = $false; ScriptSha = $null }
  $manifest = New-DeckReadSnapshot -Paths $paths -Before $before -After $after -Action "uninstall"
  if ($changedMod) { if ($outExists) { Write-DeckReadFileAtomic -Path $paths.ModTxt -Bytes $outBytes } else { [System.IO.File]::Delete($paths.ModTxt) } }
  if ($changedScript) { [System.IO.File]::Delete($paths.Script); Remove-DeckReadEmptyDir $paths.ScriptDir }
  Complete-DeckReadSnapshot -Paths $paths -Manifest $manifest
  $purged = $false
  if ($PurgeBackup) { if (Test-Path -LiteralPath $paths.BackupRoot) { Remove-Item -LiteralPath $paths.BackupRoot -Recurse -Force }; $purged = $true }
  [pscustomobject][ordered]@{ status = "uninstalled"; root = $root; changed = $changes.ToArray(); keptOtherEntries = $other.Count; removeEmptyModTxt = (-not $outExists); rollbackAvailable = (-not $purged); backupPurged = $purged } | ConvertTo-Json -Depth 5 -Compress
  exit 0
} catch { [Console]::Error.WriteLine("DeckRead uninstaller: " + $_.Exception.Message); exit 1 }
