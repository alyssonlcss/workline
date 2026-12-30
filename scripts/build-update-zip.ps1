# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietario e confidencial. Uso nao autorizado e proibido.
#
# Gera um pacote leve de atualizacao (apenas pasta app/: ~2-3 MB) + manifesto latest.json
# para distribuicao via URL remota (GitHub Releases / HTTP) ou envio direto (.zip) ao Setup-WorkLine.
#
# Uso:
#   powershell -ExecutionPolicy Bypass -File .\scripts\build-update-zip.ps1 -Compile -Notes "Melhorias no relatorio HTML"

param(
    [switch]$Compile,
    [string]$Notes = 'Melhorias de desempenho e correcoes gerais.',
    [string]$NotesFile = '',
    [string]$DownloadUrl = '',
    [string]$PublicModulusB64 = $env:WORKLINE_RSA_MODULUS_B64,
    [string]$PublicExponentB64 = $env:WORKLINE_RSA_EXPONENT_B64
)

$ErrorActionPreference = 'Stop'
if ($NotesFile -and (Test-Path $NotesFile)) {
    $Notes = [System.IO.File]::ReadAllText((Resolve-Path $NotesFile), [System.Text.Encoding]::UTF8).Trim()
}

$rootDir   = Resolve-Path (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) '..')
$cacheDir  = Join-Path $rootDir '.portable-cache'
$outRoot   = Join-Path $rootDir 'dist-portable'
$baseDir   = Join-Path $outRoot 'WorkLine'
$stageDir  = Join-Path $outRoot 'WorkLine-Update-Stage'
$stageApp  = Join-Path $stageDir 'app'
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

$rootPkg = Get-Content -Path (Join-Path $rootDir 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$appVersion = [string]$rootPkg.version
$majorVer = ($appVersion -split '\.')[0]
$versionTag = "WKLN-V$majorVer"

if ($Compile) {
    Write-Host '[1/4] Compilando Backend e Frontend...' -ForegroundColor Cyan
    Push-Location (Join-Path $rootDir 'apps\backend')
    try { & npm run build; if ($LASTEXITCODE -ne 0) { throw 'Falha no build do Backend' } } finally { Pop-Location }

    Push-Location (Join-Path $rootDir 'apps\frontend')
    try { & npm run build; if ($LASTEXITCODE -ne 0) { throw 'Falha no build do Frontend' } } finally { Pop-Location }
}

$portableNode = Join-Path $baseDir 'runtime\node\node.exe'
$portablePy   = Join-Path $baseDir 'runtime\python\python.exe'
if (-not (Test-Path $portableNode)) {
    $sysNode = (Get-Command node -ErrorAction SilentlyContinue)
    if ($sysNode) { $portableNode = $sysNode.Source }
}
if (-not (Test-Path $portablePy)) {
    $sysPy = (Get-Command python -ErrorAction SilentlyContinue)
    if ($sysPy) { $portablePy = $sysPy.Source }
}
$privateKeyFile = Join-Path $cacheDir 'signing-private.xml'
if (-not (Test-Path $portableNode) -or -not (Test-Path $portablePy)) {
    throw "Runtime Node/Python nao encontrado em $baseDir nem no PATH."
}
if ((-not $PublicModulusB64 -or -not $PublicExponentB64) -and (-not (Test-Path $privateKeyFile))) {
    throw "Informe WORKLINE_RSA_MODULUS_B64/EXPONENT_B64 ou gere o pacote inicial primeiro para criar $privateKeyFile."
}

if (Test-Path $stageDir) { Remove-Item -Recurse -Force $stageDir }
New-Item -ItemType Directory -Force -Path (Join-Path $stageApp 'backend\dist') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $stageApp 'frontend') | Out-Null

# 1. Empacotar Backend (esbuild + bytenode .jsc; modulos Puppeteer page.evaluate separados em CJS minificado)
Write-Host '[2/4] Gerando backend protegido (server.jsc)...' -ForegroundColor Cyan
$stageDist = Join-Path $stageApp 'backend\dist'
$bundleCjs = Join-Path $stageDist 'server.cjs'
$bundlerScript = Join-Path $rootDir 'scripts\bundle-backend-protected.mjs'
$toolsCache = Join-Path $cacheDir 'build-tools'
$toolsNodeModules = Join-Path $toolsCache 'node_modules'
if (-not (Test-Path (Join-Path $toolsNodeModules 'esbuild'))) {
    New-Item -ItemType Directory -Force -Path $toolsCache | Out-Null
    $toolsPkg = @{ name = 'workline-build-tools'; private = $true; dependencies = @{ bytenode = '^1.5.6'; esbuild = '^0.25.0' } } | ConvertTo-Json -Depth 3
    [System.IO.File]::WriteAllText((Join-Path $toolsCache 'package.json'), $toolsPkg, $utf8NoBom)
    Push-Location $toolsCache
    try {
        & npm install --no-audit --no-fund --loglevel=error
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar esbuild/bytenode' }
    } finally { Pop-Location }
}
& $portableNode $bundlerScript (Join-Path $rootDir 'apps\backend') $stageDist $toolsNodeModules
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $bundleCjs)) { throw 'Falha ao empacotar backend com esbuild' }

$minimalPkg = @{
    name         = 'workline-backend'
    private      = $true
    dependencies = @{ bytenode = '^1.5.6'; puppeteer = '^24.7.1' }
} | ConvertTo-Json -Depth 3
[System.IO.File]::WriteAllText((Join-Path $stageApp 'backend\package.json'), $minimalPkg, $utf8NoBom)

# Compila server.jsc usando o bytenode (local ou temporario)
$serverJsc = Join-Path $stageApp 'backend\dist\server.jsc'
$baseNodeModules = Join-Path $rootDir 'apps\backend\node_modules'
Push-Location (Join-Path $stageApp 'backend')
try {
    if (Test-Path (Join-Path $toolsNodeModules 'bytenode')) {
        $env:NODE_PATH = $toolsNodeModules
        & $portableNode -e "const bytenode = require('bytenode'); bytenode.compileFile({ filename: 'dist/server.cjs', output: 'dist/server.jsc' });"
    } elseif (Test-Path (Join-Path $baseNodeModules 'bytenode')) {
        $env:NODE_PATH = $baseNodeModules
        & $portableNode -e "const bytenode = require('bytenode'); bytenode.compileFile({ filename: 'dist/server.cjs', output: 'dist/server.jsc' });"
    }
    if (-not (Test-Path $serverJsc)) {
        Remove-Item Env:NODE_PATH -ErrorAction SilentlyContinue
        $env:PUPPETEER_SKIP_DOWNLOAD = 'true'
        & npm install --omit=dev --no-audit --no-fund --loglevel=error
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar bytenode temporario' }
        & $portableNode -e "const bytenode = require('bytenode'); bytenode.compileFile({ filename: 'dist/server.cjs', output: 'dist/server.jsc' });"
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao compilar server.jsc com bytenode' }
        Remove-Item -Recurse -Force (Join-Path $stageApp 'backend\node_modules') -ErrorAction SilentlyContinue
        Remove-Item -Force (Join-Path $stageApp 'backend\package-lock.json') -ErrorAction SilentlyContinue
    }
    if (-not (Test-Path $serverJsc)) { throw 'Falha ao compilar server.jsc' }
} finally {
    Pop-Location
    Remove-Item Env:NODE_PATH -ErrorAction SilentlyContinue
}
Remove-Item -Force $bundleCjs
Set-Content -Path (Join-Path $stageApp 'backend\dist\entry.cjs') -Value "require('bytenode');`r`nrequire('./server.jsc');`r`n" -Encoding ASCII

# 2. Copiar Frontend (sem .map) + Assets + Launcher (.pyc) + Setup scripts
Write-Host '[3/4] Copiando Frontend e compilando Launcher (.pyc)...' -ForegroundColor Cyan
Copy-Item -Path (Join-Path $rootDir 'apps\frontend\dist\workline-frontend\browser\*') -Destination (Join-Path $stageApp 'frontend') -Recurse -Force
Get-ChildItem -Path (Join-Path $stageApp 'frontend') -Recurse -Filter '*.map' | Remove-Item -Force -ErrorAction SilentlyContinue
if (Test-Path (Join-Path $rootDir 'apps\desktop\assets')) {
    Copy-Item -Path (Join-Path $rootDir 'apps\desktop\assets') -Destination (Join-Path $stageApp 'assets') -Recurse -Force
}

if ($PublicModulusB64 -and $PublicExponentB64) {
    $modulusB64  = $PublicModulusB64.Trim()
    $exponentB64 = $PublicExponentB64.Trim()
} else {
    $rsa = New-Object System.Security.Cryptography.RSACryptoServiceProvider(2048)
    try {
        $rsa.FromXmlString((Get-Content -Path $privateKeyFile -Raw -Encoding UTF8))
        $pubParams   = $rsa.ExportParameters($false)
        $modulusB64  = [Convert]::ToBase64String($pubParams.Modulus)
        $exponentB64 = [Convert]::ToBase64String($pubParams.Exponent)
    } finally { $rsa.Dispose() }
}

$guardSrc = Get-Content -Path (Join-Path $rootDir 'apps\desktop\license_guard.py') -Raw -Encoding UTF8
$guardSrc = $guardSrc.Replace('__WORKLINE_RSA_MODULUS_B64__', $modulusB64)
$guardSrc = $guardSrc.Replace('__WORKLINE_RSA_EXPONENT_B64__', $exponentB64)
$guardSrc = $guardSrc.Replace('__WORKLINE_VERSION_TAG__', $versionTag)
[System.IO.File]::WriteAllText((Join-Path $stageApp 'license_guard.py'), $guardSrc, $utf8NoBom)
Copy-Item -Path (Join-Path $rootDir 'apps\desktop\embedded_routing.py') -Destination (Join-Path $stageApp 'embedded_routing.py') -Force
Copy-Item -Path (Join-Path $rootDir 'apps\desktop\windows_shortcut.py') -Destination (Join-Path $stageApp 'windows_shortcut.py') -Force
Copy-Item -Path (Join-Path $rootDir 'apps\desktop\launcher.py') -Destination (Join-Path $stageApp 'launcher.py') -Force

foreach ($name in @('license_guard', 'embedded_routing', 'windows_shortcut', 'launcher')) {
    $srcPy  = Join-Path $stageApp "$name.py"
    $dstPyc = Join-Path $stageApp "$name.pyc"
    & $portablePy -OO -c "import py_compile; py_compile.compile(r'$srcPy', cfile=r'$dstPyc', doraise=True)"
    if ($LASTEXITCODE -ne 0) { throw "Falha ao compilar $srcPy" }
    Remove-Item -Force $srcPy
}

Copy-Item -Path (Join-Path $rootDir 'scripts\portable-setup-runtime.ps1') -Destination (Join-Path $stageApp 'setup-runtime.ps1') -Force
Copy-Item -Path (Join-Path $rootDir 'scripts\setup-utils.ps1') -Destination (Join-Path $stageApp 'setup-utils.ps1') -Force
Copy-Item -Path (Join-Path $rootDir 'scripts\setup-core.ps1') -Destination (Join-Path $stageApp 'setup-core.ps1') -Force
Copy-Item -Path (Join-Path $rootDir 'scripts\setup-manager.ps1') -Destination (Join-Path $stageApp 'setup-manager.ps1') -Force

$verJson = @{ version = $appVersion; channel = $versionTag; builtAt = (Get-Date).ToUniversalTime().ToString('o') } | ConvertTo-Json -Depth 2
[System.IO.File]::WriteAllText((Join-Path $stageApp 'version.json'), $verJson, $utf8NoBom)

# Auditoria de seguranca: garante ZERO .env, credenciais, arquivos operacionais ou codigo fonte no ZIP
$forbiddenPatterns = @('\.env$', '\.env\.', 'polos\.json$', 'bases\.json$', 'signing-private\.xml$', 'release-secret\.json$', '\.csv$', '\.xlsx?$', '\.map$', '\.py$', '\.license$')
$stageFiles = Get-ChildItem -Path $stageDir -Recurse -File
foreach ($f in $stageFiles) {
    foreach ($pat in $forbiddenPatterns) {
        if ($f.Name -match $pat) {
            Remove-Item -Recurse -Force $stageDir -ErrorAction SilentlyContinue
            throw "BLOQUEIO DE SEGURANCA: arquivo proibido detectado no pacote de atualizacao: $($f.FullName)"
        }
    }
}

# 3. Gerar WorkLine-Update-vX.Y.Z.zip + latest.json
Write-Host "[4/4] Gerando WorkLine-Update-v$appVersion.zip e latest.json..." -ForegroundColor Cyan
$zipName = "WorkLine-Update-v$appVersion.zip"
$zipPath = Join-Path $outRoot $zipName
if (Test-Path $zipPath) { Remove-Item -Force $zipPath }
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($stageDir, $zipPath, [System.IO.Compression.CompressionLevel]::Optimal, $false)
Remove-Item -Recurse -Force $stageDir -ErrorAction SilentlyContinue

$sha256 = (Get-FileHash -Path $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
$manifest = @{
    version     = $appVersion
    channel     = $versionTag
    fileName    = $zipName
    sha256      = $sha256
    downloadUrl = $DownloadUrl
    notes       = $Notes
    releasedAt  = (Get-Date).ToUniversalTime().ToString('o')
} | ConvertTo-Json -Depth 3
[System.IO.File]::WriteAllText((Join-Path $outRoot 'latest.json'), $manifest, $utf8NoBom)

$sizeMb = [Math]::Round((Get-Item $zipPath).Length / 1MB, 2)
Write-Host "`n[OK] Pacote de atualizacao leve gerado!" -ForegroundColor Green
Write-Host "     Arquivo:   $zipPath ($sizeMb MB)" -ForegroundColor Green
Write-Host "     Manifesto: $(Join-Path $outRoot 'latest.json')" -ForegroundColor DarkGray
Write-Host "     SHA-256:   $sha256" -ForegroundColor DarkGray
