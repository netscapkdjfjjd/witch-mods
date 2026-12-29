# -*- coding: utf-8 -*-
"""Build the Steam Workshop distribution folder for WitchLoaderGuard v3."""
from pathlib import Path
import os
import shutil

SRC = Path(r'D:\360\魔女黏糊笔记Mod工作区\Mod源码与发布\WitchLoaderGuard')
OUT = Path(r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload\loader-guard-content')
if OUT.exists():
    shutil.rmtree(OUT)
OUT.mkdir(parents=True)

src = (SRC / 'install.ps1').read_bytes().decode('utf-8-sig')
old_param = "[string]$GameDir = 'D:\\steam\\steamapps\\common\\魔女黏糊笔记',"
assert src.count(old_param) == 1, src.count(old_param)
src = src.replace(old_param, "[string]$GameDir = '',")
old_block = """    if ([string]::IsNullOrWhiteSpace($BackupDir)) {
        $BackupDir = Join-Path $PSScriptRoot 'backups'
    }
    if (-not [System.IO.Path]::IsPathRooted($GameDir)) {
        $GameDir = Join-Path (Get-Location).ProviderPath $GameDir
    }
"""
new_block = """    if ([string]::IsNullOrWhiteSpace($BackupDir)) {
        $BackupDir = Join-Path $PSScriptRoot 'backups'
    }
    if ([string]::IsNullOrWhiteSpace($GameDir)) {
        $candidates = New-Object System.Collections.Generic.List[string]
        if (-not [string]::IsNullOrWhiteSpace($env:WITCH_GAME_DIR)) { $candidates.Add($env:WITCH_GAME_DIR) }
        $candidates.Add((Join-Path $PSScriptRoot '..\\..\\..\\..\\common\\魔女黏糊笔记'))
        try {
            $steamPath = (Get-ItemProperty -Path 'HKCU:\\Software\\Valve\\Steam' -ErrorAction SilentlyContinue).SteamPath
            if (-not [string]::IsNullOrWhiteSpace($steamPath)) {
                $candidates.Add((Join-Path $steamPath 'steamapps\\common\\魔女黏糊笔记'))
            }
        } catch { }
        $candidates.Add('C:\\Program Files (x86)\\Steam\\steamapps\\common\\魔女黏糊笔记')
        $candidates.Add('D:\\steam\\steamapps\\common\\魔女黏糊笔记')
        $candidates.Add('E:\\steam\\steamapps\\common\\魔女黏糊笔记')
        foreach ($candidate in $candidates) {
            try {
                $full = [System.IO.Path]::GetFullPath($candidate)
                if ([System.IO.File]::Exists((Join-Path $full 'script.js'))) { $GameDir = $full; break }
            } catch { }
        }
        if ([string]::IsNullOrWhiteSpace($GameDir)) {
            throw '找不到游戏目录。请用 -GameDir 指定游戏文件夹（例如 -GameDir \"D:\\steam\\steamapps\\common\\魔女黏糊笔记\"），或设置环境变量 WITCH_GAME_DIR。'
        }
    }
    if (-not [System.IO.Path]::IsPathRooted($GameDir)) {
        $GameDir = Join-Path (Get-Location).ProviderPath $GameDir
    }
"""
assert src.count(old_block) == 1, src.count(old_block)
src = src.replace(old_block, new_block)
(OUT / 'install.ps1').write_bytes(b'\xef\xbb\xbf' + src.encode('utf-8'))

(OUT / 'install.cmd').write_text('''@echo off
setlocal
set "BACKUP=%USERPROFILE%\\WitchLoaderGuard\\backups"
echo WitchLoaderGuard v3 - install
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -BackupDir "%BACKUP%" %*
echo.
pause
''', encoding='ascii', newline='\r\n')

(OUT / 'uninstall.cmd').write_text('''@echo off
setlocal
set "BACKUP=%USERPROFILE%\\WitchLoaderGuard\\backups"
echo WitchLoaderGuard v3 - uninstall / restore original script.js
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -Uninstall -BackupDir "%BACKUP%" %*
echo.
pause
''', encoding='ascii', newline='\r\n')

(OUT / 'check.cmd').write_text('''@echo off
setlocal
set "BACKUP=%USERPROFILE%\\WitchLoaderGuard\\backups"
echo WitchLoaderGuard v3 - read-only check
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -Check -BackupDir "%BACKUP%" %*
echo.
pause
''', encoding='ascii', newline='\r\n')

(OUT / 'src').mkdir()
shutil.copy2(SRC / 'src' / 'loader-guard.js', OUT / 'src' / 'loader-guard.js')
print('built', OUT)
for p in sorted(OUT.rglob('*')):
    if p.is_file():
        print(p.relative_to(OUT), p.stat().st_size)
