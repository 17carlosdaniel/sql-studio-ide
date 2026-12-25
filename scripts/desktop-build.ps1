$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$rustBin = Join-Path $env:USERPROFILE '.cargo\bin'
$env:Path = $rustBin + ';' + $env:Path
if (-not $env:CARGO_TARGET_DIR) {
    $env:CARGO_TARGET_DIR = Join-Path $env:LOCALAPPDATA 'SQLStudioIDE\cargo-target'
}
$env:CARGO_BUILD_JOBS = '2'
& (Get-Command node -ErrorAction Stop).Source 'node_modules/@tauri-apps/cli/tauri.js' build --no-bundle
if ($LASTEXITCODE -ne 0) { throw "Compilação Tauri falhou com código $LASTEXITCODE." }
$builtExe = Join-Path $env:CARGO_TARGET_DIR 'release\sql-studio-ide.exe'
$releaseDirectory = Join-Path (Get-Location) 'release'
New-Item -ItemType Directory -Path $releaseDirectory -Force | Out-Null
$destination = Join-Path $releaseDirectory 'SQL Studio IDE.exe'
Copy-Item -LiteralPath $builtExe -Destination $destination -Force
$executableInfo = Get-Item -LiteralPath $destination
$executableHash = (Get-FileHash -LiteralPath $destination -Algorithm SHA256).Hash
[ordered]@{ Path = $destination; Bytes = $executableInfo.Length; SHA256 = $executableHash } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $releaseDirectory 'executable-verification.json') -Encoding utf8
Get-Item -LiteralPath $destination | Select-Object FullName, Length, LastWriteTime
Get-FileHash -LiteralPath $destination -Algorithm SHA256
