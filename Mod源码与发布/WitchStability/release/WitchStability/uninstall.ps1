param(
    [string]$GameRoot = '',
    [switch]$PurgeBackups
)
$ErrorActionPreference = 'Stop'
$utf8Strict = New-Object System.Text.UTF8Encoding($false, $true)
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Test-WitchStabilityGameRunning([string]$Root) {
    foreach ($p in @(Get-Process -ErrorAction SilentlyContinue)) {
        $exe = $null
        try { $exe = $p.Path } catch { }
        if ([string]::IsNullOrWhiteSpace($exe)) { continue }
        try {
            $dir = [IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($exe)).TrimEnd('\')
            if ($dir -ieq $Root.TrimEnd('\')) { return $true }
        } catch { }
    }
    return $false
}

function Get-UniqueBackupDir([string]$Parent) {
    $base = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
    $candidate = Join-Path $Parent $base
    $suffix = 1
    while ([IO.Directory]::Exists($candidate) -or [IO.File]::Exists($candidate)) {
        $candidate = Join-Path $Parent ($base + '-' + $suffix)
        $suffix++
    }
    [IO.Directory]::CreateDirectory($candidate) | Out-Null
    return $candidate
}

function Write-Atomic([string]$Destination, [byte[]]$Bytes) {
    $dir = [IO.Path]::GetDirectoryName($Destination)
    $tmp = Join-Path $dir ('.witch-stability-' + [Guid]::NewGuid().ToString('N') + '.tmp')
    try {
        [IO.File]::WriteAllBytes($tmp, $Bytes)
        if ([IO.File]::Exists($Destination)) { [IO.File]::Replace($tmp, $Destination, [NullString]::Value) }
        else { [IO.File]::Move($tmp, $Destination) }
    } finally {
        if ([IO.File]::Exists($tmp)) { [IO.File]::Delete($tmp) }
    }
}

if ([string]::IsNullOrWhiteSpace($GameRoot)) {
    if (-not [string]::IsNullOrWhiteSpace($env:WITCHSTABILITY_GAME_ROOT)) { $GameRoot = $env:WITCHSTABILITY_GAME_ROOT }
    else { $GameRoot = 'D:\steam\steamapps\common\魔女黏糊笔记' }
}
$root = [IO.Path]::GetFullPath($GameRoot).TrimEnd('\')
$pkgFile = Join-Path $root 'package.json'
if (-not [IO.File]::Exists($pkgFile)) { throw "未找到游戏：$root（可将游戏目录拖到此 CMD，或传 -GameRoot）" }
try { $pkg = [IO.File]::ReadAllText($pkgFile, [Text.Encoding]::UTF8) | ConvertFrom-Json } catch { throw "无法读取游戏 package.json：$($_.Exception.Message)" }
if ($pkg.name -cne 'cesghi-Game') { throw "目标不是《魔女黏糊笔记》的 GameCreator 运行目录（package.name=$($pkg.name)）。" }
if (-not [IO.File]::Exists((Join-Path $root 'script.js'))) { throw '目标目录缺少游戏原始 script.js，已停止卸载。' }
if (Test-WitchStabilityGameRunning $root) { throw '游戏仍在运行。请先正常退出游戏，再运行卸载器（不要热卸载正在加载的 Mod）。' }

$modDir = Join-Path $root 'mod\WitchStability'
$target = Join-Path $modDir 'script.js'
$modFile = Join-Path $root 'mod.txt'
$backupRoot = Join-Path $root 'witch-stability\install-backups'
$removed = 0
$changed = $false
$backupDir = $null

# Surgical removal: delete only our own canonical lines (with their own line
# terminator). Other Mods, comments, whitespace, blank lines, BOM and line-ending
# bytes are written back exactly as read. No restore-from-backup overwrite here:
# later edits to other Mods must survive an uninstall.
if ([IO.File]::Exists($modFile)) {
    $raw = [IO.File]::ReadAllBytes($modFile)
    $bomOffset = 0
    if ($raw.Length -ge 3 -and $raw[0] -eq 0xEF -and $raw[1] -eq 0xBB -and $raw[2] -eq 0xBF) { $bomOffset = 3 }
    $text = $utf8Strict.GetString($raw, $bomOffset, $raw.Length - $bomOffset)
    $parts = [regex]::Split($text, '(\r\n|\n|\r)')
    $sb = New-Object System.Text.StringBuilder
    $i = 0
    while ($i -lt $parts.Length) {
        $line = $parts[$i]
        $term = ''
        if ($i + 1 -lt $parts.Length) { $term = $parts[$i + 1] }
        if ($line -cmatch '^[ \t]*WitchStability[ \t]*:[ \t]*(?:on|off)[ \t]*$') {
            $removed++
            # Skip this line and only its own terminator.
        } else {
            [void]$sb.Append($line)
            [void]$sb.Append($term)
        }
        $i += 2
    }
    if ($removed -gt 0) {
        [IO.Directory]::CreateDirectory($backupRoot) | Out-Null
        $backupDir = Get-UniqueBackupDir $backupRoot
        [IO.File]::Copy($modFile, (Join-Path $backupDir 'mod.txt.before-uninstall.bak'), $true)
        $newText = $sb.ToString()
        $bodyBytes = $utf8NoBom.GetBytes($newText)
        $newBytes = New-Object byte[] ($bomOffset + $bodyBytes.Length)
        [Array]::Copy($raw, 0, $newBytes, 0, $bomOffset)
        [Array]::Copy($bodyBytes, 0, $newBytes, $bomOffset, $bodyBytes.Length)
        if ($bodyBytes.Length -eq 0) {
            # The file contained only our entry (and maybe BOM): no file is the
            # same empty configuration for the loader.
            [IO.File]::Delete($modFile)
        } else { Write-Atomic $modFile $newBytes }
        $changed = $true
    }
}

if ([IO.File]::Exists($target)) {
    [IO.File]::Delete($target)
    $changed = $true
}
if ([IO.Directory]::Exists($modDir)) {
    $left = @(Get-ChildItem -LiteralPath $modDir -Force)
    if ($left.Count -eq 0) { [IO.Directory]::Delete($modDir, $false) }
    else { Write-Output "已保留 Mod 目录中不属于本观察哨的文件：$modDir" }
}

if ($PurgeBackups) {
    if ([IO.Directory]::Exists($backupRoot)) { [IO.Directory]::Delete($backupRoot, $true); Write-Output "已按 -PurgeBackups 清理备份：$backupRoot" }
    $stateRoot = Join-Path $root 'witch-stability'
    if ([IO.Directory]::Exists($stateRoot)) {
        $leftState = @(Get-ChildItem -LiteralPath $stateRoot -Force)
        if ($leftState.Count -eq 0) { [IO.Directory]::Delete($stateRoot, $false) }
    }
} elseif ($backupDir -ne $null) { Write-Output "卸载前 mod.txt 备份：$backupDir" }
elseif ([IO.Directory]::Exists($backupRoot)) { Write-Output "已保留既有安装备份：$backupRoot（如不再需要可手动删除；下次卸载可加 -PurgeBackups）" }

if ($changed) {
    Write-Output 'WitchStability 已卸载；下次启动不再加载。只移除了本 Mod 的脚本和入口，其他 Mod、游戏原文件与存档均未改动。'
    Write-Output '要重新启用：退出游戏后重新双击发布包中的安装 CMD。'
} else {
    Write-Output '未发现已安装的 WitchStability；没有改动游戏文件。'
    if ($removed -gt 0) { Write-Output "已移除入口 $removed 行。" }
}
