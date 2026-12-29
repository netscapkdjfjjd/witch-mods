param(
    [string]$GameRoot = '',
    [switch]$Force
)
$ErrorActionPreference = 'Stop'
$ExpectedVersion = '0.1.0'
$ModName = 'WitchPace'

function Test-WitchPaceGameRunning([string]$Root) {
    # Match executable directories, not window titles: NW.js helper children count too.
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

$originalScript = Join-Path $root 'script.js'
$originalItem = Get-Item -LiteralPath $originalScript -ErrorAction SilentlyContinue
if ($null -eq $originalItem -or $originalItem.PSIsContainer -or $originalItem.Length -lt 1000000) { throw '目标目录缺少完整的游戏原始 script.js，已停止安装。' }

$utf8 = New-Object System.Text.UTF8Encoding($false)
$source = Join-Path $PSScriptRoot 'mod\WitchPace\script.js'
if (-not (Test-Path -LiteralPath $source -PathType Leaf)) { throw '安装包缺少 mod\WitchPace\script.js，请完整解压后再运行。' }
try { $sourceText = [IO.File]::ReadAllText($source, $utf8) } catch { throw "无法读取 WitchPace 发布脚本：$($_.Exception.Message)" }
$header = [regex]::Match($sourceText, '\A/\*! WitchPace v(\d+\.\d+\.\d+) \|[^\r\n]*\*/\r?\n')
if (-not $header.Success) { throw '安装包中的 WitchPace 脚本缺少正式发布头，不是正式构建，已停止安装。' }
$version = $header.Groups[1].Value
if ($version -cne $ExpectedVersion) { throw "安装包脚本版本 v$version 与本安装器期望的 v$ExpectedVersion 不一致，已停止安装。" }

if (Test-WitchPaceGameRunning $root) { throw '游戏仍在运行。请先正常退出游戏，再运行安装器（不要热替换正在加载的 Mod）。' }

$stateDir = Join-Path $root 'witchpace'
$backupDir = Join-Path $stateDir 'install-backups'
$modDir = Join-Path $root 'mod\WitchPace'
$target = Join-Path $modDir 'script.js'
$modFile = Join-Path $root 'mod.txt'
if (Test-Path -LiteralPath $target) {
    if (-not (Test-Path -LiteralPath $target -PathType Leaf)) { throw "目标路径不是普通文件，已停止安装：$target" }
}
if (Test-Path -LiteralPath $modFile) {
    if (-not (Test-Path -LiteralPath $modFile -PathType Leaf)) { throw "mod.txt 不是普通文件，已停止安装：$modFile" }
}

[IO.Directory]::CreateDirectory($backupDir) | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
if (Test-Path -LiteralPath $target -PathType Leaf) { Copy-Item -LiteralPath $target -Destination (Join-Path $backupDir "previous-WitchPace-$stamp.js") -Force }
if (Test-Path -LiteralPath $modFile -PathType Leaf) { Copy-Item -LiteralPath $modFile -Destination (Join-Path $backupDir "mod.txt-$stamp.bak") -Force }

[IO.Directory]::CreateDirectory($modDir) | Out-Null
Copy-Item -LiteralPath $source -Destination $target -Force
$sourceSha = (Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLowerInvariant()
$targetSha = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant()
if ($targetSha -cne $sourceSha) { throw "复制后校验失败。旧文件备份在：$backupDir" }

$lines = @()
if (Test-Path -LiteralPath $modFile -PathType Leaf) {
    try { $lines = @([IO.File]::ReadAllLines($modFile, $utf8)) } catch { throw "无法读取 mod.txt：$($_.Exception.Message)" }
}
$out = New-Object 'System.Collections.Generic.List[string]'
# The native loader removes blank lines with an index bug; keep the first entry valid.
# Replace every spelling of our own entry with one enabled first line. Other lines stay verbatim.
$out.Add('WitchPace:on')
foreach ($line in $lines) {
    if ($line -cmatch '^\s*WitchPace(?:[|/:].*)?\s*$') { continue }
    if ([string]::IsNullOrWhiteSpace($line)) { continue }
    $out.Add($line)
}
$lf = [string][char]10
$text = $out.ToArray() -join $lf
if ($out.Count -gt 0) { $text += $lf }
[IO.File]::WriteAllText($modFile, $text, $utf8)

Write-Output "WitchPace v$version 已安装（未改动游戏原始 script.js、工坊内容、其他 Mod 或存档）。"
Write-Output "脚本：$target"
Write-Output "校验：SHA256 $targetSha"
Write-Output "入口：$modFile 已将 WitchPace:on 置于首行（合并重复的 WitchPace 条目、移除空白行，其他条目保持相对顺序）"
Write-Output "安装器备份：$backupDir"
Write-Output '默认档位为「原生」。启动游戏后，在原生设置界面找到 WitchPace 的出牌节奏选项，按需切换；不同档位只是实验性的播放节奏设置。'
Write-Output "设置位于：$stateDir"
$uninstallScript = Join-Path $PSScriptRoot 'uninstall.ps1'
Write-Output ('卸载：powershell.exe -NoProfile -ExecutionPolicy Bypass -File "{0}" -GameRoot "{1}"' -f $uninstallScript, $root)
