param(
    [string]$GameRoot = '',
    [switch]$Force
)
$ErrorActionPreference = 'Stop'
function Test-WitchQoLGameRunning([string]$Root) {
    # Never replace a loaded mod while the game is running. Child NW.js processes also count.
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
$source = Join-Path $PSScriptRoot 'mod\WitchQoL\script.js'
if (-not (Test-Path -LiteralPath $source -PathType Leaf)) { throw "安装包缺少 mod\WitchQoL\script.js，请完整解压后再运行。" }
if ((Get-Item -LiteralPath (Join-Path $root 'script.js') -ErrorAction SilentlyContinue).Length -lt 1000000) { throw '目标目录缺少游戏原始 script.js，已停止安装。' }
$sourceText = [IO.File]::ReadAllText($source, [Text.Encoding]::UTF8)
if ($sourceText -notmatch '^/\*! WitchQoL v(\d+\.\d+\.\d+) \| bundled from src/core\.js') { throw '安装包中的 WitchQoL 脚本不是正式构建，已停止安装。' }
$version = $Matches[1]
if (Test-WitchQoLGameRunning $root) { throw '游戏仍在运行。请先正常退出游戏，再运行安装器（不要热替换正在加载的 Mod）。' }
$stateDir = Join-Path $root 'witchqol'
$backupDir = Join-Path $stateDir 'install-backups'
[IO.Directory]::CreateDirectory($backupDir) | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
$modDir = Join-Path $root 'mod\WitchQoL'
$target = Join-Path $modDir 'script.js'
$modFile = Join-Path $root 'mod.txt'
if (Test-Path -LiteralPath $target -PathType Leaf) { Copy-Item -LiteralPath $target -Destination (Join-Path $backupDir "previous-WitchQoL-$stamp.js") -Force }
if (Test-Path -LiteralPath $modFile -PathType Leaf) { Copy-Item -LiteralPath $modFile -Destination (Join-Path $backupDir "mod.txt-$stamp.bak") -Force }
[IO.Directory]::CreateDirectory($modDir) | Out-Null
Copy-Item -LiteralPath $source -Destination $target -Force
$legacyHelper = Join-Path $modDir 'core-v020.bin'
if (Test-Path -LiteralPath $legacyHelper -PathType Leaf) { Remove-Item -LiteralPath $legacyHelper -Force }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$lines = if (Test-Path -LiteralPath $modFile -PathType Leaf) { [IO.File]::ReadAllLines($modFile, $utf8) } else { @() }
$out = New-Object 'System.Collections.Generic.List[string]'
# The native loader splices empty lines without stepping back, so a leading/blank
# line can skip the following mod. Keep one first entry and drop blank lines.
$out.Add('WitchQoL:on')
foreach ($line in $lines) {
    if ($line -cmatch '^\s*WitchQoL(?:[|/:].*)?\s*$') { continue }
    if ([string]::IsNullOrWhiteSpace($line)) { continue }
    $out.Add($line)
}
$text = if ($out.Count -eq 0) { '' } else { ($out.ToArray() -join "`n") + "`n" }
[IO.File]::WriteAllText($modFile, $text, $utf8)
$sha = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant()
Write-Output "WitchQoL v$version 已安装（尚未改动任何存档）。"
Write-Output "脚本：$target"
Write-Output "校验：SHA256 $sha"
Write-Output "入口：$modFile 已将 WitchQoL:on 置于首行（保留其他 Mod 的相对顺序，忽略空白行）"
Write-Output "安装器备份：$backupDir"
Write-Output '启动游戏后，右侧中部默认是可拖动的小齿轮（手札是实验性存档保护，不是加速工具）；点击或按 F8 展开手札，Esc 合上。按住齿轮拖到顺手的位置松手，或在手札顶部切换 完整 / 小图标 / 隐藏。设置、日志与快照在游戏目录的 witchqol 文件夹。'
Write-Output "卸载：powershell -ExecutionPolicy Bypass -File `"$PSScriptRoot\uninstall.ps1`" -GameRoot `"$root`""
