#requires -Version 5.1
# WitchReadability one-command rollback (ASCII-only; removes only this Mod's managed state).
[CmdletBinding()]
param([string]$GameRoot = '')
$ErrorActionPreference = 'Stop'
try {
  $owned = 'WitchReadability'
  $info = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'release-info.json'), (New-Object Text.UTF8Encoding($false))) | ConvertFrom-Json
  if (-not $GameRoot) { $GameRoot = $env:WITCH_READABILITY_GAME_ROOT }
  if (-not $GameRoot) { $GameRoot = [string]$info.defaultGameRoot }
  if (-not $GameRoot) { throw 'GAME_ROOT_REQUIRED' }
  $root = [IO.Path]::GetFullPath($GameRoot) -replace '[\\/]+$', ''
  if (-not (Test-Path -LiteralPath $root -PathType Container)) { throw ('GAME_ROOT_NOT_FOUND: ' + $root) }
  $modTxt = Join-Path $root 'mod.txt'
  $modDir = Join-Path $root 'mod'
  $uiMarker = Join-Path $root 'asset/image/UI'
  if (-not (Test-Path -LiteralPath $modDir -PathType Container) -or -not (Test-Path -LiteralPath $uiMarker -PathType Container)) { throw 'NOT_EXPECTED_GAME_LAYOUT' }
  function Sha256File([string]$Path) { return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant() }
  function Sha256Bytes([byte[]]$Bytes) { $h = [Security.Cryptography.SHA256]::Create(); try { return ([BitConverter]::ToString($h.ComputeHash($Bytes)) -replace '-', '').ToLowerInvariant() } finally { $h.Dispose() } }
  function Copy-Tree([string]$Source, [string]$Destination) {
    $base = [IO.Path]::GetFullPath($Source).TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar
    if (-not (Test-Path -LiteralPath $Destination)) { New-Item -ItemType Directory -Path $Destination -Force | Out-Null }
    foreach ($item in (Get-ChildItem -LiteralPath $Source -Force -Recurse)) {
      $rel = $item.FullName.Substring($base.Length)
      $dst = Join-Path $Destination $rel
      if ($item.PSIsContainer) { if (-not (Test-Path -LiteralPath $dst)) { New-Item -ItemType Directory -Path $dst -Force | Out-Null } }
      else { $p = Split-Path -Parent $dst; if (-not (Test-Path -LiteralPath $p)) { New-Item -ItemType Directory -Path $p -Force | Out-Null }; Copy-Item -LiteralPath $item.FullName -Destination $dst -Force }
    }
  }
  $targetDir = Join-Path $modDir $owned
  $targetScript = Join-Path $targetDir 'script.js'
  $rollback = Join-Path $targetDir '.rollback'
  $statePath = Join-Path $rollback 'state.json'
  if (-not (Test-Path -LiteralPath $statePath -PathType Leaf)) { Write-Output 'NOTHING_TO_ROLLBACK: no managed WitchReadability state; nothing changed'; exit 0 }
  $state = [IO.File]::ReadAllText($statePath, (New-Object Text.UTF8Encoding($false, $true))) | ConvertFrom-Json
  if ([string]$state.name -cne $owned -or [int]$state.format -ne 1) { throw 'INVALID_ROLLBACK_STATE' }
  if (Test-Path -LiteralPath $targetScript -PathType Leaf) {
    if ((Sha256File $targetScript) -ne ([string]$state.installedScriptSha256).ToLowerInvariant()) { throw 'FOREIGN_SCRIPT: script.js is not the installed revision; nothing changed' }
  }
  $originalModExisted = [bool]$state.originalModExisted
  $originalModTxtExisted = [bool]$state.originalModTxtExisted
  $backupModTxt = Join-Path $rollback 'original-mod.txt'
  $backupTree = Join-Path $rollback 'original-mod'
  if ($originalModTxtExisted -and -not (Test-Path -LiteralPath $backupModTxt -PathType Leaf)) { throw 'BACKUP_MISSING: original mod.txt; nothing changed' }
  if ($originalModExisted -and -not (Test-Path -LiteralPath $backupTree -PathType Container)) { throw 'BACKUP_MISSING: original Mod directory; nothing changed' }
  $running = @()
  try { $running = @(Get-CimInstance Win32_Process -ErrorAction Stop | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($root + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase) }) } catch { $running = @() }
  if ($running.Count -gt 0) { throw 'GAME_IS_RUNNING: close the game before rollback; nothing was changed' }
  $encoding = New-Object System.Text.UTF8Encoding($false, $true)
  if (Test-Path -LiteralPath $modTxt -PathType Leaf) {
    $currentBytes = [IO.File]::ReadAllBytes($modTxt)
    if ((Sha256Bytes $currentBytes) -eq ([string]$state.installedModTxtSha256).ToLowerInvariant()) {
      if ($originalModTxtExisted) { [IO.File]::WriteAllBytes($modTxt, [IO.File]::ReadAllBytes($backupModTxt)) } else { [IO.File]::Delete($modTxt) }
    } else {
      $currentText = $encoding.GetString($currentBytes)
      $ownLine = '^' + [regex]::Escape($owned) + '(?=[:|/])'
      $kept = New-Object Text.StringBuilder
      foreach ($m in [regex]::Matches($currentText, '[^\n]*(?:\n|$)')) {
        if ($m.Length -eq 0) { continue }
        $raw = $m.Value; $body = $raw.TrimEnd([char]10).TrimEnd([char]13)
        if ($body -cmatch $ownLine) { continue }
        [void]$kept.Append($raw)
      }
      $surgical = $kept.ToString()
      if ($surgical -cne $currentText) { [IO.File]::WriteAllBytes($modTxt, $encoding.GetBytes($surgical)) }
    }
  }
  $temp = Join-Path $modDir ('.WitchReadability.rollback.' + [Guid]::NewGuid().ToString('N'))
  Move-Item -LiteralPath $rollback -Destination $temp
  if (Test-Path -LiteralPath $targetDir) { Remove-Item -LiteralPath $targetDir -Recurse -Force }
  if ($originalModExisted) { Copy-Tree (Join-Path $temp 'original-mod') $targetDir }
  Remove-Item -LiteralPath $temp -Recurse -Force
  Write-Output ('ROLLED_BACK ' + $targetDir)
  Write-Output 'Other mod.txt entries were preserved. Restart the game if it was open in another way.'
} catch { [Console]::Error.WriteLine('WitchReadability rollback failed: ' + $_.Exception.Message); exit 1 }