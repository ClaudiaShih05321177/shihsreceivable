@echo off
REM Shared prerequisite for both scheduled Docker Compose and manual web updates.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0update-local-database.ps1"
exit /b %errorlevel%