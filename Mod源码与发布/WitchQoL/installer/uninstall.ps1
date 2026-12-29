param(
    [string]$GameRoot = '',
    [switch]$PurgeData
)
$ErrorActionPreference = 'Stop'
function Test-WitchQoLGameRunning([string]$Root) {
    foreach ($p in @(Get-Process -ErrorAction SilentlyContinue)) {
        $exe = $null
        try { $exe = $p.Path } catch { }
        if ([string]::IsNullOrWhiteSpace($exe)) { continue }
        try { $dir = [IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($exe)).TrimEnd('\') } catch { continue }
        if ($dir -ieq $Root.TrimEnd('\')) { return $true }
    }
    return $false
}
if ([string]::IsNullOrWhiteSpace($GameRoot)) {
    if (-not [string]::IsNullOrWhiteSpace($env:WITCHQOL_GAME_ROOT)) { $GameRoot = $env:WITCHQOL_GAME_ROOT }
    else { $GameRoot = 'D:\steam\steamapps\common\魔女黏糊笔记' }
}
$root = [IO.Path]::GetFullPath($GameRoot)
$pkgFile = Join-Path $root 'package.json'
if (-not (Test-Path -LiteralPath $pkgFile -PathType Leaf)) { throw "未找到游戏：$root（可传 -GameRoot 指定目录）" }
try { $pkg = [IO.File]::ReadAllText($pkgFile, [Text.Encoding]::UTF8) | ConvertFrom-Json } catch { throw "无法读取游戏 package.json：$($_.Exception.Message)" }
if ($pkg.name -cne 'cesghi-Game') { throw "目标不是《魔女黏糊笔记》的 GameCreator 运行目录（package.name=$($pkg.name)）。" }
if (Test-WitchQoLGameRunning $root) { throw '游戏仍在运行。请先正常退出游戏，再运行卸载器。' }
$stateDir = Join-Path $root 'witchqol'
$backupDir = Join-Path $stateDir 'install-backups'
$modFile = Join-Path $root 'mod.txt'
$modDir = Join-Path $root 'mod\WitchQoL'
$target = Join-Path $modDir 'script.js'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
$changed = $false
if (Test-Path -LiteralPath $modFile -PathType Leaf) {
    $lines = [IO.File]::ReadAllLines($modFile, $utf8)
    $out = New-Object 'System.Collections.Generic.List[string]'
    $removed = 0
    foreach ($line in $lines) {
        if ($line -cmatch '^\s*WitchQoL(?:[|/:].*)?\s*$') { $removed++; continue }
        if (-not [string]::IsNullOrWhiteSpace($line)) { $out.Add($line) }
    }
    if ($removed -gt 0) {
        [IO.Directory]::CreateDirectory($backupDir) | Out-Null
        Copy-Item -LiteralPath $modFile -Destination (Join-Path $backupDir "mod.txt-before-uninstall-$stamp.bak") -Force
        $text = if ($out.Count -eq 0) { '' } else { ($out.ToArray() -join "`n") + "`n" }
        [IO.File]::WriteAllText($modFile, $text, $utf8)
        $changed = $true
    }
}
if (Test-Path -LiteralPath $target -PathType Leaf) { Remove-Item -LiteralPath $target -Force; $changed = $true }
$legacyHelper = Join-Path $modDir 'core-v020.bin'
if (Test-Path -LiteralPath $legacyHelper -PathType Leaf) { Remove-Item -LiteralPath $legacyHelper -Force; $changed = $true }
if (Test-Path -LiteralPath $modDir -PathType Container) {
    $left = @(Get-ChildItem -LiteralPath $modDir -Force)
    if ($left.Count -eq 0) { Remove-Item -LiteralPath $modDir -Force }
}
if ($PurgeData) { Remove-Item -LiteralPath $stateDir -Recurse -Force; Write-Output "已按 -PurgeData 删除 $stateDir（设置、日志和所有 WitchQoL 备份）。" }
else { Write-Output '已保留 witchqol 文件夹中的设置、日志和快照；重装后仍可使用。' }
if ($changed) { Write-Output 'WitchQoL 已卸载；下次启动不再加载，其他 Mod 条目和游戏存档未改动。' }
else { Write-Output '未发现已启用的 WitchQoL 安装；没有改动游戏文件。' }
