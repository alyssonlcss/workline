# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietário e confidencial. Uso não autorizado é proibido.
#
# Empacota o WorkLine em um App Desktop 100% Portável para Windows:
#   - Janela nativa WebView2 (pywebview) sem console preto (WorkLine.exe)
#   - Node.js portável embutido
#   - Python 3.12 Embeddable portável embutido (com pyvalhalla + pywebview)
#   - Base offline de localidades do Ceará + tiles rodoviários offline Valhalla
#
# Uso:
#   powershell -ExecutionPolicy Bypass -File .\scripts\build-portable.ps1
#   powershell -ExecutionPolicy Bypass -File .\scripts\build-portable.ps1 -Compile -Zip

param(
    [switch]$Compile,
    [switch]$Zip
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$rootDir = Resolve-Path (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) '..')
$cacheDir = Join-Path $rootDir '.portable-cache'
$outRoot = Join-Path $rootDir 'dist-portable'
$bundleDir = Join-Path $outRoot 'WorkLine'

$nodeVersion = '22.14.0'
$pythonVersion = '3.12.9'

New-Item -ItemType Directory -Force -Path $cacheDir | Out-Null

function Download-Cached {
    param([string]$Url, [string]$FileName)
    $target = Join-Path $cacheDir $FileName
    if (Test-Path $target) {
        Write-Host "      Usando cache local: $FileName" -ForegroundColor DarkGray
        return $target
    }
    Write-Host "      Baixando $Url ..." -ForegroundColor Cyan
    if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
        & curl.exe -fL --retry 3 --ssl-no-revoke --progress-bar -o $target $Url
        if ($LASTEXITCODE -eq 0) {
            return $target
        }
        Write-Host "      curl falhou (exit $LASTEXITCODE); tentando via WebClient..." -ForegroundColor Yellow
    }
    $wc = New-Object System.Net.WebClient
    $wc.DownloadFile($Url, $target)
    return $target
}

# 1. Compilação opcional (se -Compile for passado explicitamente)
if ($Compile) {
    Write-Host '[1/6] Compilando Backend e Frontend...' -ForegroundColor Cyan
    Push-Location (Join-Path $rootDir 'apps\backend')
    try { & npm run build; if ($LASTEXITCODE -ne 0) { throw 'Falha no build do Backend' } } finally { Pop-Location }

    Push-Location (Join-Path $rootDir 'apps\frontend')
    try { & npm run build; if ($LASTEXITCODE -ne 0) { throw 'Falha no build do Frontend' } } finally { Pop-Location }
} else {
    Write-Host '[1/6] Verificando builds existentes do Backend e Frontend...' -ForegroundColor Cyan
}

$backendDist = Join-Path $rootDir 'apps\backend\dist\main.js'
$frontendBrowser = Join-Path $rootDir 'apps\frontend\dist\workline-frontend\browser'
if (-not (Test-Path $backendDist)) {
    throw "Build do Backend não encontrado ($backendDist). Compile o Backend primeiro ou execute com -Compile."
}
if (-not (Test-Path (Join-Path $frontendBrowser 'index.html'))) {
    throw "Build do Frontend não encontrado ($frontendBrowser). Compile o Frontend primeiro ou execute com -Compile."
}

# Limpar saída anterior
if (Test-Path $bundleDir) {
    Remove-Item -Recurse -Force $bundleDir
}
New-Item -ItemType Directory -Force -Path (Join-Path $bundleDir 'app\backend') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $bundleDir 'app\frontend') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $bundleDir 'runtime\node') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $bundleDir 'runtime\python') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $bundleDir 'data\geo') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $bundleDir 'data\runtime') | Out-Null

# 2. Embutir Node.js portável
Write-Host "[2/6] Preparando Node.js v$nodeVersion portável..." -ForegroundColor Cyan
$nodeZip = Download-Cached -Url "https://nodejs.org/dist/v$nodeVersion/node-v$nodeVersion-win-x64.zip" -FileName "node-v$nodeVersion-win-x64.zip"
$nodeTmp = Join-Path $cacheDir 'node-tmp'
if (Test-Path $nodeTmp) { Remove-Item -Recurse -Force $nodeTmp }
Expand-Archive -Path $nodeZip -DestinationPath $nodeTmp -Force
$nodeInner = Get-ChildItem -Path $nodeTmp -Directory | Select-Object -First 1
Copy-Item -Path (Join-Path $nodeInner.FullName 'node.exe') -Destination (Join-Path $bundleDir 'runtime\node\node.exe') -Force
Remove-Item -Recurse -Force $nodeTmp

# 3. Embutir Python 3.12 Embeddable 100% portável + pyvalhalla + pywebview
Write-Host "[3/6] Preparando Python $pythonVersion Embeddable portável (pyvalhalla + pywebview)..." -ForegroundColor Cyan
$pyZip = Download-Cached -Url "https://www.python.org/ftp/python/$pythonVersion/python-$pythonVersion-embed-amd64.zip" -FileName "python-$pythonVersion-embed-amd64.zip"
$pyDest = Join-Path $bundleDir 'runtime\python'
Expand-Archive -Path $pyZip -DestinationPath $pyDest -Force

# Habilitar site-packages no python312._pth
$pthFile = Get-ChildItem -Path $pyDest -Filter 'python*._pth' | Select-Object -First 1
$pthContent = Get-Content -Path $pthFile.FullName -Raw
$pthContent = $pthContent -replace '#import site', 'import site'
if ($pthContent -notmatch 'Lib\\site-packages') {
    $pthContent = $pthContent.TrimEnd() + "`r`nLib\site-packages`r`n"
}
Set-Content -Path $pthFile.FullName -Value $pthContent -Encoding ASCII

# Instalar pip + pyvalhalla + pywebview dentro do Python embeddable
$getPip = Download-Cached -Url 'https://bootstrap.pypa.io/get-pip.py' -FileName 'get-pip.py'
$pyExe = Join-Path $pyDest 'python.exe'
& $pyExe $getPip --no-warn-script-location --quiet
if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar pip no Python embeddable' }

& $pyExe -m pip install --quiet --no-warn-script-location setuptools wheel
if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar setuptools/wheel no Python portável' }

& $pyExe -m pip install --quiet --no-warn-script-location --only-binary=:all: pyvalhalla
if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar pyvalhalla no Python portável' }

& $pyExe -m pip install --quiet --no-warn-script-location --prefer-binary pywebview
if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar pywebview no Python portável' }

# 4. Copiar Backend (produção) + Frontend + Launcher
Write-Host '[4/6] Copiando Backend, Frontend e Launcher Desktop...' -ForegroundColor Cyan
$backendDest = Join-Path $bundleDir 'app\backend'
Copy-Item -Path (Join-Path $rootDir 'apps\backend\dist') -Destination (Join-Path $backendDest 'dist') -Recurse -Force
Copy-Item -Path (Join-Path $rootDir 'apps\backend\package.json') -Destination $backendDest -Force
if (Test-Path (Join-Path $rootDir 'apps\backend\package-lock.json')) {
    Copy-Item -Path (Join-Path $rootDir 'apps\backend\package-lock.json') -Destination $backendDest -Force
}
foreach ($cfg in @('.env.example', 'polos.json', 'polos.example.json')) {
    $srcCfg = Join-Path $rootDir "apps\backend\$cfg"
    if (Test-Path $srcCfg) { Copy-Item -Path $srcCfg -Destination $backendDest -Force }
}
$srcEnv = Join-Path $rootDir 'apps\backend\.env'
if (Test-Path $srcEnv) {
    $cleanEnvLines = Get-Content -Path $srcEnv -Encoding UTF8 | ForEach-Object {
        if ($_ -match '^\s*(SPOTFIRE_USERNAME|SPOTFIRE_PASSWORD|GITHUB_TOKEN|[A-Z0-9_]*(?:USERNAME|PASSWORD|PASS|TOKEN|SECRET))\s*=') {
            "$($Matches[1])="
        } else {
            $_
        }
    }
    [System.IO.File]::WriteAllText((Join-Path $backendDest '.env'), ($cleanEnvLines -join "`r`n") + "`r`n", (New-Object System.Text.UTF8Encoding($false)))
}

Push-Location $backendDest
try {
    $env:PUPPETEER_SKIP_DOWNLOAD = 'true'
    if (Test-Path 'package-lock.json') {
        & npm ci --omit=dev --silent
    } else {
        & npm install --omit=dev --silent
    }
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar dependências de produção do Backend' }
} finally {
    Pop-Location
}

Copy-Item -Path (Join-Path $frontendBrowser '*') -Destination (Join-Path $bundleDir 'app\frontend') -Recurse -Force
Copy-Item -Path (Join-Path $rootDir 'apps\desktop\launcher.py') -Destination (Join-Path $bundleDir 'app\launcher.py') -Force
Copy-Item -Path (Join-Path $rootDir 'apps\desktop\license_guard.py') -Destination (Join-Path $bundleDir 'app\license_guard.py') -Force
Copy-Item -Path (Join-Path $rootDir 'apps\desktop\embedded_routing.py') -Destination (Join-Path $bundleDir 'app\embedded_routing.py') -Force
Copy-Item -Path (Join-Path $rootDir 'apps\desktop\windows_shortcut.py') -Destination (Join-Path $bundleDir 'app\windows_shortcut.py') -Force
$assetsSrc = Join-Path $rootDir 'apps\desktop\assets'
if (Test-Path $assetsSrc) {
    Copy-Item -Path $assetsSrc -Destination (Join-Path $bundleDir 'app\assets') -Recurse -Force
}

# 5. Copiar base offline (localidades IBGE/OSM + tiles Valhalla + routing-server.py)
Write-Host '[5/6] Copiando base offline de localidades e tiles de rotas...' -ForegroundColor Cyan
$srcData = Join-Path $rootDir 'data'
$localitiesSrc = Join-Path $srcData 'geo\ceara-localities.json'
if (Test-Path $localitiesSrc) {
    Copy-Item -Path $localitiesSrc -Destination (Join-Path $bundleDir 'data\geo\ceara-localities.json') -Force
} else {
    Write-Host '      [AVISO] ceara-localities.json não encontrado. Rode npm run geo:build.' -ForegroundColor Yellow
}

$tilesSrc = Join-Path $srcData 'geo\ceara-valhalla-tiles'
if (Test-Path $tilesSrc) {
    Copy-Item -Path $tilesSrc -Destination (Join-Path $bundleDir 'data\geo\ceara-valhalla-tiles') -Recurse -Force
} else {
    Write-Host '      [AVISO] ceara-valhalla-tiles não encontrado. Rode npm run routing:setup.' -ForegroundColor Yellow
}

Copy-Item -Path (Join-Path $rootDir 'apps\backend\scripts\routing-server.py') -Destination (Join-Path $bundleDir 'data\runtime\routing-server.py') -Force
$valhallaCfg = Join-Path $srcData 'runtime\valhalla-config.json'
if (Test-Path $valhallaCfg) {
    Copy-Item -Path $valhallaCfg -Destination (Join-Path $bundleDir 'data\runtime\valhalla-config.json') -Force
}
foreach ($cacheJson in @('nominatim-cache.json', 'osrm-cache.json')) {
    $srcJson = Join-Path $srcData $cacheJson
    if (Test-Path $srcJson) { Copy-Item -Path $srcJson -Destination (Join-Path $bundleDir "data\$cacheJson") -Force }
}

# 6. Gerar Iniciar-WorkLine.bat (usa apenas pythonw.exe oficial assinado, amigável a EDR)
Write-Host '[6/6] Gerando Iniciar-WorkLine.bat...' -ForegroundColor Cyan
$outBat = Join-Path $bundleDir 'Iniciar-WorkLine.bat'
$batContent = "@echo off`r`ncd /d `"%~dp0`"`r`nstart `"`" `"runtime\python\pythonw.exe`" `"app\launcher.py`"`r`n"
Set-Content -Path $outBat -Value $batContent -Encoding ASCII

if ($Zip) {
    $zipOut = Join-Path $outRoot 'WorkLine-Portable.zip'
    if (Test-Path $zipOut) { Remove-Item -Force $zipOut }
    Write-Host "Compactando $zipOut ..." -ForegroundColor Cyan
    Compress-Archive -Path $bundleDir -DestinationPath $zipOut -CompressionLevel Optimal
    Write-Host "[OK] ZIP portável gerado em $zipOut" -ForegroundColor Green
}

Write-Host "`n[OK] App Desktop Portável pronto em: $bundleDir" -ForegroundColor Green
Write-Host "Basta abrir: $outBat" -ForegroundColor Green
