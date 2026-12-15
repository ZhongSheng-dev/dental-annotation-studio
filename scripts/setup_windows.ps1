$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
Get-Command node,npm.cmd -ErrorAction Stop | Out-Null
if (!(Test-Path 'frontend\node_modules\.bin\vite.cmd')) {
    throw 'Run npm.cmd --prefix frontend ci first.'
}
if (!(Test-Path '.venv\Scripts\python.exe') -and !(Test-Path 'backend\.venv\Scripts\python.exe')) {
    py -3.11 -m venv .venv
    if ($LASTEXITCODE) { throw 'Python 3.11 virtual environment creation failed.' }
    & .\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
    if ($LASTEXITCODE) { throw 'Python dependency setup failed.' }
}
Write-Host 'Ready. Double-click Start_Dental_Studio.bat (or run .\Start_Dental_Studio.bat)'
