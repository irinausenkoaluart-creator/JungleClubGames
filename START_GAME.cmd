@echo off
setlocal
title Jungle Club Phonics Games Server
cd /d "%~dp0"

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0START_GAME.ps1"
set "START_RESULT=%ERRORLEVEL%"

echo.
if not "%START_RESULT%"=="0" (
    echo The Jungle Club Games launcher stopped with an error.
    echo Review the output above or open START_GAME.log.
) else (
    echo The Jungle Club Games server has stopped.
)
echo.
pause
exit /b %START_RESULT%
