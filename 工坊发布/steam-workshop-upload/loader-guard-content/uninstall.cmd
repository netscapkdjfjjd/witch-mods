@echo off
setlocal
set "BACKUP=%USERPROFILE%\WitchLoaderGuard\backups"
echo WitchLoaderGuard v3 - uninstall / restore original script.js
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -Uninstall -BackupDir "%BACKUP%" %*
echo.
pause
