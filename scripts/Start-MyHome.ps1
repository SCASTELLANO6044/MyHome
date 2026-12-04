param([switch]$SkipInstall, [switch]$BrowserOnly, [switch]$NoOpen, [string]$AdvertiseHost = '')
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location -LiteralPath $projectRoot
$pythonPath = Join-Path $projectRoot '.venv\Scripts\python.exe'
$runtimePath = Join-Path $projectRoot '.runtime'
New-Item -ItemType Directory -Force -Path $runtimePath | Out-Null

if (-not (Test-Path -LiteralPath $pythonPath)) {
    & python -m venv .venv
    if ($LASTEXITCODE) { throw 'Python 3.11 or newer is required.' }
}
if (-not $SkipInstall) {
    & $pythonPath -m pip install -r bridge/requirements.txt
    if ($LASTEXITCODE) { throw 'The TV connection libraries could not be installed.' }
    Push-Location mobile
    try {
        if (-not (Test-Path node_modules)) {
            & npm.cmd ci
            if ($LASTEXITCODE) { throw 'The phone app libraries could not be installed.' }
        }
        & npm.cmd run export:web
        if ($LASTEXITCODE) { throw 'The Safari version could not be prepared.' }
    } finally { Pop-Location }
}

$running = $false
try {
    $health = Invoke-RestMethod 'http://127.0.0.1:8787/health' -TimeoutSec 2
    $running = $health.service -eq 'MyHome'
} catch { }
if (-not $running) {
    $instanceId = [guid]::NewGuid().ToString()
    $arguments = @('-m', 'bridge', '--instance-id', $instanceId)
    if ($AdvertiseHost) { $arguments += @('--advertise-host', $AdvertiseHost) }
    $process = Start-Process -FilePath $pythonPath -ArgumentList $arguments -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $runtimePath 'bridge.log') -RedirectStandardError (Join-Path $runtimePath 'bridge-error.log')
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        Start-Sleep -Milliseconds 300
        try { $health = Invoke-RestMethod 'http://127.0.0.1:8787/health' -TimeoutSec 1; if ($health.service -eq 'MyHome') { $running = $true; break } } catch { }
        if ($process.HasExited) { throw 'The home connection service stopped. See .runtime/bridge-error.log.' }
    }
    if (-not $running) { throw 'The home connection service did not start. See .runtime/bridge-error.log.' }
}
if ($BrowserOnly) {
    if (-not $NoOpen) { Start-Process -FilePath (Join-Path $projectRoot 'bridge\data\connect.html') }
    Write-Host 'Safari testing: scan the SECOND QR code on the connection page with your iPhone camera. No Expo sign-in is needed.'
} else {
    # Resolve the address while Python can still import the root-level bridge.
    $packagerHost = $AdvertiseHost
    if (-not $packagerHost) {
        $addressOutput = & $pythonPath -c 'from bridge.__main__ import lan_address; print(lan_address())'
        if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($addressOutput)) {
            throw 'The computer address could not be detected. Restart MyHome, or run with -AdvertiseHost followed by your computer''s home-network IP address.'
        }
        $packagerHost = ([string]$addressOutput).Trim()
    }
    Push-Location -LiteralPath (Join-Path $projectRoot 'mobile')
    try {
        $env:REACT_NATIVE_PACKAGER_HOSTNAME = $packagerHost
        Write-Host 'STEP 1: Sign in to Expo on this computer.'
        Write-Host 'If you are not already signed in, an Expo sign-in page will open in your web browser.'
        Write-Host 'Sign in on THAT web page using the same account as Expo Go on your iPhone.'
        Write-Host 'Then return to this terminal window. Do not close it.'
        & npx.cmd expo whoami
        if ($LASTEXITCODE) { & npx.cmd expo login --browser; if ($LASTEXITCODE) { throw 'Expo sign-in was not completed. You can still use the Safari version.' } }
        Write-Host 'STEP 2: Your computer is signed in. Opening the iPhone QR instructions now.'
        if (-not $NoOpen) { Start-Process -FilePath (Join-Path $projectRoot 'bridge\data\connect.html') }
        Write-Host 'Keep this terminal window open. Wait for the large QR code below, then follow the connection page.'
        & npx.cmd expo start --go --lan --port 8081
    } finally { Pop-Location }
}
