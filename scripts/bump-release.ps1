# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietario e confidencial. Uso nao autorizado e proibido.
#
# Prepara e dispara uma nova release automatica pelo GitHub Actions com 1 comando:
#   1) Atualiza "version" no package.json
#   2) Promove "## [Unreleased]" no CHANGELOG.md para "## [X.Y.Z] - AAAA-MM-DD"
#      (ou gera automaticamente a partir dos commits desde a ultima tag)
#   3) Faz commit, push da branch atual, cria tag vX.Y.Z e faz push da tag
#
# Uso:
#   npm run release:tag -- 2.2.2

param(
    [Parameter(Mandatory = $true, Position = 0)]
    [string]$Version,
    [switch]$NoPush
)

$ErrorActionPreference = 'Stop'

$rootDir = Resolve-Path (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) '..')
$pkgPath = Join-Path $rootDir 'package.json'
$chgPath = Join-Path $rootDir 'CHANGELOG.md'
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

$ver = ($Version.Trim() -replace '^v', '')
if ($ver -notmatch '^\d+\.\d+\.\d+$') {
    throw "Versao invalida: '$Version'. Use formato SemVer (ex.: 2.2.2)."
}
$tag = "v$ver"

# Verifica se ha alteracoes nao commitadas antes de gerar a release
$dirty = & git -C $rootDir status --porcelain
if ($dirty) {
    throw "Ha alteracoes nao commitadas no repositorio. Faca commit antes de rodar release:tag."
}

$existingTag = & git -C $rootDir tag -l $tag
if ($existingTag) {
    throw "A tag $tag ja existe no repositorio."
}

# 1. Atualizar versao no package.json
$pkgRaw = [System.IO.File]::ReadAllText($pkgPath, [System.Text.Encoding]::UTF8)
$updatedPkg = [regex]::Replace($pkgRaw, '"version"\s*:\s*"[^"]+"', "`"version`": `"$ver`"", 1)
[System.IO.File]::WriteAllText($pkgPath, $updatedPkg, $utf8NoBom)

# 2. Atualizar CHANGELOG.md automaticamente
$today = Get-Date -Format 'yyyy-MM-dd'
$chgRaw = if (Test-Path $chgPath) { [System.IO.File]::ReadAllText($chgPath, [System.Text.Encoding]::UTF8) } else { "# Changelog`r`n`r`n## [Unreleased]`r`n" }

$unrelPattern = '(?s)(## \[Unreleased\]\r?\n)(.*?)(?=\r?\n## \[|\z)'
$match = [regex]::Match($chgRaw, $unrelPattern)
$unrelBody = if ($match.Success) { $match.Groups[2].Value.Trim() } else { '' }

if (-not $unrelBody) {
    # Gera automaticamente a partir dos commits desde a ultima tag
    $prevTag = (& git -C $rootDir describe --tags --abbrev=0 2>$null)
    $range = if ($prevTag) { "$($prevTag.Trim())..HEAD" } else { 'HEAD' }
    $commits = & git -C $rootDir log $range --no-merges --pretty=format:'%s' | Where-Object { $_ -and $_ -notmatch '^chore:\s*release\b' }

    $added = @(); $fixed = @(); $changed = @()
    foreach ($c in $commits) {
        if ($c -match '^feat(\([^)]+\))?:\s*(.+)$')     { $added += "- $($Matches[2].Trim())" }
        elseif ($c -match '^fix(\([^)]+\))?:\s*(.+)$') { $fixed += "- $($Matches[2].Trim())" }
        else {
            $clean = ($c -replace '^[a-z]+(\([^)]+\))?:\s*', '').Trim()
            $changed += "- $clean"
        }
    }

    $parts = @()
    if ($added.Count -gt 0)   { $parts += "### Adicionado`r`n" + ($added -join "`r`n") }
    if ($changed.Count -gt 0) { $parts += "### Alterado`r`n" + ($changed -join "`r`n") }
    if ($fixed.Count -gt 0)   { $parts += "### Corrigido`r`n" + ($fixed -join "`r`n") }
    if ($parts.Count -eq 0)   { $parts += "### Alterado`r`n- Melhorias de desempenho e correcoes gerais." }
    $unrelBody = $parts -join "`r`n`r`n"
}

$newSection = "## [Unreleased]`r`n`r`n## [$ver] - $today`r`n`r`n$unrelBody`r`n"
if ($match.Success) {
    $updatedChg = $chgRaw.Substring(0, $match.Index) + $newSection + $chgRaw.Substring($match.Index + $match.Length)
} else {
    $updatedChg = "$newSection`r`n$chgRaw"
}
[System.IO.File]::WriteAllText($chgPath, $updatedChg, $utf8NoBom)

# 3. Commit, tag e push
& git -C $rootDir add package.json CHANGELOG.md
& git -C $rootDir commit -m "chore: release $tag"
if ($LASTEXITCODE -ne 0) { throw 'Falha ao commitar bump de versao e CHANGELOG.md.' }

& git -C $rootDir tag $tag
if ($LASTEXITCODE -ne 0) { throw "Falha ao criar tag $tag." }

if (-not $NoPush) {
    $branch = (& git -C $rootDir rev-parse --abbrev-ref HEAD).Trim()
    & git -C $rootDir push origin $branch
    if ($LASTEXITCODE -ne 0) { throw "Falha ao enviar branch $branch." }
    & git -C $rootDir push origin $tag
    if ($LASTEXITCODE -ne 0) { throw "Falha ao enviar tag $tag." }
    Write-Host "`n[OK] Release $tag disparada! CHANGELOG.md atualizado e GitHub Actions iniciado." -ForegroundColor Green
} else {
    Write-Host "`n[OK] Commit e tag $tag criados localmente (push ignorado via -NoPush)." -ForegroundColor Yellow
}
