Set-StrictMode -Version Latest
# Windows PowerShell 5.1 otherwise emits OEM/ANSI bytes for non-ASCII status paths.
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch { }
$script:DeckReadName = "DeckRead"
$script:DeckReadOwnRegex = "^DeckRead(?:\||/|:|$)"
$script:DeckReadDefaultRoot = "D:\steam\steamapps\common\魔女黏糊笔记"
$script:DeckReadUtf8 = New-Object System.Text.UTF8Encoding($false)
$script:DeckReadUtf8Strict = New-Object System.Text.UTF8Encoding($false,$true)

function Resolve-DeckReadGameRoot {
  param([string]$Requested)
  $candidate = $Requested
  if ([string]::IsNullOrWhiteSpace($candidate)) {
    if (-not [string]::IsNullOrWhiteSpace($env:WITCHDECKREAD_GAME_ROOT)) { $candidate = $env:WITCHDECKREAD_GAME_ROOT }
    else { $candidate = $script:DeckReadDefaultRoot }
  }
  $candidate = $candidate.Trim().Trim([char]34)
  if (-not (Test-Path -LiteralPath $candidate)) { throw "Game root does not exist: $candidate" }
  if (Test-Path -LiteralPath $candidate -PathType Leaf) { $candidate = Split-Path -Parent $candidate }
  $resolved = (Resolve-Path -LiteralPath $candidate).Path.TrimEnd([char]92,[char]47)
  foreach ($required in @("script.js","package.json")) {
    if (-not (Test-Path -LiteralPath (Join-Path $resolved $required) -PathType Leaf)) { throw "Not a game root (missing $required): $resolved" }
  }
  return $resolved
}

function Get-DeckReadBytesHash {
  param([AllowNull()][byte[]]$Bytes)
  if ($null -eq $Bytes) { return $null }
  $sha = [System.Security.Cryptography.SHA256]::Create()
  try { return ([BitConverter]::ToString($sha.ComputeHash($Bytes))).Replace("-","").ToLowerInvariant() } finally { $sha.Dispose() }
}

function Get-DeckReadFileState {
  param([string]$Path)
  if (Test-Path -LiteralPath $Path -PathType Container) { throw "Expected a file but found a directory: $Path" }
  if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return [pscustomobject][ordered]@{ Exists = $false; Sha256 = $null } }
  return [pscustomobject][ordered]@{ Exists = $true; Sha256 = (Get-DeckReadBytesHash ([System.IO.File]::ReadAllBytes($Path))) }
}

function Read-DeckReadModInfo {
  param([string]$ModPath)
  if (-not (Test-Path -LiteralPath $ModPath -PathType Leaf)) { return [pscustomobject][ordered]@{ Exists = $false; Raw = $null; Sha256 = $null; Lines = @() } }
  $raw = [System.IO.File]::ReadAllBytes($ModPath)
  try { $text = $script:DeckReadUtf8Strict.GetString($raw) } catch { throw "mod.txt is not valid UTF-8; refusing to rewrite it. $($_.Exception.Message)" }
  if ($text.Length -gt 0 -and $text[0] -eq [char]0xFEFF) { $text = $text.Substring(1) }
  $lines = @($text -split "`r`n|`n|`r")
  return [pscustomobject][ordered]@{ Exists = $true; Raw = $raw; Sha256 = (Get-DeckReadBytesHash $raw); Lines = $lines }
}

function Get-DeckReadOtherLines {
  param([string[]]$Lines)
  $kept = New-Object System.Collections.Generic.List[string]
  foreach ($line in @($Lines)) {
    if ($null -eq $line) { continue }
    if ($line.Trim().Length -eq 0) { continue }
    if ($line -match $script:DeckReadOwnRegex) { continue }
    $kept.Add($line)
  }
  return $kept.ToArray()
}

function ConvertTo-DeckReadModBytes {
  param([string[]]$Lines)
  $text = ((@($Lines) -join "`n") + "`n")
  return ,$script:DeckReadUtf8.GetBytes($text)
}

function Get-DeckReadPaths {
  param([string]$Root)
  return [pscustomobject][ordered]@{
    RawRoot = $Root
    ModTxt = (Join-Path $Root "mod.txt")
    Script = (Join-Path $Root "mod\DeckRead\script.js")
    ScriptDir = (Join-Path $Root "mod\DeckRead")
    BackupRoot = (Join-Path $Root "mod\.DeckRead-installer")
    SnapshotDir = (Join-Path $Root "mod\.DeckRead-installer\last-operation")
  }
}

function Assert-DeckReadGameStopped {
  param([string]$Root)
  $prefix = $Root.TrimEnd([char]92,[char]47) + "\"
  $running = @()
  foreach ($process in @(Get-Process)) {
    try { if ($process.Path -and $process.Path.StartsWith($prefix,[System.StringComparison]::OrdinalIgnoreCase)) { $running += ($process.ProcessName + ":" + $process.Id) } } catch { }
  }
  if ($running.Count -gt 0) { throw "Game is running under $Root ($($running -join ", ")). Exit it normally, then retry." }
}

function Write-DeckReadFileAtomic {
  param([string]$Path,[byte[]]$Bytes)
  $parent = Split-Path -Parent $Path
  if (-not (Test-Path -LiteralPath $parent -PathType Container)) { New-Item -ItemType Directory -Path $parent -Force | Out-Null }
  $temp = Join-Path $parent ("." + (Split-Path -Leaf $Path) + ".deckread-" + [guid]::NewGuid().ToString("N") + ".tmp")
  try {
    [System.IO.File]::WriteAllBytes($temp,$Bytes)
    Move-Item -LiteralPath $temp -Destination $Path -Force
  } finally { if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Force } }
}

function Remove-DeckReadEmptyDir {
  param([string]$Dir)
  if ((Test-Path -LiteralPath $Dir -PathType Container) -and @(Get-ChildItem -LiteralPath $Dir -Force).Count -eq 0) { Remove-Item -LiteralPath $Dir -Force }
}

function New-DeckReadSnapshot {
  param($Paths,$Before,$After,[string]$Action)
  if (Test-Path -LiteralPath $Paths.BackupRoot) { Remove-Item -LiteralPath $Paths.BackupRoot -Recurse -Force }
  New-Item -ItemType Directory -Path $Paths.SnapshotDir -Force | Out-Null
  if ($Before.ModTxtExists) { Copy-Item -LiteralPath $Paths.ModTxt -Destination (Join-Path $Paths.SnapshotDir "mod.txt.before") }
  if ($Before.ScriptExists) { Copy-Item -LiteralPath $Paths.Script -Destination (Join-Path $Paths.SnapshotDir "script.js.before") }
  $manifest = [pscustomobject][ordered]@{
    schema = 1; mod = "DeckRead"; action = $Action; atUtc = [DateTime]::UtcNow.ToString("o"); completed = $false; before = $Before; after = $After
  }
  [System.IO.File]::WriteAllBytes((Join-Path $Paths.SnapshotDir "manifest.json"),$script:DeckReadUtf8.GetBytes(($manifest | ConvertTo-Json -Depth 6)))
  return $manifest
}

function Complete-DeckReadSnapshot {
  param($Paths,$Manifest)
  $Manifest.completed = $true
  [System.IO.File]::WriteAllBytes((Join-Path $Paths.SnapshotDir "manifest.json"),$script:DeckReadUtf8.GetBytes(($Manifest | ConvertTo-Json -Depth 6)))
}

function Test-DeckReadRollbackAvailable {
  param($Paths)
  return (Test-Path -LiteralPath (Join-Path $Paths.SnapshotDir "manifest.json") -PathType Leaf)
}
