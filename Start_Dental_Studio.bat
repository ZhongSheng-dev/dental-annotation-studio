@echo off
setlocal
chcp 65001 >nul
title Dental Annotation Studio - 牙科影像標註工作站
set "PY=%~dp0backend\.venv\Scripts\python.exe"
if not exist "%PY%" set "PY=%~dp0.venv\Scripts\python.exe"
if not exist "%PY%" (
    echo 找不到 Python，請依 README 完成後端虛擬環境與套件安裝。
    pause
    exit /b 1
)
set "HEADLESS="
for %%A in (%*) do if /i "%%~A"=="--no-browser" set "HEADLESS=1"
"%PY%" -B "%~dp0scripts\run_studio.py" %*
set "RESULT=%errorlevel%"
if not "%RESULT%"=="0" if not defined HEADLESS pause
exit /b %RESULT%
