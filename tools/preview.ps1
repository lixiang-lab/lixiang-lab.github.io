param([int]$Port=4193)
$ErrorActionPreference='Stop'
$repo=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Push-Location $repo
try {
    $env:ASTRO_TELEMETRY_DISABLED='1'
    $cli=Join-Path $repo 'node_modules/astro/astro.js'
    if (!(Test-Path -LiteralPath $cli)) { throw 'Run npm ci from the project folder first.' }
    & node $cli build
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    & node $cli preview --host 127.0.0.1 --port $Port
} finally {
    Pop-Location
}
