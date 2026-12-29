@echo off
setlocal
rem WitchQoL one-click uninstall. Settings, logs and snapshots are kept.
if not "%~1"=="" goto with_path
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0uninstall.ps1"
goto finished
:with_path
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0uninstall.ps1" -GameRoot "%~1"
:finished
set "WQ_RC=%ERRORLEVEL%"
echo.
if not "%WQ_RC%"=="0" echo Uninstall did not finish. Read the message above.
if /I not "%WITCHQOL_NO_PAUSE%"=="1" pause
exit /b %WQ_RC%
