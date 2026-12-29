@echo off
setlocal
set "BACKUP=%USERPROFILE%\WitchLoaderGuard\backups"
echo WitchLoaderGuard v3 - read-only check
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -Check -BackupDir "%BACKUP%" %*
echo.
pause
