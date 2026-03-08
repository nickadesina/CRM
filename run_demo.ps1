$ErrorActionPreference = "Stop"

Write-Host "Cleaning stale Meeting Prep Graph uvicorn processes..."
$uvicornTargets = Get-CimInstance Win32_Process | Where-Object {
  $_.Name -match "^python(\.exe)?$" -and $_.CommandLine -match "uvicorn\s+soc_climb\.web:app"
}
foreach ($proc in $uvicornTargets) {
  try {
    Stop-Process -Id $proc.ProcessId -Force -ErrorAction Stop
    Write-Host ("Stopped PID " + $proc.ProcessId)
  } catch {
    Write-Host ("Could not stop PID " + $proc.ProcessId + ": " + $_.Exception.Message)
  }
}

$port = 8765
$url = "http://127.0.0.1:$port/"

Write-Host "Starting Meeting Prep Graph on $url"
Write-Host "Press Ctrl+C in this terminal when done."
Write-Host ""

Start-Process $url
py -3.12 -m uvicorn soc_climb.web:app --app-dir src --host 127.0.0.1 --port $port
