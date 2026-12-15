@echo off
powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0studio.ps1" -Stop %*
exit /b %errorlevel%
