# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietario e confidencial. Uso nao autorizado e proibido.
#
# Utilitarios de infraestrutura do Setup do WorkLine Desktop:
#   - Decodificacao Unicode segura (\uXXXX sem conflito com caminhos Windows)
#   - Log persistente em setup.log
#   - Exportacao de certificados raiz confiaveis do Windows (suporte a proxy/CA corporativa)
#   - Execucao oculta de processos sem deadlock de pipe (leitura assincrona + timeout)
#   - Download HTTP com progresso e extracao ZIP com progresso

function U([string]$s) {
    if (-not $s) { return '' }
    return [regex]::Replace($s, '\\u([0-9a-fA-F]{4})', { param($m) [char][int]('0x' + $m.Groups[1].Value) })
}

function Write-SetupLog([string]$RootDir, [string]$Msg) {
    try {
        if (-not $RootDir) { return }
        $ts = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
        [System.IO.File]::AppendAllText((Join-Path $RootDir 'setup.log'), "[$ts] $Msg`r`n", (New-Object System.Text.UTF8Encoding($false)))
    } catch {}
}

function Export-WindowsCaBundle([string]$DestPath) {
    $sb = New-Object System.Text.StringBuilder
    $seen = New-Object 'System.Collections.Generic.HashSet[string]'
    foreach ($loc in @([System.Security.Cryptography.X509Certificates.StoreLocation]::LocalMachine, [System.Security.Cryptography.X509Certificates.StoreLocation]::CurrentUser)) {
        foreach ($sn in @([System.Security.Cryptography.X509Certificates.StoreName]::Root, [System.Security.Cryptography.X509Certificates.StoreName]::CertificateAuthority)) {
            $store = $null
            try {
                $store = New-Object System.Security.Cryptography.X509Certificates.X509Store($sn, $loc)
                $store.Open([System.Security.Cryptography.X509Certificates.OpenFlags]::ReadOnly)
                foreach ($cert in $store.Certificates) {
                    if ($cert.Thumbprint -and $seen.Add($cert.Thumbprint)) {
                        $b64 = [Convert]::ToBase64String($cert.RawData, [System.Base64FormattingOptions]::InsertLineBreaks)
                        [void]$sb.AppendLine('-----BEGIN CERTIFICATE-----')
                        [void]$sb.AppendLine($b64)
                        [void]$sb.AppendLine('-----END CERTIFICATE-----')
                    }
                }
            } catch {} finally { if ($store) { try { $store.Close() } catch {} } }
        }
    }
    if ($seen.Count -gt 0) {
        [System.IO.File]::WriteAllText($DestPath, $sb.ToString(), (New-Object System.Text.UTF8Encoding($false)))
        return $seen.Count
    }
    return 0
}

function Run-HiddenProcess {
    param(
        [string]$Exe,
        [string[]]$ArgList,
        [string]$WorkDir = '',
        [hashtable]$ExtraEnv = $null,
        [scriptblock]$OnPump = $null,
        [int]$TimeoutSec = 300
    )
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $Exe
    $psi.Arguments = ($ArgList | ForEach-Object {
        $a = [string]$_
        if ($a -match '[\s"]') { '"' + ($a -replace '"', '\"') + '"' } else { $a }
    }) -join ' '
    if ($WorkDir) { $psi.WorkingDirectory = $WorkDir }
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    if ($ExtraEnv) {
        foreach ($k in $ExtraEnv.Keys) { $psi.EnvironmentVariables[$k] = [string]$ExtraEnv[$k] }
    }
    $proc = [System.Diagnostics.Process]::Start($psi)
    # Leitura assincrona evita deadlock de pipe quando stdout/stderr excedem o buffer do Windows (~4 KB)
    $outTask = $proc.StandardOutput.ReadToEndAsync(); $errTask = $proc.StandardError.ReadToEndAsync()
    $deadline = if ($TimeoutSec -gt 0) { (Get-Date).AddSeconds($TimeoutSec) } else { [DateTime]::MaxValue }
    $timedOut = $false
    while (-not $proc.HasExited) {
        if ((Get-Date) -ge $deadline) { $timedOut = $true; try { $proc.Kill() } catch {}; break }
        if ($OnPump) { & $OnPump }
        Start-Sleep -Milliseconds 50
    }
    try { $proc.WaitForExit(3000) | Out-Null } catch {}
    $stdOut = ''; $errOut = ''
    try { if ($outTask.Wait(2000)) { $stdOut = $outTask.Result } } catch {}
    try { if ($errTask.Wait(2000)) { $errOut = $errTask.Result } } catch {}
    if ($timedOut) { return @{ Code = -1; Out = $stdOut; Err = "Tempo limite excedido (${TimeoutSec}s). $errOut".Trim() } }
    $combinedErr = if ($errOut -and $errOut.Trim()) { $errOut.Trim() } elseif ($stdOut -and $stdOut.Trim()) { $stdOut.Trim() } else { '' }
    return @{ Code = $proc.ExitCode; Out = $stdOut; Err = $combinedErr }
}

function Download-RemoteFile {
    param(
        [string]$Url,
        [string]$Dest,
        [scriptblock]$OnDownloadProgress = $null,
        [scriptblock]$OnPump = $null
    )
    $lastErr = $null
    for ($attempt = 1; $attempt -le 3; $attempt++) {
        $resp = $null; $inStream = $null; $outStream = $null
        try {
            $req = [System.Net.HttpWebRequest]::Create($Url)
            $req.UserAgent = 'WorkLine-Setup'
            $req.AllowAutoRedirect = $true
            $req.Timeout = 30000
            $req.ReadWriteTimeout = 30000
            $resp = $req.GetResponse()
            $total = [double]$resp.ContentLength
            $inStream = $resp.GetResponseStream()
            $outStream = [System.IO.File]::Create($Dest)
            $buf = New-Object byte[] 65536
            $received = 0.0
            $sw = [System.Diagnostics.Stopwatch]::StartNew()
            $lastReport = -200L
            while (($n = $inStream.Read($buf, 0, $buf.Length)) -gt 0) {
                $outStream.Write($buf, 0, $n)
                $received += $n
                if ($sw.ElapsedMilliseconds - $lastReport -ge 100) {
                    $lastReport = $sw.ElapsedMilliseconds
                    if ($OnDownloadProgress) {
                        $dlPct = if ($total -gt 0) { [Math]::Min(100.0, ($received * 100.0) / $total) } else { 0.0 }
                        $mbTxt = if ($total -gt 0) {
                            '{0:F1} / {1:F1} MB' -f ($received / 1048576.0), ($total / 1048576.0)
                        } else {
                            '{0:F1} MB' -f ($received / 1048576.0)
                        }
                        & $OnDownloadProgress $dlPct $mbTxt
                    } elseif ($OnPump) {
                        & $OnPump
                    }
                }
            }
            if ($OnDownloadProgress) {
                $mbFinal = if ($total -gt 0) {
                    '{0:F1} / {1:F1} MB' -f ($received / 1048576.0), ($total / 1048576.0)
                } else {
                    '{0:F1} MB' -f ($received / 1048576.0)
                }
                & $OnDownloadProgress 100.0 $mbFinal
            }
            return
        } catch {
            $lastErr = $_
            if ($outStream) { try { $outStream.Dispose() } catch {}; $outStream = $null }
            if (Test-Path $Dest) { Remove-Item -Force $Dest -ErrorAction SilentlyContinue }
            if ($attempt -lt 3) { Start-Sleep -Milliseconds (600 * $attempt) }
        } finally {
            if ($outStream) { try { $outStream.Dispose() } catch {} }
            if ($inStream)  { try { $inStream.Dispose() } catch {} }
            if ($resp)      { try { $resp.Close() } catch {} }
        }
    }
    throw $lastErr
}

function Expand-ZipWithProgress {
    param(
        [string]$ZipPath,
        [string]$DestDir,
        [scriptblock]$OnExtractProgress = $null
    )
    Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
    New-Item -ItemType Directory -Force -Path $DestDir | Out-Null
    $zip = [System.IO.Compression.ZipFile]::OpenRead($ZipPath)
    try {
        $total = [Math]::Max(1, $zip.Entries.Count)
        $idx = 0
        $sw = [System.Diagnostics.Stopwatch]::StartNew()
        $lastReport = -200L
        foreach ($entry in $zip.Entries) {
            $idx++
            $target = Join-Path $DestDir $entry.FullName
            if ([string]::IsNullOrEmpty($entry.Name)) {
                New-Item -ItemType Directory -Force -Path $target | Out-Null
            } else {
                $parent = Split-Path -Parent $target
                if ($parent -and -not (Test-Path $parent)) { New-Item -ItemType Directory -Force -Path $parent | Out-Null }
                [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $target, $true)
            }
            if ($OnExtractProgress -and ($sw.ElapsedMilliseconds - $lastReport -ge 100 -or $idx -eq $total)) {
                $lastReport = $sw.ElapsedMilliseconds
                & $OnExtractProgress ([Math]::Min(100.0, ($idx * 100.0) / $total))
            }
        }
    } finally {
        $zip.Dispose()
    }
}
