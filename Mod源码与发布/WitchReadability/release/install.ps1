#requires -Version 5.1
# WitchReadability standalone installer (ASCII-only; writes only WitchReadability paths in GameRoot).
[CmdletBinding()]
param([string]$GameRoot = '')
$ErrorActionPreference = 'Stop'
try {
  $owned = 'WitchReadability'
  $info = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'release-info.json'), (New-Object Text.UTF8Encoding($false))) | ConvertFrom-Json
  if ([string]$info.name -cne $owned -or [string]$info.entry -cne ($owned + ':on')) { throw 'INVALID_RELEASE_INFO' }
  if (-not $GameRoot) { $GameRoot = $env:WITCH_READABILITY_GAME_ROOT }
  if (-not $GameRoot) { $GameRoot = [string]$info.defaultGameRoot }
  if (-not $GameRoot) { throw 'GAME_ROOT_REQUIRED' }
  $root = [IO.Path]::GetFullPath($GameRoot) -replace '[\\/]+$', ''
  if (-not (Test-Path -LiteralPath $root -PathType Container)) { throw ('GAME_ROOT_NOT_FOUND: ' + $root) }
  $modTxt = Join-Path $root 'mod.txt'
  $modDir = Join-Path $root 'mod'
  $uiMarker = Join-Path $root 'asset/image/UI'
  if (-not (Test-Path -LiteralPath $modTxt -PathType Leaf) -or -not (Test-Path -LiteralPath $modDir -PathType Container) -or -not (Test-Path -LiteralPath $uiMarker -PathType Container)) { throw 'NOT_EXPECTED_GAME_LAYOUT: mod.txt, mod/ and asset/image/UI/ directory are required' }
  $src = Join-Path $PSScriptRoot 'script.js'
  if (-not (Test-Path -LiteralPath $src -PathType Leaf)) { throw 'RELEASE_SCRIPT_MISSING' }
  function Sha256File([string]$Path) { return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant() }
  function Sha256Bytes([byte[]]$Bytes) { $h = [Security.Cryptography.SHA256]::Create(); try { return ([BitConverter]::ToString($h.ComputeHash($Bytes)) -replace '-', '').ToLowerInvariant() } finally { $h.Dispose() } }
  function Copy-Tree([string]$Source, [string]$Destination) {
    $base = [IO.Path]::GetFullPath($Source).TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar
    if (-not (Test-Path -LiteralPath $Destination)) { New-Item -ItemType Directory -Path $Destination -Force | Out-Null }
    foreach ($item in (Get-ChildItem -LiteralPath $Source -Force -Recurse)) {
      $rel = $item.FullName.Substring($base.Length)
      if ($rel -eq '.rollback' -or $rel.StartsWith('.rollback' + [IO.Path]::DirectorySeparatorChar)) { continue }
      $dst = Join-Path $Destination $rel
      if ($item.PSIsContainer) { if (-not (Test-Path -LiteralPath $dst)) { New-Item -ItemType Directory -Path $dst -Force | Out-Null } }
      else { $p = Split-Path -Parent $dst; if (-not (Test-Path -LiteralPath $p)) { New-Item -ItemType Directory -Path $p -Force | Out-Null }; Copy-Item -LiteralPath $item.FullName -Destination $dst -Force }
    }
  }
  $expected = ([string]$info.sha256).ToLowerInvariant()
  if ((Sha256File $src) -ne $expected) { throw 'RELEASE_CHECKSUM_MISMATCH: script.js is corrupt or edited' }
  $targetDir = Join-Path $modDir $owned
  $targetScript = Join-Path $targetDir 'script.js'
  $rollback = Join-Path $targetDir '.rollback'
  $statePath = Join-Path $rollback 'state.json'
  if (Test-Path -LiteralPath $statePath) {
    if ((Test-Path -LiteralPath $targetScript -PathType Leaf) -and ((Sha256File $targetScript) -eq $expected)) { Write-Output ('ALREADY_INSTALLED ' + $targetDir); exit 0 }
    throw 'ALREADY_MANAGED: rollback existing installation before changing its files'
  }
  if (Test-Path -LiteralPath $rollback) { throw 'UNMANAGED_ROLLBACK_FOLDER: inspect and move it away before installing' }
  $running = @()
  try { $running = @(Get-CimInstance Win32_Process -ErrorAction Stop | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($root + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase) }) } catch { $running = @() }
  if ($running.Count -gt 0) { throw 'GAME_IS_RUNNING: close the game before installing; nothing was written' }
  $encoding = New-Object System.Text.UTF8Encoding($false, $true)
  $originalModBytes = [IO.File]::ReadAllBytes($modTxt)
  $text = $encoding.GetString($originalModBytes)
  if ($text.Length -gt 0 -and [int]$text[0] -eq 0xFEFF) { $text = $text.Substring(1) }
  $ownLine = '^' + [regex]::Escape($owned) + '(?=[:|/])'
  $kept = New-Object Text.StringBuilder
  foreach ($m in [regex]::Matches($text, '[^\n]*(?:\n|$)')) {
    if ($m.Length -eq 0) { continue }
    $raw = $m.Value; $body = $raw.TrimEnd([char]10).TrimEnd([char]13)
    if ($body -cmatch $ownLine) { continue }
    [void]$kept.Append($raw)
  }
  $nl = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }
  $newModText = [string]$info.entry + $nl + $kept.ToString()
  $newModBytes = $encoding.GetBytes($newModText)
  $originalModExisted = $true
  $originalModExistedInDir = Test-Path -LiteralPath $targetDir -PathType Container
  $originalScriptExisted = Test-Path -LiteralPath $targetScript -PathType Leaf
  $originalScriptHash = if ($originalScriptExisted) { Sha256File $targetScript } else { '' }
  $originalModHash = Sha256Bytes $originalModBytes
  if (-not $originalModExistedInDir) { New-Item -ItemType Directory -Path $targetDir -Force | Out-Null }
  New-Item -ItemType Directory -Path $rollback -Force | Out-Null
  [IO.File]::WriteAllBytes((Join-Path $rollback 'original-mod.txt'), $originalModBytes)
  if ($originalModExistedInDir) { Copy-Tree $targetDir (Join-Path $rollback 'original-mod') }
  $state = [ordered]@{ format = 1; name = $owned; version = [string]$info.version; originalModTxtExisted = $originalModExisted; originalModTxtSha256 = $originalModHash; installedModTxtSha256 = (Sha256Bytes $newModBytes); originalModExisted = $originalModExistedInDir; originalScriptExisted = $originalScriptExisted; originalScriptSha256 = $originalScriptHash; installedScriptSha256 = $expected }
  [IO.File]::WriteAllText($statePath, ($state | ConvertTo-Json -Depth 4), (New-Object Text.UTF8Encoding($false)))
  $stagedScript = Join-Path $targetDir '.script.js.reading-new'
  [IO.File]::WriteAllBytes($stagedScript, [IO.File]::ReadAllBytes($src))
  [IO.File]::Copy($stagedScript, $targetScript, $true); [IO.File]::Delete($stagedScript)
  $stagedMod = Join-Path $root 'mod.txt.reading-new'
  [IO.File]::WriteAllBytes($stagedMod, $newModBytes)
  [IO.File]::Copy($stagedMod, $modTxt, $true); [IO.File]::Delete($stagedMod)
  if ((Sha256File $targetScript) -ne $expected -or (Sha256File $modTxt) -ne [string]$state.installedModTxtSha256) { throw 'VERIFY_FAILED: use uninstall.cmd to roll back' }
  Write-Output ('INSTALLED ' + $targetDir)
  Write-Output ('SHA256 ' + $expected)
  Write-Output 'Restart the game; set -GameRoot to target another copy.'
} catch { [Console]::Error.WriteLine('WitchReadability install failed: ' + $_.Exception.Message); exit 1 }