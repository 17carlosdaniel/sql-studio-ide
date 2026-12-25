$ErrorActionPreference = 'Stop'
$projectPath = $PSScriptRoot
$previewUrl = 'http://127.0.0.1:4173/'
if (-not (Test-Path -LiteralPath (Join-Path $projectPath 'dist/index.html'))) {
    throw 'Gere a aplicação com npm run build antes de abrir a versão de produção.'
}
function Test-SqlStudioPreview {
    try { (Invoke-WebRequest -Uri $previewUrl -UseBasicParsing -TimeoutSec 2).Content -match '<title>SQL Studio IDE</title>' }
    catch { $false }
}
if (-not (Test-SqlStudioPreview)) {
    $nodePath = (Get-Command node -ErrorAction Stop).Source
    $server = Start-Process -FilePath $nodePath -ArgumentList 'node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4173 --strictPort' -WorkingDirectory $projectPath -WindowStyle Hidden -PassThru
    for ($attempt=0; $attempt -lt 30; $attempt++) {
        if (Test-SqlStudioPreview) { break }
        if ($server.HasExited) { throw 'A prévia encerrou. Verifique se a porta 4173 está disponível.' }
        Start-Sleep -Milliseconds 300
    }
}
if (-not (Test-SqlStudioPreview)) { throw 'A IDE não respondeu na porta 4173.' }
Start-Process $previewUrl

