#requires -Version 5.1
param(
    [string]$UpdateScript = 'D:\SYS\AR-SYSTEM\update.bat'
)
$ErrorActionPreference = 'Stop'
$marker = 'REM AR-SYSTEM DATABASE UPGRADE (managed hook)'

try {
    if (-not (Test-Path -LiteralPath $UpdateScript -PathType Leaf)) {
        throw "Existing company update script was not found: $UpdateScript"
    }
    $appDir = Split-Path -Parent $UpdateScript
    if (-not (Test-Path -LiteralPath (Join-Path $appDir 'deploy-windows\update-local-database.bat'))) {
        throw 'Download the new deploy-windows files before installing this hook.'
    }

    # Read/write with the existing Windows code page; preserve all other commands.
    $encoding = [System.Text.Encoding]::Default
    $content = [System.IO.File]::ReadAllText($UpdateScript, $encoding)
    if ($content.Contains($marker)) {
        Write-Host 'The scheduled update already includes the database upgrade.'
        exit 0
    }
    # Require a standalone Compose command, not text inside another command.
    $pattern = '(?im)^[ \t]*@?(?:call[ \t]+)?docker(?:[ \t]+compose|-compose)[ \t]+[^\r\n]*(?:\bup\b|\bbuild\b)[^\r\n]*(?=\r?$)'
    $match = [regex]::Match($content, $pattern)
    if (-not $match.Success) {
        throw 'No standalone Docker Compose up/build command was found. The existing update script was not changed.'
    }
    $newline = if ($content.Contains("`r`n")) { "`r`n" } else { "`n" }
    $hook = @(
        $marker,
        'call "%~dp0deploy-windows\update-local-database.bat"',
        'if errorlevel 1 exit /b 1',
        'REM END AR-SYSTEM DATABASE UPGRADE'
    ) -join $newline
    $updated = $content.Insert($match.Index, $hook + $newline)
    $backup = "$UpdateScript.before-database-upgrade-$(Get-Date -Format 'yyyyMMdd-HHmmss-fff').bak"
    Copy-Item -LiteralPath $UpdateScript -Destination $backup -ErrorAction Stop
    [System.IO.File]::WriteAllText($UpdateScript, $updated, $encoding)
    Write-Host "Installed database upgrade before Docker Compose rebuild. Original saved to: $backup"
    Write-Host 'ARSystemUpdate keeps its existing action. Local .env and Compose settings were not changed.'
    exit 0
}
catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}