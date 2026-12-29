# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietario e confidencial. Uso nao autorizado e proibido.
#
# Publica uma nova release de atualizacao do WorkLine no GitHub com 1 comando:
#   1) Auditoria de seguranca no Git (bloqueia se .env/dados operacionais/chaves estiverem rastreados)
#   2) Bump opcional de versao no package.json
#   3) Gera WorkLine-Update-vX.Y.Z.zip (~2-3 MB, SEM .env e SEM dados sensiveis) + latest.json
#   4) Auditoria do conteudo do ZIP antes de subir
#   5) Publica a Release no GitHub via gh CLI ou GITHUB_TOKEN (do ambiente ou .env)
#
# Exemplo:
#   npm run release -- -Version "2.2.2" -Notes "Melhorias no relatorio HTML e Setup"

param(
    [string]$Version = '',
    [string]$Notes = 'Melhorias de desempenho e correcoes gerais.',
    [switch]$SkipCompile,
    [switch]$Draft
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$rootDir = Resolve-Path (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) '..')
$outRoot = Join-Path $rootDir 'dist-portable'
$pkgPath = Join-Path $rootDir 'package.json'
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

# 1. Auditoria de seguranca no Git (nenhum arquivo sensivel rastreado)
Write-Host '[1/5] Executando auditoria de seguranca no repositorio...' -ForegroundColor Cyan
$tracked = & git -C $rootDir ls-files
$forbiddenGit = @('(^|/)\.env($|\.)', '(^|/)polos\.json$', '(^|/)bases\.json$', 'signing-private\.xml$', 'release-secret\.json$', '\.license$')
foreach ($f in $tracked) {
    if ($f -match '\.example(\.|$)') { continue }
    foreach ($pat in $forbiddenGit) {
        if ($f -match $pat) {
            throw "BLOQUEIO DE SEGURANCA: arquivo sensivel rastreado no Git: $f. Remova com 'git rm --cached' antes de publicar."
        }
    }
}

# 2. Atualizar versao no package.json (se -Version for informado)
$pkgRaw = Get-Content -Path $pkgPath -Raw -Encoding UTF8
$pkgObj = $pkgRaw | ConvertFrom-Json
$targetVersion = if ($Version) { ($Version.Trim() -replace '^v', '') } else { [string]$pkgObj.version }
if ($targetVersion -notmatch '^\d+\.\d+\.\d+$') {
    throw "Versao invalida: '$targetVersion'. Use formato SemVer (ex.: 2.2.2)."
}
if ($targetVersion -ne [string]$pkgObj.version) {
    Write-Host "[2/5] Atualizando versao para v$targetVersion..." -ForegroundColor Cyan
    $updatedPkg = [regex]::Replace($pkgRaw, '"version"\s*:\s*"[^"]+"', "`"version`": `"$targetVersion`"", 1)
    [System.IO.File]::WriteAllText($pkgPath, $updatedPkg, $utf8NoBom)
} else {
    Write-Host "[2/5] Usando versao atual do package.json: v$targetVersion" -ForegroundColor DarkGray
}

# Descobrir owner/repo dinamicamente via git remote origin (sem hardcode)
$remoteUrl = (& git -C $rootDir remote get-url origin).Trim()
if ($remoteUrl -match 'github\.com[:/]([^/]+)/([^/.]+?)(?:\.git)?$') {
    $ghOwner = $Matches[1]
    $ghRepo  = $Matches[2]
} else {
    throw "Nao foi possivel identificar repositorio GitHub a partir de origin: $remoteUrl"
}

$zipName = "WorkLine-Update-v$targetVersion.zip"
$expectedUrl = "https://github.com/$ghOwner/$ghRepo/releases/download/v$targetVersion/$zipName"

# 3. Gerar pacote de atualizacao leve (sem .env)
Write-Host "[3/5] Gerando pacote leve $zipName..." -ForegroundColor Cyan
$buildArgs = @('-ExecutionPolicy', 'Bypass', '-File', (Join-Path $rootDir 'scripts\build-update-zip.ps1'), '-Notes', $Notes, '-DownloadUrl', $expectedUrl)
if (-not $SkipCompile) { $buildArgs += '-Compile' }
& powershell @buildArgs
if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar pacote de atualizacao.' }

$zipPath = Join-Path $outRoot $zipName
$manifestPath = Join-Path $outRoot 'latest.json'

# 4. Inspecionar conteudo final do ZIP antes de publicar
Write-Host '[4/5] Auditando conteudo interno do ZIP...' -ForegroundColor Cyan
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
try {
    $badEntries = $z.Entries | Where-Object {
        $_.Name -match '(^\.env$|\.env\.|^polos\.json$|^bases\.json$|signing-private\.xml$|release-secret\.json$|\.csv$|\.xlsx?$|\.map$|\.py$|\.license$)'
    }
    if ($badEntries) {
        $names = ($badEntries | ForEach-Object { $_.FullName }) -join ', '
        throw "BLOQUEIO DE SEGURANCA: arquivo proibido encontrado no ZIP: $names"
    }
    $hasJsc = $z.Entries | Where-Object { $_.FullName -replace '\\','/' -match 'app/backend/dist/server\.jsc$' }
    if (-not $hasJsc) { throw 'ZIP invalido: server.jsc nao encontrado.' }
} finally { $z.Dispose() }

# 5. Publicar Release no GitHub (via gh CLI ou GITHUB_TOKEN)
Write-Host "[5/5] Publicando Release v$targetVersion em $ghOwner/$ghRepo..." -ForegroundColor Cyan
$tag = "v$targetVersion"

if (Get-Command gh -ErrorAction SilentlyContinue) {
    $ghArgs = @('release', 'create', $tag, $zipPath, $manifestPath, '--title', "WorkLine $tag", '--notes', $Notes)
    if ($Draft) { $ghArgs += '--draft' }
    & gh @ghArgs
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao publicar release via GitHub CLI (gh).' }
    Write-Host "`n[OK] Release $tag publicada com sucesso via GitHub CLI!" -ForegroundColor Green
    exit 0
}

$token = $env:GITHUB_TOKEN
if (-not $token) {
    $envFile = Join-Path $rootDir 'apps\backend\.env'
    if (Test-Path $envFile) {
        foreach ($ln in (Get-Content -Path $envFile -Encoding UTF8 -ErrorAction SilentlyContinue)) {
            if ($ln.Trim() -match '^GITHUB_TOKEN\s*=\s*(.+)$') { $token = $Matches[1].Trim().Trim('"').Trim("'") }
        }
    }
}
if (-not $token) {
    Write-Host "`n[AVISO] Pacote $zipPath auditado e pronto, mas nem 'gh' CLI nem GITHUB_TOKEN foram encontrados." -ForegroundColor Yellow
    Write-Host "        Instale/autentique 'gh auth login' ou defina GITHUB_TOKEN no ambiente/.env para upload automatico." -ForegroundColor Yellow
    exit 0
}

$headers = @{ Authorization = "Bearer $token"; Accept = 'application/vnd.github+json'; 'User-Agent' = 'WorkLine-Release' }
$body = @{ tag_name = $tag; name = "WorkLine $tag"; body = $Notes; draft = [bool]$Draft; prerelease = $false } | ConvertTo-Json
$rel = Invoke-RestMethod -Method Post -Uri "https://api.github.com/repos/$ghOwner/$ghRepo/releases" -Headers $headers -Body $body -ContentType 'application/json'
$uploadBase = ($rel.upload_url -replace '\{\?name,label\}$', '')

foreach ($assetFile in @($zipPath, $manifestPath)) {
    $aName = [System.IO.Path]::GetFileName($assetFile)
    $ctype = if ($aName.EndsWith('.json')) { 'application/json' } else { 'application/zip' }
    Invoke-RestMethod -Method Post -Uri "$uploadBase`?name=$([Uri]::EscapeDataString($aName))" -Headers $headers -InFile $assetFile -ContentType $ctype | Out-Null
}

Write-Host "`n[OK] Release $tag publicada com sucesso no GitHub!" -ForegroundColor Green
Write-Host "     URL: $($rel.html_url)" -ForegroundColor Cyan
