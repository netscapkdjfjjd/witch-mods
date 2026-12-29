#Requires -Version 5.1
<#
witch-loader-guard-v3

Repairs the mod-loader conflict in the installed game's script.js without
touching mod.txt, any mod source, or any other game file.

Usage:
  powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
  powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -GameDir <copy> -BackupDir <dir>
  powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Uninstall
  powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Check
  ... -DryRun
#>
[CmdletBinding()]
param(
    [string]$GameDir = '',
    [string]$BackupDir = '',
    [switch]$Uninstall,
    [switch]$Check,
    [switch]$DryRun,
    [switch]$SkipRunningCheck
)

$ErrorActionPreference = 'Stop'
try {
    # Make redirected output from Windows PowerShell 5.1 UTF-8 for test logs.
    [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
} catch {
}

$PatchId = 'witch-loader-guard-v3'
$StartMarker = '%2F*mod_start*%2F'
$EndMarker = '%2F*mod_end*%2F'
$LoaderIndexName = '__witchLoaderIndex_9f3c__'
$EncodedExecLoopOriginal = 'for(var%20i%3D0%3Bi%3CmodList.length%3Bi%2B%2B)%7B'
$EncodedExecLoopGuarded = 'for(var%20' + $LoaderIndexName + '%3D0%3B' + $LoaderIndexName + '%3CmodList.length%3B' + $LoaderIndexName + '%2B%2B)%7B'
$EncodedIndexRefOriginal = '%5Bi%5D'
$EncodedIndexRefGuarded = '%5B' + $LoaderIndexName + '%5D'

function Write-Guard {
    param([string]$Message)
    Write-Host "[witch-loader-guard] $Message"
}

function Get-Sha256Hex {
    param([byte[]]$Bytes)
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $hash = $sha.ComputeHash($Bytes)
        return ([System.BitConverter]::ToString($hash)).Replace('-', '').ToLowerInvariant()
    } finally {
        $sha.Dispose()
    }
}

function Get-TextSha256 {
    param([string]$Text)
    return (Get-Sha256Hex ([System.Text.Encoding]::UTF8.GetBytes($Text)))
}

function Get-Latin1Text {
    param([byte[]]$Bytes)
    return ([System.Text.Encoding]::GetEncoding(28591).GetString($Bytes))
}

function Get-NeedleCount {
    param([string]$Text, [string]$Needle)
    $count = 0
    $at = 0
    while ($true) {
        $found = $Text.IndexOf($Needle, $at, [System.StringComparison]::Ordinal)
        if ($found -lt 0) { break }
        $count++
        $at = $found + $Needle.Length
    }
    return $count
}

function Get-LoaderState {
    param([string]$LatinText)
    $startCount = Get-NeedleCount $LatinText $StartMarker
    $endCount = Get-NeedleCount $LatinText $EndMarker
    $startAt = -1
    $endAt = -1
    if ($startCount -eq 1) { $startAt = $LatinText.IndexOf($StartMarker, [System.StringComparison]::Ordinal) }
    if ($endCount -eq 1) { $endAt = $LatinText.IndexOf($EndMarker, [System.StringComparison]::Ordinal) }

    $state = [pscustomobject]@{
        Status = 'unknown'
        StartCount = $startCount
        EndCount = $endCount
        StartAt = $startAt
        EndAt = $endAt
        ExecLoopOriginalCount = 0
        ExecLoopGuardedCount = 0
        IndexRefOriginalInTail = 0
        IndexRefGuardedInTail = 0
    }
    if ($startCount -ne 1 -or $endCount -ne 1 -or $endAt -le $startAt) { return $state }

    $regionLength = $endAt + $EndMarker.Length - $startAt
    $region = $LatinText.Substring($startAt, $regionLength)
    $origLoopCount = Get-NeedleCount $region $EncodedExecLoopOriginal
    $guardLoopCount = Get-NeedleCount $region $EncodedExecLoopGuarded
    $state.ExecLoopOriginalCount = $origLoopCount
    $state.ExecLoopGuardedCount = $guardLoopCount
    $origLast = $region.LastIndexOf($EncodedExecLoopOriginal, [System.StringComparison]::Ordinal)
    $guardAt = $region.IndexOf($EncodedExecLoopGuarded, [System.StringComparison]::Ordinal)

    if ($origLoopCount -eq 2 -and $guardLoopCount -eq 0 -and $origLast -ge 0) {
        $tail = $region.Substring($origLast)
        $state.IndexRefOriginalInTail = Get-NeedleCount $tail $EncodedIndexRefOriginal
        $state.IndexRefGuardedInTail = Get-NeedleCount $tail $EncodedIndexRefGuarded
        if ($state.IndexRefOriginalInTail -eq 5 -and $state.IndexRefGuardedInTail -eq 0) {
            $state.Status = 'original-vulnerable'
        }
    } elseif ($origLoopCount -eq 1 -and $guardLoopCount -eq 1 -and $guardAt -gt $origLast) {
        $tail = $region.Substring($guardAt)
        $state.IndexRefOriginalInTail = Get-NeedleCount $tail $EncodedIndexRefOriginal
        $state.IndexRefGuardedInTail = Get-NeedleCount $tail $EncodedIndexRefGuarded
        if ($state.IndexRefOriginalInTail -eq 0 -and $state.IndexRefGuardedInTail -eq 5) {
            $state.Status = 'patched'
        }
    }
    return $state
}

function Get-ExecLoopStart {
    param([string]$LatinText, [string]$LoopToken)
    $startAt = $LatinText.IndexOf($StartMarker, [System.StringComparison]::Ordinal)
    if ($startAt -lt 0) { throw '未找到 loader 起始标记。' }
    $endAt = $LatinText.IndexOf($EndMarker, $startAt, [System.StringComparison]::Ordinal)
    if ($endAt -lt 0) { throw '未找到 loader 结束标记。' }
    $regionLength = $endAt + $EndMarker.Length - $startAt
    $region = $LatinText.Substring($startAt, $regionLength)
    $loopAt = $region.LastIndexOf($LoopToken, [System.StringComparison]::Ordinal)
    if ($loopAt -lt 0) { throw "未找到执行循环标记：$LoopToken" }
    return ($startAt + $loopAt)
}

function Convert-OriginalToPatched {
    param([byte[]]$Bytes)
    $text = Get-Latin1Text $Bytes
    $state = Get-LoaderState $text
    if ($state.Status -ne 'original-vulnerable') {
        throw "当前 script.js 不是可识别的原始 loader 布局（status=$($state.Status)）；拒绝变换。"
    }
    $loopAt = Get-ExecLoopStart $text $EncodedExecLoopOriginal
    $endAt = $text.IndexOf($EndMarker, [System.StringComparison]::Ordinal)
    $tailLength = $endAt + $EndMarker.Length - $loopAt
    $tail = $text.Substring($loopAt, $tailLength)
    $newTail = $tail.Replace($EncodedExecLoopOriginal, $EncodedExecLoopGuarded)
    $newTail = $newTail.Replace($EncodedIndexRefOriginal, $EncodedIndexRefGuarded)
    $newText = $text.Substring(0, $loopAt) + $newTail + $text.Substring($loopAt + $tailLength)
    return ,([System.Text.Encoding]::GetEncoding(28591).GetBytes($newText))
}

function Convert-PatchedToOriginal {
    param([byte[]]$Bytes)
    $text = Get-Latin1Text $Bytes
    $state = Get-LoaderState $text
    if ($state.Status -ne 'patched') {
        throw "当前 script.js 不是已安装 v3 补丁的布局（status=$($state.Status)）；拒绝反向变换。"
    }
    $loopAt = Get-ExecLoopStart $text $EncodedExecLoopGuarded
    $endAt = $text.IndexOf($EndMarker, [System.StringComparison]::Ordinal)
    $tailLength = $endAt + $EndMarker.Length - $loopAt
    $tail = $text.Substring($loopAt, $tailLength)
    $newTail = $tail.Replace($EncodedExecLoopGuarded, $EncodedExecLoopOriginal)
    $newTail = $newTail.Replace($EncodedIndexRefGuarded, $EncodedIndexRefOriginal)
    $newText = $text.Substring(0, $loopAt) + $newTail + $text.Substring($loopAt + $tailLength)
    return ,([System.Text.Encoding]::GetEncoding(28591).GetBytes($newText))
}

function Write-BytesAtomic {
    param([string]$Path, [byte[]]$Bytes)
    $directory = [System.IO.Path]::GetDirectoryName($Path)
    $temp = Join-Path $directory ('.witch-loader-guard.' + [Guid]::NewGuid().ToString('N') + '.tmp')
    try {
        [System.IO.File]::WriteAllBytes($temp, $Bytes)
        [System.IO.File]::Replace($temp, $Path, [NullString]::Value, $true)
    } finally {
        if ([System.IO.File]::Exists($temp)) {
            [System.IO.File]::Delete($temp)
        }
    }
}

function Write-Utf8Atomic {
    param([string]$Path, [string]$Text)
    $directory = [System.IO.Path]::GetDirectoryName($Path)
    $temp = Join-Path $directory ('.witch-loader-guard.' + [Guid]::NewGuid().ToString('N') + '.tmp')
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    try {
        [System.IO.File]::WriteAllText($temp, $Text, $utf8NoBom)
        if ([System.IO.File]::Exists($Path)) {
            [System.IO.File]::Replace($temp, $Path, [NullString]::Value, $true)
        } else {
            [System.IO.File]::Move($temp, $Path)
        }
    } finally {
        if ([System.IO.File]::Exists($temp)) {
            [System.IO.File]::Delete($temp)
        }
    }
}

function Get-StatePath {
    param([string]$BackupRoot, [string]$ScriptPath)
    $key = Get-TextSha256 ($ScriptPath.ToLowerInvariant())
    return (Join-Path $BackupRoot ('state-' + $key.Substring(0, 16) + '.json'))
}

function Read-Receipt {
    param([string]$Path)
    if (-not [System.IO.File]::Exists($Path)) { return $null }
    try {
        $raw = [System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8)
        return ($raw | ConvertFrom-Json)
    } catch {
        throw "安装回执无法解析：$Path（$($_.Exception.Message)）"
    }
}

function Assert-GameNotRunning {
    param([string]$GameRoot)
    $prefix = $GameRoot.TrimEnd('\') + '\'
    $hits = New-Object System.Collections.Generic.List[string]
    foreach ($proc in Get-Process -ErrorAction SilentlyContinue) {
        $procPath = $null
        try { $procPath = $proc.Path } catch { }
        if (-not [string]::IsNullOrEmpty($procPath) -and
            $procPath.StartsWith($prefix, [System.StringComparison]::OrdinalIgnoreCase)) {
            $hits.Add("$($proc.ProcessName) (PID $($proc.Id))")
        }
    }
    if ($hits.Count -gt 0) {
        throw ("检测到游戏目录内有进程正在运行：" + ($hits -join ', ') +
            "。请先正常退出游戏再重试；确认无影响时可加 -SkipRunningCheck。")
    }
}

function Write-LoaderState {
    param([string]$ScriptPath, [byte[]]$Bytes, $State)
    Write-Guard "script: $ScriptPath"
    Write-Guard ("SHA-256: " + (Get-Sha256Hex $Bytes) + " ($($Bytes.Length) bytes)")
    Write-Guard ("loader status: " + $State.Status +
        " (loopOriginal=$($State.ExecLoopOriginalCount), loopGuarded=$($State.ExecLoopGuardedCount), refOriginalTail=$($State.IndexRefOriginalInTail), refGuardedTail=$($State.IndexRefGuardedInTail), start=$($State.StartCount), end=$($State.EndCount))")
    if ($State.Status -eq 'original-vulnerable') {
        Write-Guard '结论：原始未修复，mod 共享 loader 的 for(var i...) 变量。'
    } elseif ($State.Status -eq 'patched') {
        Write-Guard '结论：已安装 v3 索引隔离补丁：loader 执行循环使用独立游标，mod 顶层全局共享语义保持原样。'
    } else {
        Write-Guard '结论：未知的 script.js / loader 布局；本工具不会猜测或写入。'
    }
}

function Invoke-Check {
    param([string]$ScriptPath, [string]$BackupRoot)
    $bytes = [System.IO.File]::ReadAllBytes($ScriptPath)
    $state = Get-LoaderState (Get-Latin1Text $bytes)
    Write-LoaderState $ScriptPath $bytes $state

    $statePath = Get-StatePath $BackupRoot $ScriptPath
    $receipt = $null
    try {
        $receipt = Read-Receipt $statePath
    } catch {
        Write-Guard "回执警告：$($_.Exception.Message)"
    }
    if ($null -ne $receipt) {
        $backupAbs = Join-Path $BackupRoot $receipt.backupFile
        $backupExists = [System.IO.File]::Exists($backupAbs)
        $backupValid = $false
        if ($backupExists) {
            $backupValid = ((Get-Sha256Hex ([System.IO.File]::ReadAllBytes($backupAbs))) -eq $receipt.originalSha256)
        }
        Write-Guard "回执：patchId=$($receipt.patchId), installedAtUtc=$($receipt.installedAtUtc), backupExists=$backupExists, backupValid=$backupValid"
    } else {
        Write-Guard "回执：无（$statePath）"
    }
    if ($state.Status -eq 'unknown') { return 2 }
    return 0
}

function Invoke-Install {
    param([string]$GameRoot, [string]$ScriptPath, [string]$BackupRoot)
    $bytes = [System.IO.File]::ReadAllBytes($ScriptPath)
    $state = Get-LoaderState (Get-Latin1Text $bytes)
    Write-LoaderState $ScriptPath $bytes $state

    if ($state.Status -eq 'patched') {
        Write-Guard '已安装：检测到本补丁的守卫标记；未写任何文件（幂等）。'
        return 0
    }
    if ($state.Status -ne 'original-vulnerable') {
        Write-Guard '拒绝安装：此版本的 script.js 不符合已确认的编码布局（更新可能改写了 loader）。未写任何文件。'
        return 2
    }

    $patchedBytes = Convert-OriginalToPatched $bytes
    $verified = Get-LoaderState (Get-Latin1Text $patchedBytes)
    if ($verified.Status -ne 'patched') {
        throw '内部校验失败：替换后的字节未通过 loader 状态检查，未写任何文件。'
    }
    $originalHash = Get-Sha256Hex $bytes
    $patchedHash = Get-Sha256Hex $patchedBytes
    $delta = $patchedBytes.Length - $bytes.Length

    if ($DryRun) {
        Write-Guard "DRY-RUN：将只修改 loader 执行循环的 1 个 for 头和 5 处 [i] 引用（$($bytes.Length) -> $($patchedBytes.Length) bytes，delta=$delta）。"
        Write-Guard "DRY-RUN：原 SHA-256 $originalHash -> 预计算 SHA-256 $patchedHash；未写 script.js、备份或回执。"
        return 0
    }

    if (-not $SkipRunningCheck) {
        Assert-GameNotRunning $GameRoot
    }
    if (-not [System.IO.Directory]::Exists($BackupRoot)) {
        [System.IO.Directory]::CreateDirectory($BackupRoot) | Out-Null
    }
    $stamp = (Get-Date).ToUniversalTime().ToString('yyyyMMdd-HHmmssfff')
    $backupName = "script.$stamp.$($originalHash.Substring(0, 12)).bak"
    $backupAbs = Join-Path $BackupRoot $backupName
    $suffix = 1
    while ([System.IO.File]::Exists($backupAbs)) {
        $backupName = "script.$stamp.$($originalHash.Substring(0, 12))-$suffix.bak"
        $backupAbs = Join-Path $BackupRoot $backupName
        $suffix++
    }
    [System.IO.File]::WriteAllBytes($backupAbs, $bytes)
    if ((Get-Sha256Hex ([System.IO.File]::ReadAllBytes($backupAbs))) -ne $originalHash) {
        throw "备份写入后校验失败：$backupAbs；未修改 script.js。"
    }

    $statePath = Get-StatePath $BackupRoot $ScriptPath
    $record = [ordered]@{
        schema = 1
        patchId = $PatchId
        gameDir = $GameRoot
        scriptPath = $ScriptPath
        installedAtUtc = (Get-Date).ToUniversalTime().ToString('o')
        originalSha256 = $originalHash
        patchedSha256 = $patchedHash
        originalLength = $bytes.Length
        patchedLength = $patchedBytes.Length
        backupFile = $backupName
        restoredAtUtc = $null
    }
    try {
        Write-BytesAtomic $ScriptPath $patchedBytes
        $written = [System.IO.File]::ReadAllBytes($ScriptPath)
        if ((Get-Sha256Hex $written) -ne $patchedHash) {
            throw '写入后的 script.js 哈希与预期不符。'
        }
        if ((Get-LoaderState (Get-Latin1Text $written)).Status -ne 'patched') {
            throw '写入后的 script.js 未通过 patched 状态复核。'
        }
        Write-Utf8Atomic $statePath (($record | ConvertTo-Json -Depth 6) + "`n")
    } catch {
        $originalError = $_.Exception.Message
        $rollbackNote = ''
        try {
            $current = [System.IO.File]::ReadAllBytes($ScriptPath)
            if ((Get-Sha256Hex $current) -ne $originalHash) {
                Write-BytesAtomic $ScriptPath $bytes
            }
            if ((Get-Sha256Hex ([System.IO.File]::ReadAllBytes($ScriptPath))) -ne $originalHash) {
                throw '回滚后的 script.js 哈希不等于原文件。'
            }
            $rollbackNote = '已自动恢复原 script.js。'
        } catch {
            $rollbackNote = "自动回滚失败：$($_.Exception.Message)。请用备份手工恢复：$backupAbs"
        }
        throw "安装失败：$originalError；$rollbackNote"
    }

    Write-Guard "已安装 v3 索引隔离补丁：仅修改 loader 执行循环的 1 个 for 头和 5 处 [i] 引用（$($bytes.Length) -> $($patchedBytes.Length) bytes，delta=$delta）。"
    Write-Guard "备份：$backupAbs"
    Write-Guard "SHA-256：$originalHash -> $patchedHash"
    Write-Guard "回执：$statePath"
    Write-Guard '未修改 mod.txt、任何 mod 源码或其他游戏文件。请再看一次 -Check；重启游戏后生效。'
    return 0
}

function Invoke-Uninstall {
    param([string]$GameRoot, [string]$ScriptPath, [string]$BackupRoot)
    $bytes = [System.IO.File]::ReadAllBytes($ScriptPath)
    $state = Get-LoaderState (Get-Latin1Text $bytes)
    Write-LoaderState $ScriptPath $bytes $state

    if ($state.Status -eq 'original-vulnerable') {
        Write-Guard '无需卸载：script.js 已是原始未修复布局；未写任何文件。'
        return 0
    }
    if ($state.Status -ne 'patched') {
        Write-Guard '拒绝卸载：无法确认此 script.js 的加载器布局；未写任何文件。'
        return 2
    }
    if ($DryRun) {
        Write-Guard 'DRY-RUN：若备份有效且当前哈希匹配将优先按字节还原备份，否则只反向替换 v3 索引标记；未写任何文件。'
        return 0
    }
    if (-not $SkipRunningCheck) {
        Assert-GameNotRunning $GameRoot
    }

    $statePath = Get-StatePath $BackupRoot $ScriptPath
    $receipt = $null
    try {
        $receipt = Read-Receipt $statePath
    } catch {
        Write-Guard "回执警告：$($_.Exception.Message)；将尝试精确反向替换。"
    }
    $currentHash = Get-Sha256Hex $bytes
    $restoreKind = 'surgical'
    $restoreBytes = $null
    $backupAbs = $null

    if ($null -ne $receipt -and $receipt.patchId -eq $PatchId -and
        ([string]$receipt.scriptPath) -ieq $ScriptPath -and
        $receipt.patchedSha256 -eq $currentHash) {
        $candidate = Join-Path $BackupRoot ([string]$receipt.backupFile)
        if ([System.IO.File]::Exists($candidate)) {
            $candidateBytes = [System.IO.File]::ReadAllBytes($candidate)
            if ((Get-Sha256Hex $candidateBytes) -eq $receipt.originalSha256) {
                if ((Get-LoaderState (Get-Latin1Text $candidateBytes)).Status -eq 'original-vulnerable') {
                    $restoreBytes = $candidateBytes
                    $backupAbs = $candidate
                    $restoreKind = 'backup'
                } else {
                    Write-Guard '回执警告：备份虽匹配哈希，但不是可识别的原始 loader；改用精确反向替换。'
                }
            } else {
                Write-Guard '回执警告：当前 script.js 匹配已安装回执，但备份内容哈希不符；改用精确反向替换。'
            }
        } else {
            Write-Guard '回执警告：备份文件缺失；改用精确反向替换。'
        }
    } elseif ($null -ne $receipt) {
        Write-Guard '回执提示：当前 script.js 与上次安装记录不同（可能游戏更新或文件已变化）；不盲还原旧备份。'
    }

    if ($null -eq $restoreBytes) {
        $restoreBytes = Convert-PatchedToOriginal $bytes
        if ((Get-LoaderState (Get-Latin1Text $restoreBytes)).Status -ne 'original-vulnerable') {
            throw '内部校验失败：反向替换后未通过原始 loader 状态检查；未写任何文件。'
        }
    }

    Write-BytesAtomic $ScriptPath $restoreBytes
    $written = [System.IO.File]::ReadAllBytes($ScriptPath)
    $expectedHash = Get-Sha256Hex $restoreBytes
    if ((Get-Sha256Hex $written) -ne $expectedHash) {
        throw "卸载写入后哈希复核失败：$ScriptPath。原备份未被删除：$BackupRoot"
    }
    if ($restoreKind -eq 'backup') {
        Write-Guard "已卸载：已按备份逐字节还原 script.js（SHA-256 $expectedHash）。备份保留：$backupAbs"
    } else {
        Write-Guard "已卸载：已精确反向替换 v3 索引标记（SHA-256 $expectedHash），保留 script.js 的其余字节。"
    }

    if ($null -ne $receipt -and $receipt.patchId -eq $PatchId -and ([string]$receipt.scriptPath) -ieq $ScriptPath) {
        try {
            $receipt | Add-Member -NotePropertyName restoredAtUtc -NotePropertyValue ((Get-Date).ToUniversalTime().ToString('o')) -Force
            Write-Utf8Atomic $statePath (($receipt | ConvertTo-Json -Depth 6) + "`n")
        } catch {
            Write-Guard "提示：卸载已完成，但回执时间更新失败：$($_.Exception.Message)"
        }
    }
    Write-Guard '未删除备份或回执；mod.txt 与其他文件未被改动。'
    return 0
}

$exitCode = 1
try {
    if ($Uninstall -and $Check) {
        throw '不能同时指定 -Uninstall 与 -Check。'
    }
    if ([string]::IsNullOrWhiteSpace($BackupDir)) {
        $BackupDir = Join-Path $PSScriptRoot 'backups'
    }
    if ([string]::IsNullOrWhiteSpace($GameDir)) {
        $candidates = New-Object System.Collections.Generic.List[string]
        if (-not [string]::IsNullOrWhiteSpace($env:WITCH_GAME_DIR)) { $candidates.Add($env:WITCH_GAME_DIR) }
        $candidates.Add((Join-Path $PSScriptRoot '..\..\..\..\common\魔女黏糊笔记'))
        try {
            $steamPath = (Get-ItemProperty -Path 'HKCU:\Software\Valve\Steam' -ErrorAction SilentlyContinue).SteamPath
            if (-not [string]::IsNullOrWhiteSpace($steamPath)) {
                $candidates.Add((Join-Path $steamPath 'steamapps\common\魔女黏糊笔记'))
            }
        } catch { }
        $candidates.Add('C:\Program Files (x86)\Steam\steamapps\common\魔女黏糊笔记')
        $candidates.Add('D:\steam\steamapps\common\魔女黏糊笔记')
        $candidates.Add('E:\steam\steamapps\common\魔女黏糊笔记')
        foreach ($candidate in $candidates) {
            try {
                $full = [System.IO.Path]::GetFullPath($candidate)
                if ([System.IO.File]::Exists((Join-Path $full 'script.js'))) { $GameDir = $full; break }
            } catch { }
        }
        if ([string]::IsNullOrWhiteSpace($GameDir)) {
            throw '找不到游戏目录。请用 -GameDir 指定游戏文件夹（例如 -GameDir "D:\steam\steamapps\common\魔女黏糊笔记"），或设置环境变量 WITCH_GAME_DIR。'
        }
    }
    if (-not [System.IO.Path]::IsPathRooted($GameDir)) {
        $GameDir = Join-Path (Get-Location).ProviderPath $GameDir
    }
    if (-not [System.IO.Path]::IsPathRooted($BackupDir)) {
        $BackupDir = Join-Path (Get-Location).ProviderPath $BackupDir
    }
    $resolvedGame = [System.IO.Path]::GetFullPath($GameDir)
    $resolvedBackup = [System.IO.Path]::GetFullPath($BackupDir)
    if ($resolvedGame.Length -gt 3) { $resolvedGame = $resolvedGame.TrimEnd('\') }
    if ($resolvedBackup.Length -gt 3) { $resolvedBackup = $resolvedBackup.TrimEnd('\') }
    if (-not [System.IO.Directory]::Exists($resolvedGame)) {
        throw "游戏目录不存在：$resolvedGame"
    }
    $scriptPath = Join-Path $resolvedGame 'script.js'
    if (-not [System.IO.File]::Exists($scriptPath)) {
        throw "找不到 script.js：$scriptPath"
    }
    $modeLabel = if ($Check) { '只读检查' } elseif ($DryRun) { '只读预览' } else { '操作目标' }
    Write-Guard "游戏目录（${modeLabel}）：$resolvedGame"

    if ($Check) {
        $exitCode = Invoke-Check $scriptPath $resolvedBackup
    } elseif ($Uninstall) {
        $exitCode = Invoke-Uninstall $resolvedGame $scriptPath $resolvedBackup
    } else {
        $exitCode = Invoke-Install $resolvedGame $scriptPath $resolvedBackup
    }
} catch {
    Write-Host "[witch-loader-guard] 错误：$($_.Exception.Message)" -ForegroundColor Red
    $exitCode = 1
}
exit $exitCode
