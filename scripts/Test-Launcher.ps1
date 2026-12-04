# Exercise native-app startup without logging in, opening windows or starting servers.
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$previousLocation = (Get-Location).Path
$previousPackagerHost = $env:REACT_NATIVE_PACKAGER_HOSTNAME
$testState = @{ previewStarts = 0 }

function Invoke-RestMethod { return @{ service = 'MyHome' } }
function npx.cmd {
    $arguments = $args -join ' '
    if ((Get-Location).Path -ne (Join-Path $projectRoot 'mobile')) {
        throw 'Expo must run from the mobile app folder.'
    }
    if ($arguments -eq 'expo whoami') {
        $global:LASTEXITCODE = 0
        return 'launcher-test-account'
    }
    if ($arguments -eq 'expo start --go --lan --port 8081') {
        $parsedAddress = $null
        if (-not [System.Net.IPAddress]::TryParse($env:REACT_NATIVE_PACKAGER_HOSTNAME, [ref]$parsedAddress)) {
            throw 'The launcher did not supply an IP address to Expo.'
        }
        $testState.previewStarts++
        $global:LASTEXITCODE = 0
        return
    }
    throw "Unexpected Expo call during launcher test: $arguments"
}

try {
    Set-Location -LiteralPath $projectRoot
    & (Join-Path $PSScriptRoot 'Start-MyHome.ps1') -SkipInstall -NoOpen
    if ($testState.previewStarts -ne 1) { throw 'Automatic address detection did not reach Expo startup.' }
    Set-Location -LiteralPath (Join-Path $projectRoot 'mobile')
    & (Join-Path $PSScriptRoot 'Start-MyHome.ps1') -SkipInstall -NoOpen -AdvertiseHost '10.0.1.27'
    if ($testState.previewStarts -ne 2 -or $env:REACT_NATIVE_PACKAGER_HOSTNAME -ne '10.0.1.27') {
        throw 'The explicit address or launch from another folder failed.'
    }
    Write-Host 'PASS: automatic address detection reaches Expo startup from the correct folders.'
    Write-Host 'PASS: the explicit address works when launched from the mobile folder.'
} finally {
    Set-Location -LiteralPath $previousLocation
    $env:REACT_NATIVE_PACKAGER_HOSTNAME = $previousPackagerHost
}
