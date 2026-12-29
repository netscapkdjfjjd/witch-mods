@echo off
setlocal
rem WitchPace one-click uninstall. Settings and installer backups are kept by default.
rem Use uninstall.ps1 -PurgeData only when you also want to remove the witchpace state folder.
if not "%~1"=="" goto with_path
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0uninstall.ps1"
goto finished
:with_path
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0uninstall.ps1" -GameRoot "%~1"
:finished
set "WITCHPACE_RC=%ERRORLEVEL%"
echo.
if /I not "%WITCHPACE_NO_PAUSE%"=="1" pause
exit /b %WITCHPACE_RC%
