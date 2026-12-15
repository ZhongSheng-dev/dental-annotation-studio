param([switch]$Stop, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$logs = if ($env:DATA_DIR) { Join-Path $env:DATA_DIR logs } else { 'data\logs' }
$homeUrl = 'http://127.0.0.1:5173'
function Test-StudioService($port) {
    try {
        $url = "http://127.0.0.1:$port"
        if ($port -eq 5173) {
            return (Invoke-WebRequest $url -UseBasicParsing -TimeoutSec 2).Content.Contains('Dental Annotation Studio')
        }
        $h = Invoke-RestMethod "$url/api/v1/health" -TimeoutSec 2
        return ($h.status -eq 'ok' -and $h.database -eq 'ok' -and $h.host_policy -eq 'localhost-only')
    } catch { return $false }
}
function Write-StudioLog($message) {
    Add-Content "$logs\studio.log" "$(Get-Date -Format s) $message" -Encoding UTF8
}
$mutex = New-Object Threading.Mutex($false,'Local\DentalAnnotationStudioLauncher')
try {
    if (!$mutex.WaitOne(90000)) { throw 'Launcher timeout' }
    New-Item -ItemType Directory -Force -Path $logs | Out-Null
    foreach ($port in @(8000,5173)) {
        $name = if ($port -eq 8000) { 'backend' } else { 'frontend' }
        $record = "$logs\$name.json"
        if ($Stop) {
            if (Test-Path $record) {
                $owner = Get-Content $record -Raw | ConvertFrom-Json
                $p = Get-Process -Id $owner.id -ErrorAction SilentlyContinue
                if ($p -and $p.StartTime.Ticks.ToString() -eq $owner.started) {
                    $python = if (Test-Path 'backend/.venv/Scripts/python.exe') { 'backend/.venv/Scripts/python.exe' } else { '.venv/Scripts/python.exe' }
                    & $python -B "$PSScriptRoot/stop_tree.py" $p.Id
                    if ($LASTEXITCODE) { taskkill.exe /PID $p.Id /T /F | Out-Null }
                    if ($LASTEXITCODE) { throw "Stop failed $name" }
                    Write-StudioLog "Stopped $name $($p.Id)"
                }
            }
            continue
        }
        if (Test-StudioService $port) { Write-StudioLog "Reuse $name"; continue }
        if ([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains $port) {
            throw "連接埠 $port 已被其他程式占用或服務未就緒"
        }
        $argsList = "-NoProfile -ExecutionPolicy Bypass -File ""$PSScriptRoot\start_$name.ps1"""
        $p = Start-Process powershell.exe -WindowStyle Hidden -ArgumentList $argsList -PassThru -RedirectStandardOutput "$logs\$name.log" -RedirectStandardError "$logs\$name.err.log"
        @{id=$p.Id; started=$p.StartTime.Ticks.ToString()} | ConvertTo-Json | Set-Content $record
        Write-StudioLog "Started $name $($p.Id)"
        $deadline = (Get-Date).AddSeconds(60)
        while (!(Test-StudioService $port)) {
            if ($p.HasExited -or (Get-Date) -gt $deadline) { throw "$name 啟動失敗，請檢查 $name.err.log" }
            Start-Sleep -Milliseconds 300
        }
    }
    if (!$Stop) {
        $health = Invoke-RestMethod "$homeUrl/api/v1/health" -TimeoutSec 5
        if ($health.status -ne 'ok' -or $health.database -ne 'ok') { throw '無法連線至資料庫' }
        Write-StudioLog 'Ready'
        if (!$NoBrowser) { Start-Process $homeUrl }
    }
} catch {
    $msg = "工作站操作失敗。$($_.Exception.Message)`n請查看 $logs"
    try { Write-StudioLog $msg } catch {}
    if ($NoBrowser) { throw }
    Add-Type -AssemblyName PresentationFramework
    [System.Windows.MessageBox]::Show($msg,'牙科影像標註工作站') | Out-Null
    exit 1
} finally {
    try { $mutex.ReleaseMutex() } catch {}
    $mutex.Dispose()
}
