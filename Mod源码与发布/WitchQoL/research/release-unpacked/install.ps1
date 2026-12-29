param(
    [string]$GameRoot = '',
    [switch]$Force
)
$ErrorActionPreference = 'Stop'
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
$utf8 = New-Object System.Text.UTF8Encoding($false)
$lines = if (Test-Path -LiteralPath $modFile -PathType Leaf) { [IO.File]::ReadAllLines($modFile, $utf8) } else { @() }
$out = New-Object 'System.Collections.Generic.List[string]'
$found = $false
foreach ($line in $lines) {
    if ($line -cmatch '^\s*WitchQoL(?:[|/:].*)?\s*$') {
        if (-not $found) { $out.Add('WitchQoL:on'); $found = $true }
    } else { $out.Add($line) }
}
if (-not $found) { $out.Add('WitchQoL:on') }
$text = if ($out.Count -eq 0) { '' } else { ($out.ToArray() -join "`n") + "`n" }
[IO.File]::WriteAllText($modFile, $text, $utf8)
$sha = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant()
Write-Output 'WitchQoL v0.2.0 已安装（尚未改动任何存档）。'
Write-Output "脚本：$target"
Write-Output "校验：SHA256 $sha"
Write-Output "入口：$modFile 已写入 WitchQoL:on（保留其他 Mod 条目）"
Write-Output "安装器备份：$backupDir"
Write-Output '启动游戏后，右下角会出现「WitchQoL · 时光手札」入口；点击或按 F8 展开，Esc 合上。设置、日志与快照在游戏目录的 witchqol 文件夹。'
Write-Output "卸载：powershell -ExecutionPolicy Bypass -File `"$PSScriptRoot\uninstall.ps1`" -GameRoot `"$root`""
