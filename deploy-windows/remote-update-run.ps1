# Runs ON the company host. remote-update.bat sends this file over SSH, so the
# host does not need an up-to-date copy of the repository for the check to work.
# Keep this file ASCII-only: it is piped through the Windows console code page.
$ErrorActionPreference = 'Stop'
$global:ARExit = 1
$repo = if ($env:AR_REPO_DIR) { $env:AR_REPO_DIR } else { 'D:\SYS\AR-SYSTEM' }
$waitMinutes = if ($env:AR_WAIT_MINUTES) { [double]$env:AR_WAIT_MINUTES } else { 20 }
$pollSeconds = if ($env:AR_POLL_SECONDS) { [double]$env:AR_POLL_SECONDS } else { 3 }
$webUrl = if ($env:AR_WEB_URL) { $env:AR_WEB_URL } else { 'http://127.0.0.1:3001' }

function Invoke-Git {
    $ErrorActionPreference = 'Continue'
    $out = & git -C $repo @args 2>&1 | ForEach-Object { "$_" }
    $script:GitCode = $LASTEXITCODE
    return ($out -join "`n").Trim()
}

function Wait-UpdateTask([string]$name) {
    $deadline = (Get-Date).AddMinutes($waitMinutes)
    $info = Get-ScheduledTaskInfo -TaskName $name
    $previous = $info.LastRunTime
    $task = Get-ScheduledTask -TaskName $name
    if ($task.State -eq 'Running') {
        Write-Host "An earlier update ($name) is still running. Waiting for it..."
        $started = $true
    }
    else {
        Write-Host "Starting host task: $name"
        Start-ScheduledTask -TaskName $name
        $started = $false
    }
    while ($true) {
        if ((Get-Date) -gt $deadline) {
            if ($started) { throw "Task '$name' is still running after $waitMinutes minutes. It may be stuck at a 'pause' or prompt on the host; end it in Task Scheduler and try again." }
            throw "Task '$name' did not start. Check it in Task Scheduler on the host."
        }
        Start-Sleep -Seconds $pollSeconds
        $task = Get-ScheduledTask -TaskName $name
        $info = Get-ScheduledTaskInfo -TaskName $name
        if (-not $started) {
            $started = ($task.State -eq 'Running') -or ($info.LastRunTime -gt $previous)
            if (-not $started) { continue }
        }
        if ($task.State -ne 'Running') { break }
        Write-Host '  ...still updating (packages and web rebuild can take several minutes)'
    }
    return $info.LastTaskResult
}

if (-not (Test-Path (Join-Path $repo '.git'))) { throw "No program folder found at $repo" }
$branch = Invoke-Git rev-parse --abbrev-ref HEAD
$before = Invoke-Git log -1 --oneline
Write-Host "Host version before update : $before"
$fetch = Invoke-Git fetch origin $branch
if ($GitCode -ne 0) { throw "The host cannot download from the code repository (check internet / Git sign-in on the host):`n$fetch" }
$target = Invoke-Git rev-parse --short "origin/$branch"
Write-Host "Newest version available   : $(Invoke-Git log -1 --oneline "origin/$branch")"

$taskName = $null
foreach ($candidate in @('ARSystemUpdate', 'AR-SYSTEM Remote Update')) {
    if (Get-ScheduledTask -TaskName $candidate -ErrorAction SilentlyContinue) { $taskName = $candidate; break }
}
if (-not $taskName) { throw "No update task (ARSystemUpdate) exists on the host." }

$startedAt = Get-Date
$result = Wait-UpdateTask $taskName
Write-Host "Host task finished with result $result"

$now = Invoke-Git rev-parse --short HEAD
if ($now -ne $target) {
    # The host task did not bring in the new code. Try a safe fast-forward
    # ourselves so the real reason (for example local file changes) is shown.
    Write-Host 'The host task did not download the new version. Trying directly...'
    $pull = Invoke-Git merge --ff-only "origin/$branch"
    if ($GitCode -ne 0) {
        $changed = Invoke-Git status --short --untracked-files=no
        throw "The host could not take the new version:`n$pull`nChanged files on the host:`n$changed"
    }
    Write-Host 'New version downloaded. Running the host task again to rebuild the web...'
    $result = Wait-UpdateTask $taskName
    Write-Host "Host task finished with result $result"
    $now = Invoke-Git rev-parse --short HEAD
    if ($now -ne $target) { throw "Host is still on $now instead of $target." }
}
if ($result -ne 0) { throw "Host task '$taskName' reported failure (result $result). The web may still be the old version." }

try {
    $ErrorActionPreference = 'Continue'
    $container = (& docker ps --filter name=ar-web --format '{{.Status}}  (created {{.RunningFor}})' 2>$null) -join ' '
    if ($container) { Write-Host "Web container: $container" }
}
catch { }
$ErrorActionPreference = 'Stop'

$ready = $false
for ($i = 0; $i -lt 40; $i++) {
    try {
        $r = Invoke-WebRequest -Uri $webUrl -UseBasicParsing -TimeoutSec 5
        if ($r.StatusCode -eq 200) { $ready = $true; break }
    }
    catch { }
    Start-Sleep -Seconds $pollSeconds
}
if (-not $ready) { throw "Code updated to $target, but the web did not answer on port 3001." }

Write-Host ''
Write-Host "Host version after update  : $(Invoke-Git log -1 --oneline)" -ForegroundColor Green
$global:ARExit = 0
