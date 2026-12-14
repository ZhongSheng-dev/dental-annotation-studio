@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup_windows.ps1"
if errorlevel 1 goto fail
start "Studio API" powershell.exe -NoProfile -NoExit -ExecutionPolicy Bypass -File "%~dp0start_backend.ps1"
start "Studio UI" powershell.exe -NoProfile -NoExit -ExecutionPolicy Bypass -File "%~dp0start_frontend.ps1"
powershell.exe -NoProfile -Command "foreach ($n in 1..60) { try { $h = Invoke-RestMethod http://127.0.0.1:5173/api/v1/health -TimeoutSec 2; if ($h.status -eq 'ok') { exit 0 } } catch {}; Start-Sleep -Seconds 1 }; exit 1"
if errorlevel 1 goto fail
start "" "http://127.0.0.1:5173"
exit /b 0
:fail
echo Studio startup failed. Check the console messages.
pause
exit /b 1
