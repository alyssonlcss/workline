# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietário e confidencial. Uso não autorizado é proibido.
#
# Gera chaves de licença assinadas (RSA-2048) DEPOIS que WorkLine-Portable.exe já foi compilado.
# Somente quem possui .portable-cache\release-secret.json (sua máquina) consegue gerar chaves válidas.
#
# Exemplos:
#   powershell -ExecutionPolicy Bypass -File .\scripts\generate-license.ps1 -User "Joao" -Days 30
#   powershell -ExecutionPolicy Bypass -File .\scripts\generate-license.ps1 -User "Maria" -Days 0

param(
    [string]$User = 'Usuario',
    [int]$Days = 0
)

$ErrorActionPreference = 'Stop'

$rootDir = Resolve-Path (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) '..')
$secretFile = Join-Path $rootDir '.portable-cache\release-secret.json'

if (-not (Test-Path $secretFile)) {
    throw "Arquivo $secretFile não encontrado. Gere o executável primeiro com: powershell -ExecutionPolicy Bypass -File .\scripts\build-single-exe.ps1 -Compile"
}

$secret = Get-Content -Path $secretFile -Raw -Encoding UTF8 | ConvertFrom-Json
$expStr = if ($Days -gt 0) { (Get-Date).ToUniversalTime().AddDays($Days).ToString('yyyy-MM-dd') } else { 'NEVER' }

# Payload compacto: versionTag|expDate|user|packageKeyBase64
$safeUser = ($User -replace '\|', '_').Trim()
$payloadText = "$($secret.versionTag)|$expStr|$safeUser|$($secret.packageKeyB64)"
$payloadBytes = [System.Text.Encoding]::UTF8.GetBytes($payloadText)

$rsa = New-Object System.Security.Cryptography.RSACryptoServiceProvider(2048)
try {
    $rsa.FromXmlString($secret.privateKeyXml)
    $sigBytes = $rsa.SignData($payloadBytes, [System.Security.Cryptography.HashAlgorithmName]::SHA256, [System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
} finally {
    $rsa.Dispose()
}

$payloadB64 = [Convert]::ToBase64String($payloadBytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
$sigB64 = [Convert]::ToBase64String($sigBytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
$licenseKey = "WKLN1.$payloadB64.$sigB64"

Write-Host "`n================================================================" -ForegroundColor Cyan
Write-Host "  CHAVE DE LICENÇA WORKLINE GERADA" -ForegroundColor Green
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "  Usuário:  $safeUser"
Write-Host "  Validade: $(if ($Days -gt 0) { "$expStr ($Days dias)" } else { 'Sem expiração' })"
Write-Host "  Versão:   $($secret.versionTag)"
Write-Host "----------------------------------------------------------------" -ForegroundColor DarkGray
Write-Host $licenseKey -ForegroundColor Yellow
Write-Host "================================================================`n" -ForegroundColor Cyan
