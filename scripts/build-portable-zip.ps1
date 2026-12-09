# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietário e confidencial. Uso não autorizado é proibido.
#
# Gera 1 ÚNICO ARQUIVO ZIP portável, protegido e amigável a EDR corporativo:
#   dist-portable\WorkLine-Portable.zip
#
# Características:
#   - ZERO .exe customizado não assinado (usa apenas node.exe e pythonw.exe oficiais assinados)
#   - Iniciar-WorkLine.bat limpa (3 linhas) abre a janela desktop nativa sem console preto
#   - Backend empacotado com esbuild + bytecode binário V8 (.jsc via bytenode) — sem código JS/TS legível
#   - Frontend Angular minificado e sem source maps (.map)
#   - Scripts Python compilados para bytecode (.pyc -OO) — sem arquivos .py fonte
#   - Validação de chave de licença RSA-2048 (emitida depois via scripts\generate-license.ps1)
#
# Uso:
#   1) Gerar o ZIP único (1 vez):
#      powershell -ExecutionPolicy Bypass -File .\scripts\build-portable-zip.ps1 -Compile
#   2) Gerar chaves de licença depois (quantas quiser):
#      powershell -ExecutionPolicy Bypass -File .\scripts\generate-license.ps1 -User "Amigo" -Days 30

param(
    [switch]$Compile,
    [switch]$RebuildBase,
    [switch]$IncludeEnv
)

$ErrorActionPreference = 'Stop'

$rootDir = Resolve-Path (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) '..')
$cacheDir = Join-Path $rootDir '.portable-cache'
$outRoot = Join-Path $rootDir 'dist-portable'
$baseBundle = Join-Path $outRoot 'WorkLine'
$stageDir = Join-Path $outRoot 'WorkLine-Release'
$finalZip = Join-Path $outRoot 'WorkLine-Portable.zip'

New-Item -ItemType Directory -Force -Path $cacheDir | Out-Null

# 1. Garantir base portável construída
if ($RebuildBase -or $Compile -or -not (Test-Path (Join-Path $baseBundle 'runtime\node\node.exe'))) {
    Write-Host '[1/5] Preparando base portável...' -ForegroundColor Cyan
    $baseScript = Join-Path $rootDir 'scripts\build-portable.ps1'
    if ($Compile) { & $baseScript -Compile } else { & $baseScript }
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar base portável' }
} else {
    Write-Host '[1/5] Reutilizando base portável existente em dist-portable\WorkLine.' -ForegroundColor DarkGray
}

# 2. Clonar para staging limpo (SEM .exe customizado!)
Write-Host '[2/5] Preparando staging limpo (apenas binários oficiais assinados)...' -ForegroundColor Cyan
if (Test-Path $stageDir) { Remove-Item -Recurse -Force $stageDir }
Copy-Item -Path $baseBundle -Destination $stageDir -Recurse -Force
Remove-Item -Force (Join-Path $stageDir 'WorkLine.exe') -ErrorAction SilentlyContinue
Remove-Item -Force (Join-Path $stageDir 'WorkLine.vbs') -ErrorAction SilentlyContinue

# 3. Proteger Backend: esbuild + bytenode (bytecode binário V8 .jsc)
Write-Host '[3/5] Protegendo Backend (bundle único + bytecode binário V8 .jsc)...' -ForegroundColor Cyan
$stageBackend = Join-Path $stageDir 'app\backend'
$stageDist = Join-Path $stageBackend 'dist'
$portableNode = Join-Path $stageDir 'runtime\node\node.exe'

# Manter APENAS bytenode e puppeteer em node_modules (todo o resto já está embutido em server.jsc!)
Remove-Item -Recurse -Force (Join-Path $stageBackend 'node_modules') -ErrorAction SilentlyContinue
$minimalPkg = @{
    name         = 'workline-backend'
    private      = $true
    dependencies = @{
        bytenode  = '^1.5.6'
        puppeteer = '^24.7.1'
    }
} | ConvertTo-Json -Depth 3
Set-Content -Path (Join-Path $stageBackend 'package.json') -Value $minimalPkg -Encoding UTF8
Remove-Item -Force (Join-Path $stageBackend 'package-lock.json') -ErrorAction SilentlyContinue

Push-Location $stageBackend
try {
    $env:PUPPETEER_SKIP_DOWNLOAD = 'true'
    & npm install --omit=dev --no-audit --no-fund --silent
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar dependências mínimas (bytenode/puppeteer)' }
} finally {
    Pop-Location
}

if (Test-Path $stageDist) { Remove-Item -Recurse -Force $stageDist }
New-Item -ItemType Directory -Force -Path $stageDist | Out-Null
$bundleCjs = Join-Path $stageDist 'server.cjs'

Push-Location (Join-Path $rootDir 'apps\backend')
try {
    & npx --yes esbuild src/main.ts `
        --bundle --platform=node --target=node22 --format=cjs `
        --minify --legal-comments=none --external:puppeteer `
        "--outfile=$bundleCjs"
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao empacotar backend com esbuild' }
} finally {
    Pop-Location
}

$serverJsc = Join-Path $stageDist 'server.jsc'
Push-Location $stageBackend
try {
    & $portableNode -e "const bytenode = require('bytenode'); bytenode.compileFile({ filename: 'dist/server.cjs', output: 'dist/server.jsc' });"
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $serverJsc)) { throw 'Falha ao compilar server.jsc' }
} finally {
    Pop-Location
}

Remove-Item -Force $bundleCjs
Set-Content -Path (Join-Path $stageDist 'entry.cjs') -Value "require('bytenode');`r`nrequire('./server.jsc');`r`n" -Encoding ASCII

if (-not $IncludeEnv) {
    Remove-Item -Force (Join-Path $stageBackend '.env') -ErrorAction SilentlyContinue
}

# 4. Injetar chave pública RSA-2048 + compilar Python para .pyc (-OO) e remover .py e .map
Write-Host '[4/5] Configurando licença RSA-2048 e compilando Python para bytecode (.pyc)...' -ForegroundColor Cyan
Get-ChildItem -Path (Join-Path $stageDir 'app\frontend') -Recurse -Filter '*.map' | Remove-Item -Force -ErrorAction SilentlyContinue

$privateKeyFile = Join-Path $cacheDir 'signing-private.xml'
$rsa = New-Object System.Security.Cryptography.RSACryptoServiceProvider(2048)
try {
    if (Test-Path $privateKeyFile) {
        $rsa.FromXmlString((Get-Content -Path $privateKeyFile -Raw -Encoding UTF8))
    } else {
        Set-Content -Path $privateKeyFile -Value ($rsa.ToXmlString($true)) -Encoding UTF8
    }
    $privateKeyXml = $rsa.ToXmlString($true)
    $pubParams = $rsa.ExportParameters($false)
    $modulusB64 = [Convert]::ToBase64String($pubParams.Modulus)
    $exponentB64 = [Convert]::ToBase64String($pubParams.Exponent)
} finally {
    $rsa.Dispose()
}

$versionTag = (Get-FileHash -Path $serverJsc -Algorithm SHA256).Hash.Substring(0, 16).ToLower()
$dummyKeyBytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($dummyKeyBytes)
$rng.Dispose()

# Salvar segredo da release APENAS na sua máquina (.portable-cache\release-secret.json)
$releaseSecret = @{
    versionTag    = $versionTag
    packageKeyB64 = [Convert]::ToBase64String($dummyKeyBytes)
    privateKeyXml = $privateKeyXml
    createdAt     = (Get-Date).ToUniversalTime().ToString('o')
} | ConvertTo-Json -Depth 4
Set-Content -Path (Join-Path $cacheDir 'release-secret.json') -Value $releaseSecret -Encoding UTF8

# Preparar license_guard.py com chave pública e versão, compilar todos os .py -> .pyc e remover .py
$portablePy = Join-Path $stageDir 'runtime\python\python.exe'
$guardSrc = Get-Content -Path (Join-Path $rootDir 'apps\desktop\license_guard.py') -Raw -Encoding UTF8
$guardSrc = $guardSrc.Replace('__WORKLINE_RSA_MODULUS_B64__', $modulusB64)
$guardSrc = $guardSrc.Replace('__WORKLINE_RSA_EXPONENT_B64__', $exponentB64)
$guardSrc = $guardSrc.Replace('__WORKLINE_VERSION_TAG__', $versionTag)

$stageGuardPy = Join-Path $stageDir 'app\license_guard.py'
Set-Content -Path $stageGuardPy -Value $guardSrc -Encoding UTF8
Copy-Item -Path (Join-Path $rootDir 'apps\desktop\embedded_routing.py') -Destination (Join-Path $stageDir 'app\embedded_routing.py') -Force
Copy-Item -Path (Join-Path $rootDir 'apps\desktop\launcher.py') -Destination (Join-Path $stageDir 'app\launcher.py') -Force

foreach ($pair in @(
    @((Join-Path $stageDir 'app\license_guard.py'), (Join-Path $stageDir 'app\license_guard.pyc')),
    @((Join-Path $stageDir 'app\embedded_routing.py'), (Join-Path $stageDir 'app\embedded_routing.pyc')),
    @((Join-Path $stageDir 'app\launcher.py'), (Join-Path $stageDir 'app\launcher.pyc'))
)) {
    $srcPy = $pair[0]
    $dstPyc = $pair[1]
    & $portablePy -OO -c "import py_compile; py_compile.compile(r'$srcPy', cfile=r'$dstPyc', doraise=True)"
    if ($LASTEXITCODE -ne 0) { throw "Falha ao compilar $srcPy" }
    Remove-Item -Force $srcPy
}
# Remove routing-server.py avulso pois o Valhalla agora roda unificado dentro do launcher
Remove-Item -Force (Join-Path $stageDir 'data\runtime\routing-server.py') -ErrorAction SilentlyContinue
Remove-Item -Force (Join-Path $stageDir 'data\runtime\routing-server.pyc') -ErrorAction SilentlyContinue

# Garantir assets (ícone .ico e logo .png) no staging
$assetsSrc = Join-Path $rootDir 'apps\desktop\assets'
if (Test-Path $assetsSrc) {
    Copy-Item -Path $assetsSrc -Destination (Join-Path $stageDir 'app\assets') -Recurse -Force
}

# Criar Iniciar-WorkLine.bat (3 linhas limpas, zero .exe customizado!)
$batContent = "@echo off`r`ncd /d `"%~dp0`"`r`nstart `"`" `"runtime\python\pythonw.exe`" `"app\launcher.pyc`"`r`n"
Set-Content -Path (Join-Path $stageDir 'Iniciar-WorkLine.bat') -Value $batContent -Encoding ASCII

# Criar Criar-Atalho-WorkLine.bat (cria ícone oficial WorkLine na Área de Trabalho e Menu Iniciar)
$shortcutBat = @"
@echo off
set "APP_DIR=%~dp0"
set "APP_DIR=%APP_DIR:~0,-1%"
powershell -NoProfile -ExecutionPolicy Bypass -Command "`$ws = New-Object -ComObject WScript.Shell; foreach (`$dir in @([Environment]::GetFolderPath('Desktop'), (Join-Path [Environment]::GetFolderPath('Programs') ''))) { `$lnk = `$ws.CreateShortcut((Join-Path `$dir 'WorkLine.lnk')); `$lnk.TargetPath = Join-Path '%APP_DIR%' 'runtime\python\pythonw.exe'; `$lnk.Arguments = '\"' + (Join-Path '%APP_DIR%' 'app\launcher.pyc') + '\"'; `$lnk.WorkingDirectory = '%APP_DIR%'; `$lnk.IconLocation = (Join-Path '%APP_DIR%' 'app\assets\workline.ico') + ',0'; `$lnk.Description = 'WorkLine Desktop'; `$lnk.Save() }; Write-Host '[OK] Atalho WorkLine criado na Area de Trabalho e Menu Iniciar!' -ForegroundColor Green"
pause
"@
Set-Content -Path (Join-Path $stageDir 'Criar-Atalho-WorkLine.bat') -Value $shortcutBat -Encoding ASCII

# Remover ferramentas de dev/compilação do Python portável que não são usadas em runtime (~65 MB economizados)
Write-Host '      Limpando arquivos de dev do runtime Python (pip, setuptools, wheel, binários de build)...' -ForegroundColor DarkGray
$sitePackages = Join-Path $stageDir 'runtime\python\Lib\site-packages'
foreach ($unused in @(
    'pip', 'setuptools', 'wheel', 'pkg_resources', '_distutils_hack',
    'valhalla\bin'
)) {
    $p = Join-Path $sitePackages $unused
    if (Test-Path $p) { Remove-Item -Recurse -Force $p -ErrorAction SilentlyContinue }
}
Get-ChildItem -Path $sitePackages -Directory -Filter '*.dist-info' -ErrorAction SilentlyContinue | Where-Object {
    $_.Name -match '^(pip|setuptools|wheel)-'
} | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
Get-ChildItem -Path (Join-Path $stageDir 'runtime\python') -Recurse -Directory -Filter '__pycache__' -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force (Join-Path $stageDir 'runtime\python\Scripts') -ErrorAction SilentlyContinue

# 5. Compactar em 1 único arquivo WorkLine-Portable.zip (compressão Optimal)
Write-Host '[5/5] Gerando arquivo único dist-portable\WorkLine-Portable.zip (compressão máxima)...' -ForegroundColor Cyan
if (Test-Path $finalZip) { Remove-Item -Force $finalZip }
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($stageDir, $finalZip, [System.IO.Compression.CompressionLevel]::Optimal, $true)
Remove-Item -Recurse -Force $stageDir -ErrorAction SilentlyContinue

$sizeMb = [Math]::Round((Get-Item $finalZip).Length / 1MB, 1)
Write-Host "`n[OK] Pacote único EDR-friendly gerado com sucesso!" -ForegroundColor Green
Write-Host "     Arquivo: $finalZip ($sizeMb MB)" -ForegroundColor Green
Write-Host "     Versão:  $versionTag" -ForegroundColor DarkGray
Write-Host "`nPara liberar o acesso ao seu amigo (sem reempacotar):" -ForegroundColor Cyan
Write-Host "     powershell -ExecutionPolicy Bypass -File .\scripts\generate-license.ps1 -User `"Amigo`" -Days 30" -ForegroundColor Yellow
