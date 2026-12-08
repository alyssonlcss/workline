# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietário e confidencial. Uso não autorizado é proibido.
#
# Prepara o motor de rotas 100% offline e portável em Python (Valhalla C++ via pyvalhalla + mapa do Ceará).
# Zero Java, zero Docker. Execute uma única vez:
#   npm --prefix src/backend run routing:setup

param(
    [switch]$KeepPbf
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$dataDir = Resolve-Path (Join-Path $scriptDir '..\..\data')
$runtimeDir = Join-Path $dataDir 'runtime'
$venvDir = Join-Path $runtimeDir 'python-routing'
$geoDir = Join-Path $dataDir 'geo'
$tilesDir = Join-Path $geoDir 'ceara-valhalla-tiles'

New-Item -ItemType Directory -Force -Path $runtimeDir | Out-Null
New-Item -ItemType Directory -Force -Path $geoDir | Out-Null

function Download-File {
    param([string]$Url, [string]$OutFile)
    if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
        & curl.exe -fL --retry 3 --progress-bar -o $OutFile $Url
        if ($LASTEXITCODE -ne 0) {
            throw "Falha ao baixar $Url (curl exit $LASTEXITCODE)"
        }
    } else {
        $ProgressPreference = 'SilentlyContinue'
        Invoke-WebRequest -Uri $Url -OutFile $OutFile -UseBasicParsing
    }
}

# 1. Criar ambiente Python dedicado e instalar pyvalhalla (wheel binário C++ para Windows)
$pythonExe = Join-Path $venvDir 'Scripts\python.exe'
if (-not (Test-Path $pythonExe)) {
    Write-Host '[1/4] Criando ambiente Python portável para roteamento...' -ForegroundColor Cyan
    & python -m venv $venvDir
    if ($LASTEXITCODE -ne 0) { throw "Falha ao criar venv Python em $venvDir" }
} else {
    Write-Host '[1/4] Ambiente Python já existe, reutilizando.' -ForegroundColor DarkGray
}

Write-Host '[2/4] Instalando pyvalhalla (motor Valhalla C++ offline)...' -ForegroundColor Cyan
& $pythonExe -m pip install --quiet --upgrade --only-binary=:all: pyvalhalla
if ($LASTEXITCODE -ne 0) { throw "Falha ao instalar pyvalhalla" }

# Copia o servidor Python para dentro de src/data/runtime/ (facilita empacotamento portável)
Copy-Item -Path (Join-Path $scriptDir 'routing-server.py') -Destination (Join-Path $runtimeDir 'routing-server.py') -Force

# 3. Gerar configuração Valhalla otimizada para carro e 100% portável (caminho relativo)
New-Item -ItemType Directory -Force -Path $tilesDir | Out-Null
$configPath = Join-Path $runtimeDir 'valhalla-config.json'
Write-Host '[3/4] Gerando valhalla-config.json (otimizado para carro, caminho relativo)...' -ForegroundColor Cyan
& $pythonExe -c @"
import json
from valhalla.config import get_config
cfg = get_config(tile_dir=r'$tilesDir', tile_extract='')
cfg['logging'] = {'type': 'std_out', 'color': False}
m = cfg['mjolnir']
m['tile_dir'] = '../geo/ceara-valhalla-tiles'
m['tile_extract'] = ''
m['traffic_extract'] = ''
m['admin'] = ''
m['landmarks'] = ''
m['timezone'] = ''
m['transit_dir'] = ''
m['transit_feeds_dir'] = ''
m['include_bicycle'] = True
m['include_pedestrian'] = True
m['include_driving'] = True
m['max_cache_size'] = 500000000
m['concurrency'] = 2
m['data_processing']['use_admin_db'] = False
m['logging'] = {'type': 'std_out', 'color': False, 'long_request': 100.0}
with open(r'$configPath', 'w', encoding='utf-8') as f:
    json.dump(cfg, f, indent=2)
"@
if ($LASTEXITCODE -ne 0) { throw "Falha ao gerar valhalla-config.json" }

# 4. Baixar mapa OSM do Nordeste (Geofabrik) e compilar tiles Valhalla
$pbfPath = Join-Path $geoDir 'nordeste-latest.osm.pbf'
$hasTiles = (Test-Path $tilesDir) -and ((Get-ChildItem -Path $tilesDir -Recurse -Filter '*.gph' -File -ErrorAction SilentlyContinue | Measure-Object).Count -gt 0)

if (-not $hasTiles) {
    if (-not (Test-Path $pbfPath)) {
        Write-Host '[4/4] Baixando mapa OpenStreetMap do Nordeste/Ceará (Geofabrik, ~426 MB)...' -ForegroundColor Cyan
        $pbfUrl = 'https://download.geofabrik.de/south-america/brazil/nordeste-latest.osm.pbf'
        Download-File -Url $pbfUrl -OutFile $pbfPath
    }

    Write-Host '      Compilando tiles rodoviários offline do Ceará com Valhalla...' -ForegroundColor Cyan
    if (Test-Path $tilesDir) { Remove-Item -Recurse -Force $tilesDir }
    New-Item -ItemType Directory -Force -Path $tilesDir | Out-Null

    $scriptsDir = Join-Path $venvDir 'Scripts'
    $libsDir = Join-Path $venvDir 'Lib\site-packages\pyvalhalla.libs'
    $valhallaExe = Join-Path $venvDir 'Lib\site-packages\valhalla\bin\valhalla_build_tiles.exe'
    $prevPath = $env:PATH
    $env:PATH = "$libsDir;$scriptsDir;$prevPath"
    Push-Location $runtimeDir
    try {
        & $valhallaExe -c $configPath -j 2 $pbfPath
    } finally {
        Pop-Location
        $env:PATH = $prevPath
    }

    if ($LASTEXITCODE -ne 0) {
        throw "valhalla_build_tiles falhou com código $LASTEXITCODE"
    }

    if (-not $KeepPbf -and (Test-Path $pbfPath)) {
        Remove-Item -Force $pbfPath
        Write-Host '      Arquivo .osm.pbf temporário removido para economizar espaço no portável.' -ForegroundColor DarkGray
    }

    Write-Host "[OK] Tiles rodoviários offline do Ceará prontos em $tilesDir" -ForegroundColor Green
} else {
    Write-Host '[4/4] Tiles Valhalla do Ceará já existem, pulando.' -ForegroundColor DarkGray
}

Write-Host "`nMotor de rotas Python/Valhalla 100% offline pronto!" -ForegroundColor Green
