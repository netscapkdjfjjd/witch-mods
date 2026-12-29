@echo off
setlocal
rem WitchQoL one-click installer. Double-click, or drag the game folder onto this file.
if not "%~1"=="" goto with_path
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"
goto finished
:with_path
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -GameRoot "%~1"
:finished
set "WQ_RC=%ERRORLEVEL%"
echo.
if not "%WQ_RC%"=="0" echo Installation did not finish. Read the message above.
if /I not "%WITCHQOL_NO_PAUSE%"=="1" pause
exit /b %WQ_RC%
