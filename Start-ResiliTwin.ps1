$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
foreach ($file in @(".venv\Scripts\python.exe","data\processed\bellandur.json","frontend\dist\index.html")) {
    if (!(Test-Path $file)) { throw "Missing $file. Complete the setup in docs/offline.md first." }
}
Write-Host "Open http://127.0.0.1:8000 once startup completes. Ctrl+C stops the server."
& .\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
exit $LASTEXITCODE
