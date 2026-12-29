[CmdletBinding()]
param([Parameter(Position=0)][string]$GameRoot,[switch]$DryRun)
$ErrorActionPreference = "Stop"
try {
  . (Join-Path $PSScriptRoot "DeckRead.Common.ps1")
  $root = Resolve-DeckReadGameRoot $GameRoot
  $paths = Get-DeckReadPaths $root
  $payload = Join-Path $PSScriptRoot "mod\DeckRead\script.js"
  if (-not (Test-Path -LiteralPath $payload -PathType Leaf)) { $payload = Join-Path (Split-Path -Parent $PSScriptRoot) "release\DeckRead\mod\DeckRead\script.js" }
  if (-not (Test-Path -LiteralPath $payload -PathType Leaf)) { throw "Package payload is missing. Keep mod/DeckRead/script.js beside the installer scripts." }
  if (-not $DryRun) { Assert-DeckReadGameStopped $root }
  $payloadBytes = [System.IO.File]::ReadAllBytes($payload)
  $payloadSha = Get-DeckReadBytesHash $payloadBytes
  $modInfo = Read-DeckReadModInfo $paths.ModTxt
  $other = @(Get-DeckReadOtherLines -Lines $modInfo.Lines)
  $newLines = [string[]]@("DeckRead:on") + $other
  $newBytes = ConvertTo-DeckReadModBytes -Lines $newLines
  $newModSha = Get-DeckReadBytesHash $newBytes
  $before = [pscustomobject][ordered]@{ ModTxtExists = [bool]$modInfo.Exists; ModTxtSha = $modInfo.Sha256; ScriptExists = (Test-Path -LiteralPath $paths.Script -PathType Leaf); ScriptSha = (Get-DeckReadFileState $paths.Script).Sha256 }
  $changedMod = ($modInfo.Sha256 -ne $newModSha)
  $changedScript = ((Test-Path -LiteralPath $paths.Script -PathType Leaf) -eq $false) -or ((Get-DeckReadFileState $paths.Script).Sha256 -ne $payloadSha)
  if (-not $changedMod -and -not $changedScript) {
    [pscustomobject][ordered]@{ status = "already-installed"; root = $root; scriptSha256 = $payloadSha; changed = @(); rollbackAvailable = (Test-DeckReadRollbackAvailable $paths) } | ConvertTo-Json -Depth 5 -Compress
    exit 0
  }
  $changes = [System.Collections.Generic.List[string]]::new()
  if ($changedMod) { $changes.Add("mod.txt") }
  if ($changedScript) { $changes.Add("mod/DeckRead/script.js") }
  if ($DryRun) {
    [pscustomobject][ordered]@{ status = "would-install"; root = $root; dryRun = $true; changed = $changes.ToArray(); scriptSha256 = $payloadSha; keptOtherEntries = $other.Count } | ConvertTo-Json -Depth 5 -Compress
    exit 0
  }
  $after = [pscustomobject][ordered]@{ ModTxtExists = $true; ModTxtSha = $newModSha; ScriptExists = $true; ScriptSha = $payloadSha }
  $manifest = New-DeckReadSnapshot -Paths $paths -Before $before -After $after -Action "install"
  if ($changedScript) { Write-DeckReadFileAtomic -Path $paths.Script -Bytes $payloadBytes }
  if ($changedMod) { Write-DeckReadFileAtomic -Path $paths.ModTxt -Bytes $newBytes }
  Complete-DeckReadSnapshot -Paths $paths -Manifest $manifest
  [pscustomobject][ordered]@{ status = "installed"; root = $root; changed = $changes.ToArray(); scriptSha256 = $payloadSha; keptOtherEntries = $other.Count; rollbackAvailable = $true } | ConvertTo-Json -Depth 5 -Compress
  exit 0
} catch { [Console]::Error.WriteLine("DeckRead installer: " + $_.Exception.Message); exit 1 }
