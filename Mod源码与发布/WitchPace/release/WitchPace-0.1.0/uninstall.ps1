param(
    [string]$GameRoot = '',
    [switch]$PurgeData
)
$ErrorActionPreference = 'Stop'
$ModName = 'WitchPace'

function Test-WitchPaceGameRunning([string]$Root) {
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
    if (-not [string]::IsNullOrWhiteSpace($env:WITCHPACE_GAME_ROOT)) { $GameRoot = $env:WITCHPACE_GAME_ROOT }
    else { $GameRoot = 'D:\steam\steamapps\common\魔女黏糊笔记' }
}
try { $root = [IO.Path]::GetFullPath($GameRoot) } catch { throw "游戏目录无效：$GameRoot" }
$pkgFile = Join-Path $root 'package.json'
if (-not (Test-Path -LiteralPath $pkgFile -PathType Leaf)) { throw "未找到游戏：$root（可传 -GameRoot 指定目录）" }
try { $pkg = [IO.File]::ReadAllText($pkgFile, [Text.Encoding]::UTF8) | ConvertFrom-Json } catch { throw "无法读取游戏 package.json：$($_.Exception.Message)" }
if ($null -eq $pkg -or [string]$pkg.name -cne 'cesghi-Game') { throw "目标不是《魔女黏糊笔记》的 GameCreator 运行目录（package.name=$($pkg.name)）。" }
if (Test-WitchPaceGameRunning $root) { throw '游戏仍在运行。请先正常退出游戏，再运行卸载器。' }

$stateDir = Join-Path $root 'witchpace'
$backupDir = Join-Path $stateDir 'install-backups'
$modFile = Join-Path $root 'mod.txt'
$modDir = Join-Path $root 'mod\WitchPace'
$target = Join-Path $modDir 'script.js'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
$changed = $false
$removedEntries = 0
if (Test-Path -LiteralPath $target) {
    if (-not (Test-Path -LiteralPath $target -PathType Leaf)) { throw "卸载目标不是普通文件，已停止：$target" }
}

if (Test-Path -LiteralPath $modFile) {
    if (-not (Test-Path -LiteralPath $modFile -PathType Leaf)) { throw "mod.txt 不是普通文件，已停止卸载：$modFile" }
    try { $lines = @([IO.File]::ReadAllLines($modFile, $utf8)) } catch { throw "无法读取 mod.txt：$($_.Exception.Message)" }
    $out = New-Object 'System.Collections.Generic.List[string]'
    foreach ($line in $lines) {
        if ($line -cmatch '^\s*WitchPace(?:[|/:].*)?\s*$') { $removedEntries++; continue }
        if ([string]::IsNullOrWhiteSpace($line)) { continue }
        $out.Add($line)
    }
    if ($removedEntries -gt 0) {
        [IO.Directory]::CreateDirectory($backupDir) | Out-Null
        Copy-Item -LiteralPath $modFile -Destination (Join-Path $backupDir "mod.txt-before-uninstall-$stamp.bak") -Force
        $lf = [string][char]10
        $text = $out.ToArray() -join $lf
        if ($out.Count -gt 0) { $text += $lf }
        [IO.File]::WriteAllText($modFile, $text, $utf8)
        $changed = $true
    }
}

if (Test-Path -LiteralPath $target -PathType Leaf) {
    Remove-Item -LiteralPath $target -Force
    $changed = $true
}
$leftovers = 0
if (Test-Path -LiteralPath $modDir -PathType Container) {
    $left = @(Get-ChildItem -LiteralPath $modDir -Force)
    if ($left.Count -eq 0) {
        Remove-Item -LiteralPath $modDir -Force
        $changed = $true
    } else { $leftovers = $left.Count }
}

if ($PurgeData) {
    if (Test-Path -LiteralPath $stateDir) {
        Remove-Item -LiteralPath $stateDir -Recurse -Force
        Write-Output "已按 -PurgeData 删除 $stateDir（设置、日志及全部 WitchPace 安装器备份）。"
    } else { Write-Output '未发现 witchpace 状态目录，无需额外清理。' }
} else {
    Write-Output '已保留 witchpace 文件夹中的设置与安装器备份；重装后仍可使用。'
}

if ($leftovers -gt 0) { Write-Output "WitchPace 目录仍有 $leftovers 项非本安装器文件，已原样保留：$modDir" }
if ($changed) {
    if ($removedEntries -gt 0) { Write-Output "WitchPace 已卸载：移除 mod/WitchPace/script.js 及 mod.txt 中 $removedEntries 条 WitchPace 条目；其他条目保持相对顺序，空行已忽略。" }
    else { Write-Output 'WitchPace 已卸载：已清理 mod/WitchPace/script.js 或空目录；mod.txt 无需改动。' }
    Write-Output '游戏原始文件、其他 Mod 条目、工坊内容与存档未改动；下次启动不再加载 WitchPace。'
} else { Write-Output '未发现 WitchPace 的脚本或 mod.txt 条目；没有改动游戏文件。' }
