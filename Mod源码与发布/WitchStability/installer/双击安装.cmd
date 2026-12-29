@echo off
setlocal
rem WitchStability v0.2.0 - double-click to install. Optional: drag the game folder onto this file.
if not "%~1"=="" goto with_path
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"
goto finished
:with_path
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -GameRoot "%~1"
:finished
set "WS_RC=%ERRORLEVEL%"
echo.
if not "%WS_RC%"=="0" echo Installation did not finish. Read the message above. No partial success is claimed.
if /I not "%WITCHSTABILITY_NO_PAUSE%"=="1" pause
exit /b %WS_RC%
