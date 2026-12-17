# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietário e confidencial. Uso não autorizado é proibido.

$ErrorActionPreference = 'Stop'

$rootDir = Resolve-Path (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) '..')
$bundleDir = Join-Path $rootDir 'dist-portable\WorkLine'
$pythonw = Join-Path $bundleDir 'runtime\python\pythonw.exe'
$launcher = Join-Path $bundleDir 'app\launcher.py'

if (-not (Test-Path $pythonw) -or -not (Test-Path $launcher)) {
    Write-Host '[WorkLine] Pacote portável ainda não compilado.' -ForegroundColor Yellow
    Write-Host 'Execute primeiro: npm run build' -ForegroundColor Cyan
    exit 1
}

Start-Process -FilePath $pythonw -ArgumentList "`"$launcher`"" -WorkingDirectory $bundleDir
Write-Host '[WorkLine] Aplicativo Desktop iniciado.' -ForegroundColor Green
