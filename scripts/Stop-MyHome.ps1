$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$recordPath = Join-Path $projectRoot '.runtime\bridge-process.json'
if (-not (Test-Path -LiteralPath $recordPath)) { Write-Host 'No MyHome service started by this launcher was found.'; exit }
$record = Get-Content -LiteralPath $recordPath -Raw | ConvertFrom-Json
$process = Get-CimInstance Win32_Process -Filter "ProcessId=$($record.id)" -ErrorAction SilentlyContinue
$expectedPython = '"' + (Join-Path $projectRoot '.venv\Scripts\python.exe') + '"'
$validInstance = $record.instance -match '^[0-9a-f-]{36}$'
if ($process -and $validInstance -and $process.CommandLine.Contains($expectedPython) -and $process.CommandLine.Contains(' -m bridge ') -and $process.CommandLine.Contains("--instance-id $($record.instance)")) {
    Stop-Process -Id $process.ProcessId
    Write-Host 'MyHome connection service stopped.'
} else { Write-Host 'That MyHome process has already stopped. No other process was changed.' }
Remove-Item -LiteralPath $recordPath
