@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0" || goto :startup_error
set "RF_NODE_HOME=%~dp0work\tools\node-v24.24.0-win-x64"
if not exist "%RF_NODE_HOME%\node.exe" goto :runtime_error
if not exist "%RF_NODE_HOME%\npm.cmd" goto :runtime_error
set "PATH=%RF_NODE_HOME%;%PATH%"
for /f "delims=" %%V in ('"%RF_NODE_HOME%\node.exe" --version') do set "RF_NODE_VERSION=%%V"
if not "%RF_NODE_VERSION%"=="v24.24.0" goto :runtime_error
title RupeeFlow Local Development

echo Starting RupeeFlow with the guarded local launcher...
echo MongoDB identity and storage safety checks will run before the backend starts.
echo This window owns the launcher. Press Ctrl+C here to stop the full stack safely.
echo Using verified portable Node.js %RF_NODE_VERSION%.
echo.

set "RUPEEFLOW_OPEN_BROWSER=1"
call npm.cmd run dev:local
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" echo [ERROR] RupeeFlow launcher exited with code %RESULT%.
echo.
echo This Command Prompt will remain open. Press any key to close it.
pause >nul
exit /b %RESULT%

:runtime_error
echo [ERROR] Required local Node.js v24.24.0 was not found or failed version verification.
echo Expected: "%~dp0work\tools\node-v24.24.0-win-x64"
echo Download and verify the official runtime before starting RupeeFlow.
pause >nul
exit /b 1

:startup_error
echo [ERROR] Could not change to the project folder: "%~dp0"
pause >nul
exit /b 1