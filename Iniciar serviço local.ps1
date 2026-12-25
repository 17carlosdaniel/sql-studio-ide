$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$localConfig = Join-Path $PSScriptRoot 'server/config.local.json'
if (Test-Path -LiteralPath $localConfig) { $env:SQL_STUDIO_CONFIG = $localConfig }
& (Get-Command node -ErrorAction Stop).Source 'server/index.mjs'
