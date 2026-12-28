# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietário e confidencial. Uso não autorizado é proibido.
#
# Bootstrap automático de primeira execução do WorkLine Portável.
# Baixa apenas o que estiver faltando (Node v22.14.0, Python 3.12.9 + libs e bytenode/puppeteer)
# diretamente dos servidores oficiais. Nas execuções seguintes este script não é chamado.

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$appDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $appDir
$nodeDir = Join-Path $rootDir 'runtime\node'
$nodeExe = Join-Path $nodeDir 'node.exe'
$pyDir = Join-Path $rootDir 'runtime\python'
$pyExe = Join-Path $pyDir 'python.exe'
$pywExe = Join-Path $pyDir 'pythonw.exe'
$backendDir = Join-Path $appDir 'backend'
$bytenodeDir = Join-Path $backendDir 'node_modules\bytenode'
$tmpDir = Join-Path $rootDir '.setup-tmp'

$nodeVersion = '22.14.0'
$pythonVersion = '3.12.9'

Write-Host "`n================================================================" -ForegroundColor Cyan
Write-Host "  WorkLine — Preparação Inicial do Ambiente (apenas na 1ª vez)" -ForegroundColor Green
Write-Host "================================================================`n" -ForegroundColor Cyan

New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null

function Download-File {
    param([string]$Url, [string]$Dest)
    Write-Host "      Baixando $Url ..." -ForegroundColor DarkGray
    if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
        & curl.exe -fL --retry 3 --ssl-no-revoke --progress-bar -o $Dest $Url
        if ($LASTEXITCODE -eq 0 -and (Test-Path $Dest)) { return }
        Write-Host "      curl falhou (exit $LASTEXITCODE); tentando WebClient..." -ForegroundColor Yellow
    }
    $wc = New-Object System.Net.WebClient
    $wc.DownloadFile($Url, $Dest)
}

try {
    $needNode = -not (Test-Path $nodeExe)
    $needBackendDeps = -not (Test-Path $bytenodeDir)
    $needPython = -not (Test-Path $pywExe)

    # 1. Node.js v22.14.0 oficial + dependências mínimas (bytenode/puppeteer)
    if ($needNode -or $needBackendDeps) {
        Write-Host "[1/3] Baixando Node.js v$nodeVersion oficial (nodejs.org)..." -ForegroundColor Cyan
        $nodeZip = Join-Path $tmpDir "node-v$nodeVersion-win-x64.zip"
        Download-File -Url "https://nodejs.org/dist/v$nodeVersion/node-v$nodeVersion-win-x64.zip" -Dest $nodeZip

        $nodeExtract = Join-Path $tmpDir 'node-extract'
        Expand-Archive -Path $nodeZip -DestinationPath $nodeExtract -Force
        $nodeInner = Get-ChildItem -Path $nodeExtract -Directory | Select-Object -First 1

        if ($needNode) {
            New-Item -ItemType Directory -Force -Path $nodeDir | Out-Null
            Copy-Item -Path (Join-Path $nodeInner.FullName 'node.exe') -Destination $nodeExe -Force
        }

        if ($needBackendDeps) {
            Write-Host "[2/3] Instalando dependências mínimas do Backend (bytenode/puppeteer)..." -ForegroundColor Cyan
            $npmCmd = Join-Path $nodeInner.FullName 'npm.cmd'
            $oldPath = $env:PATH
            $env:PATH = "$($nodeInner.FullName);$oldPath"
            $env:PUPPETEER_SKIP_DOWNLOAD = 'true'
            Push-Location $backendDir
            try {
                & $npmCmd install --omit=dev --no-audit --no-fund --loglevel=error
                if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar bytenode/puppeteer via npm.' }
            } finally {
                Pop-Location
                $env:PATH = $oldPath
            }
        }
    }

    # 2. Python 3.12.9 Embeddable oficial + pyvalhalla + pywebview
    if ($needPython) {
        Write-Host "[3/3] Baixando Python $pythonVersion oficial (python.org) e bibliotecas desktop..." -ForegroundColor Cyan
        $pyZip = Join-Path $tmpDir "python-$pythonVersion-embed-amd64.zip"
        Download-File -Url "https://www.python.org/ftp/python/$pythonVersion/python-$pythonVersion-embed-amd64.zip" -Dest $pyZip

        New-Item -ItemType Directory -Force -Path $pyDir | Out-Null
        Expand-Archive -Path $pyZip -DestinationPath $pyDir -Force

        $pthFile = Get-ChildItem -Path $pyDir -Filter 'python*._pth' | Select-Object -First 1
        $pthContent = (Get-Content -Path $pthFile.FullName -Raw) -replace '#import site', 'import site'
        if ($pthContent -notmatch 'Lib\\site-packages') {
            $pthContent = $pthContent.TrimEnd() + "`r`nLib\site-packages`r`n"
        }
        Set-Content -Path $pthFile.FullName -Value $pthContent -Encoding ASCII

        $getPip = Join-Path $tmpDir 'get-pip.py'
        Download-File -Url 'https://bootstrap.pypa.io/get-pip.py' -Dest $getPip
        & $pyExe $getPip --no-warn-script-location --quiet
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar pip no Python portável.' }

        & $pyExe -m pip install --quiet --no-warn-script-location setuptools wheel
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar setuptools/wheel.' }

        & $pyExe -m pip install --quiet --no-warn-script-location --only-binary=:all: pyvalhalla
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar pyvalhalla.' }

        & $pyExe -m pip install --quiet --no-warn-script-location --prefer-binary pywebview
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar pywebview.' }
    }

    Write-Host "`n[OK] Ambiente preparado com sucesso! Abrindo WorkLine...`n" -ForegroundColor Green
} finally {
    if (Test-Path $tmpDir) {
        Remove-Item -Recurse -Force $tmpDir -ErrorAction SilentlyContinue
    }
}
