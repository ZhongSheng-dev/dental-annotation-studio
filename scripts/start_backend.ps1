$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$python = if (Test-Path '.venv\Scripts\python.exe') { (Resolve-Path '.venv\Scripts\python.exe').Path } else { (Resolve-Path 'backend\.venv\Scripts\python.exe').Path }
Set-Location backend
& $python -B -m uvicorn app.main:app --host 127.0.0.1 --port 8000
exit $LASTEXITCODE
