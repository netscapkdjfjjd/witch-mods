@echo off
setlocal
set "BACKUP=%USERPROFILE%\WitchLoaderGuard\backups"
echo WitchLoaderGuard v3 - install
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -BackupDir "%BACKUP%" %*
echo.
pause
