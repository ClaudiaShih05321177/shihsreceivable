#requires -Version 5.1
param(
    [string]$DatabaseContainer = 'supabase_db_vqxjljihotvlvglbqvgp'
)
$ErrorActionPreference = 'Stop'

try {
    $appDir = Split-Path -Parent $PSScriptRoot
    # Only explicitly reviewed, repeatable local upgrades belong here.
    # Do not replay Cloud migration history against an existing local database.
    $upgradeFiles = @(
        'drizzle\migrations\0064_payment_check_details.sql',
        'drizzle\migrations\0065_statement_signature.sql',
        'deploy-windows\update-vat-refund.sql',
        'deploy-windows\update-filing-billing-exemption.sql',
        'deploy-windows\update-filing-customer-profile.sql',
        'deploy-windows\update-keep-staff-code.sql'
    )
    $statements = @()
    foreach ($relativePath in $upgradeFiles) {
        $path = Join-Path $appDir $relativePath
        if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
            throw "Required database upgrade is missing: $relativePath"
        }
        $statements += Get-Content -LiteralPath $path -Raw -Encoding UTF8
    }

    $running = @(& docker ps --format '{{.Names}}')
    if ($LASTEXITCODE -ne 0) {
        throw 'Cannot contact Docker. No database changes or web rebuild were started.'
    }
    if ($running -notcontains $DatabaseContainer) {
        throw "The expected database container is not running: $DatabaseContainer. Web rebuild stopped."
    }

    # One transaction: any failed statement rolls back every upgrade and NOTIFY.
    # psql must read stdin explicitly; ON_ERROR_STOP makes SQL errors fail the task.
    $statements += "NOTIFY pgrst, 'reload schema';"
    $sql = $statements -join "`n"
    Write-Host 'Updating local database columns and reloading the API schema...'
    $sql | & docker exec -i -e PGCLIENTENCODING=UTF8 $DatabaseContainer psql -X -v ON_ERROR_STOP=1 --single-transaction -U postgres -d postgres -f -
    if ($LASTEXITCODE -ne 0) {
        throw 'Database upgrade failed and was rolled back. Web rebuild stopped; existing data was preserved.'
    }
    Write-Host 'Local database upgrade complete.'
    exit 0
}
catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}