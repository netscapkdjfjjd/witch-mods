param(
    [string]$GameRoot = ''
)
$ErrorActionPreference = 'Stop'
$utf8Strict = New-Object System.Text.UTF8Encoding($false, $true)
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Test-WitchStabilityGameRunning([string]$Root) {
    # Best-effort check: never replace a loaded Mod while its game is running.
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
$originalScript = Join-Path $root 'script.js'
if (-not [IO.File]::Exists($originalScript) -or (Get-Item -LiteralPath $originalScript).Length -lt 1000000) { throw '目标目录缺少游戏原始 script.js，已停止安装。' }

$source = Join-Path $PSScriptRoot 'mod\WitchStability\script.js'
if (-not [IO.File]::Exists($source)) { throw '安装包缺少 mod\WitchStability\script.js，请完整解压后再运行。' }
$manifestFile = Join-Path $PSScriptRoot 'install-manifest.json'
if (-not [IO.File]::Exists($manifestFile)) { throw '安装包缺少 install-manifest.json，请使用完整发布包。' }
try { $manifest = [IO.File]::ReadAllText($manifestFile, [Text.Encoding]::UTF8) | ConvertFrom-Json } catch { throw "安装清单损坏：$($_.Exception.Message)" }
if ($manifest.name -cne 'WitchStability' -or $manifest.version -notmatch '^[0-9]+\.[0-9]+\.[0-9]+$' -or $manifest.sha256 -notmatch '^[0-9a-fA-F]{64}$') { throw '安装清单的 Mod 标识、版本或校验值无效。' }
$sourceBytes = [IO.File]::ReadAllBytes($source)
$sourceHash = (Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLowerInvariant()
if ($sourceHash -cne $manifest.sha256.ToLowerInvariant()) { throw '载荷 SHA256 与安装清单不符，发布包可能损坏，请重新解压；尚未改动游戏目录。' }
$sourceText = $utf8NoBom.GetString($sourceBytes)
if ($sourceText -cnotmatch ('^/\*! WitchStability v' + [regex]::Escape([string]$manifest.version) + ' — standalone, read-only battle observer\.')) { throw '载荷不是对应版本的正式构建，已停止安装。' }
if ($sourceText -cnotmatch 'WitchStabilityRuntime') { throw '载荷缺少预期的只读运行时，已停止安装。' }
if (Test-WitchStabilityGameRunning $root) { throw '游戏仍在运行。请先正常退出游戏，再运行安装器（不要热替换正在加载的 Mod）。' }

$modDir = Join-Path $root 'mod\WitchStability'
$target = Join-Path $modDir 'script.js'
$modFile = Join-Path $root 'mod.txt'

# Read mod.txt as bytes. Only our own canonical entry may be added. Everything
# already in the file (other Mods, comments, blank lines, BOM, CR/LF) is kept
# byte-for-byte; in particular we do not "clean up" entries owned by others.
$modExists = [IO.File]::Exists($modFile)
$raw = New-Object byte[] 0
$bomOffset = 0
$text = ''
if ($modExists) {
    $raw = [IO.File]::ReadAllBytes($modFile)
    if ($raw.Length -ge 3 -and $raw[0] -eq 0xEF -and $raw[1] -eq 0xBB -and $raw[2] -eq 0xBF) { $bomOffset = 3 }
    $text = $utf8Strict.GetString($raw, $bomOffset, $raw.Length - $bomOffset)
}
$nl = "`r`n"
if ($text.Contains("`r`n")) { $nl = "`r`n" }
elseif ($text.Contains("`n")) { $nl = "`n" }
elseif ($text.Contains("`r")) { $nl = "`r" }
$lines = [regex]::Split($text, '\r\n|\n|\r')
$ownLines = @($lines | Where-Object { $_ -cmatch '^[ \t]*WitchStability[ \t]*:' })
$entryEnabled = $false
foreach ($line in $ownLines) {
    if ($line -ceq 'WitchStability:on') { $entryEnabled = $true; continue }
    throw "mod.txt 已存在非安装器写入的条目「$line」。为避免覆盖手动设置，安装停止；请自行改为 WitchStability:on 或删除该行后重试。"
}
$entryBytes = $utf8NoBom.GetBytes('WitchStability:on' + $nl)
$newModBytes = $null
if (-not $entryEnabled) {
    $newModBytes = New-Object byte[] ($bomOffset + $entryBytes.Length + ($raw.Length - $bomOffset))
    [Array]::Copy($raw, 0, $newModBytes, 0, $bomOffset)
    [Array]::Copy($entryBytes, 0, $newModBytes, $bomOffset, $entryBytes.Length)
    [Array]::Copy($raw, $bomOffset, $newModBytes, $bomOffset + $entryBytes.Length, $raw.Length - $bomOffset)
}

$scriptChanged = $true
if ([IO.File]::Exists($target)) {
    $oldHash = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($oldHash -ceq $sourceHash) { $scriptChanged = $false }
}
$modChanged = (-not $entryEnabled)

# A backup is written before the first mutation, in our own state folder rather
# than inside the Mod directory, so uninstall does not destroy rollback data.
$backupDir = $null
if ($scriptChanged -or $modChanged) {
    $backupRoot = Join-Path $root 'witch-stability\install-backups'
    [IO.Directory]::CreateDirectory($backupRoot) | Out-Null
    $backupDir = Get-UniqueBackupDir $backupRoot
    if ([IO.File]::Exists($target)) { [IO.File]::Copy($target, (Join-Path $backupDir 'script.js.before-install.bak'), $true) }
    if ($modChanged -and $modExists) { [IO.File]::Copy($modFile, (Join-Path $backupDir 'mod.txt.before-install.bak'), $true) }
    $record = [ordered]@{
        mod = 'WitchStability'; targetVersion = [string]$manifest.version
        hadScript = [IO.File]::Exists($target); hadModTxt = $modExists
        modTxtChanged = $modChanged; scriptChanged = $scriptChanged
        sourceHash = $sourceHash; timestamp = (Get-Date).ToString('o')
    }
    [IO.File]::WriteAllText((Join-Path $backupDir 'record.json'), ($record | ConvertTo-Json -Depth 3), $utf8NoBom)
}

[IO.Directory]::CreateDirectory($modDir) | Out-Null
if ($scriptChanged) { Write-Atomic $target $sourceBytes }
if ($modChanged) { Write-Atomic $modFile $newModBytes }

$installedHash = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant()
if ($installedHash -cne $sourceHash) { throw '安装后的脚本校验失败；请用备份恢复并反馈。' }
Write-Output "WitchStability v$($manifest.version) 已安装（尚未改动任何存档或游戏数值）。"
Write-Output "脚本：$target"
Write-Output "校验：SHA256 $installedHash"
if ($modChanged) { Write-Output '入口：已在 mod.txt 开头加入 WitchStability:on；原有字节、换行和其他 Mod 条目未改动。' }
elseif ($entryEnabled) { Write-Output '入口：mod.txt 中已有 WitchStability:on，本次未改写该文件。' }
if (-not $scriptChanged -and -not $modChanged) { Write-Output '脚本与入口均已是最新，本次没有改动游戏目录，也没有新建备份。' }
else {
    Write-Output "安装前备份：$backupDir"
    if ($scriptChanged) { Write-Output '  - 回滚旧版观察哨：用该目录的 script.js.before-install.bak（如有）覆盖 mod\WitchStability\script.js。' }
    if ($modChanged) { Write-Output '  - mod.txt 原状态：该目录的 mod.txt.before-install.bak（如有）。不要用它覆盖后来新增的其他 Mod，优先使用一键卸载。' }
}
Write-Output '启动游戏后，右下角会出现小胶囊；点击展开只读观察哨。它不修改、不跳过、不结束战斗，不写存档，也不联网。'
Write-Output '卸载：退出游戏后双击发布包里的 一键卸载.cmd（或把游戏目录拖到该 CMD）。备份会保留，可在卸载时加 -PurgeBackups 清理。'
