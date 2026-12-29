@echo off
setlocal
rem WitchStability v0.2.0 - double-click to uninstall. Optional: drag the game folder onto this file.
rem Backups are kept by default. To purge them: powershell -ExecutionPolicy Bypass -File uninstall.ps1 -PurgeBackups
if not "%~1"=="" goto with_path
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0uninstall.ps1"
goto finished
:with_path
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0uninstall.ps1" -GameRoot "%~1"
:finished
set "WS_RC=%ERRORLEVEL%"
echo.
if not "%WS_RC%"=="0" echo Uninstall did not finish. Read the message above.
if /I not "%WITCHSTABILITY_NO_PAUSE%"=="1" pause
exit /b %WS_RC%
