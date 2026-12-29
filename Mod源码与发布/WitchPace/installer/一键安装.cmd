@echo off
setlocal
rem WitchPace one-click installer. Double-click, or drag the game folder onto this file.
rem All user-facing messages come from install.ps1 (Chinese, UTF-8 with BOM).
if not "%~1"=="" goto with_path
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"
goto finished
:with_path
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -GameRoot "%~1"
:finished
set "WITCHPACE_RC=%ERRORLEVEL%"
echo.
if /I not "%WITCHPACE_NO_PAUSE%"=="1" pause
exit /b %WITCHPACE_RC%
