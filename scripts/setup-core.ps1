# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietario e confidencial. Uso nao autorizado e proibido.
#
# Motor de ciclo de vida do WorkLine Desktop Portavel:
#   - Verificacao de dependencias (Node, Python, pywebview, pyvalhalla, bytenode, puppeteer)
#   - Verificacao e aplicacao de atualizacoes (URL remota / GitHub Releases ou ZIP local)
#   - Backup automatico e Rollback para a versao anterior
#   - Desinstalacao limpa (processos, atalhos e pasta)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function U([string]$s) {
    return [System.Text.RegularExpressions.Regex]::Unescape($s)
}

function Write-SetupLog([string]$RootDir, [string]$Msg) {
    try {
        if (-not $RootDir) { return }
        $ts = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
        [System.IO.File]::AppendAllText((Join-Path $RootDir 'setup.log'), "[$ts] $Msg`r`n", (New-Object System.Text.UTF8Encoding($false)))
    } catch {}
}

function Read-EnvValue([string]$EnvPath, [string]$Key) {
    if (-not (Test-Path $EnvPath)) { return '' }
    foreach ($line in (Get-Content -Path $EnvPath -Encoding UTF8 -ErrorAction SilentlyContinue)) {
        $trim = $line.Trim()
        if (-not $trim -or $trim.StartsWith('#')) { continue }
        $idx = $trim.IndexOf('=')
        if ($idx -lt 1) { continue }
        if ($trim.Substring(0, $idx).Trim() -eq $Key) {
            return $trim.Substring($idx + 1).Trim().Trim('"').Trim("'")
        }
    }
    return ''
}

function Get-WorkLineStatus([string]$RootDir) {
    $appDir   = Join-Path $RootDir 'app'
    $verFile  = Join-Path $appDir 'version.json'
    $prevDir  = Join-Path $RootDir 'backups\prev'
    $prevFile = Join-Path $prevDir 'version.json'
    $envFile  = Join-Path $appDir 'backend\.env'

    $curVer = '2.2.1'
    if (Test-Path $verFile) {
        try { $curVer = (Get-Content -Path $verFile -Raw -Encoding UTF8 | ConvertFrom-Json).version } catch {}
    }

    $prevVer = ''
    $hasRollback = (Test-Path (Join-Path $prevDir 'backend\dist\server.jsc'))
    if ($hasRollback -and (Test-Path $prevFile)) {
        try { $prevVer = (Get-Content -Path $prevFile -Raw -Encoding UTF8 | ConvertFrom-Json).version } catch {}
    }

    $sitePkg = Join-Path $RootDir 'runtime\python\Lib\site-packages'
    $missing = @()
    if (-not (Test-Path (Join-Path $RootDir 'runtime\node\node.exe')))               { $missing += 'Node.js' }
    if (-not (Test-Path (Join-Path $RootDir 'runtime\python\pythonw.exe')))           { $missing += 'Python' }
    if (-not (Test-Path (Join-Path $sitePkg 'webview')))                              { $missing += 'pywebview' }
    if (-not (Test-Path (Join-Path $sitePkg 'valhalla')))                             { $missing += 'pyvalhalla' }
    if (-not (Test-Path (Join-Path $appDir 'backend\node_modules\bytenode')))         { $missing += 'bytenode' }
    if (-not (Test-Path (Join-Path $appDir 'backend\node_modules\puppeteer')))        { $missing += 'puppeteer' }

    $updateUrl = Read-EnvValue -EnvPath $envFile -Key 'WORKLINE_UPDATE_URL'
    $isInstalled = ($missing.Count -eq 0)

    return [PSCustomObject]@{
        Version       = $curVer
        HasRollback   = $hasRollback
        PrevVersion   = if ($prevVer) { $prevVer } else { 'anterior' }
        MissingDeps   = $missing
        DepsOk        = $isInstalled
        IsFirstSetup  = (-not $isInstalled)
        UpdateUrl     = $updateUrl
    }
}

function New-WorkLineShortcuts([string]$RootDir) {
    $pyw = Join-Path $RootDir 'runtime\python\pythonw.exe'
    $launcher = Join-Path $RootDir 'app\launcher.pyc'
    $ico = Join-Path $RootDir 'app\assets\workline.ico'
    if (-not (Test-Path $pyw) -or -not (Test-Path $launcher)) { return }

    $shell = New-Object -ComObject WScript.Shell
    $targets = @(
        (Join-Path $RootDir 'WorkLine.lnk'),
        (Join-Path ([Environment]::GetFolderPath('Desktop')) 'WorkLine.lnk'),
        (Join-Path ([Environment]::GetFolderPath('Programs')) 'WorkLine.lnk')
    )
    foreach ($lnkPath in $targets) {
        try {
            $sc = $shell.CreateShortcut($lnkPath)
            $sc.TargetPath = $pyw
            $sc.Arguments = "`"$launcher`""
            $sc.WorkingDirectory = $RootDir
            $sc.Description = 'WorkLine — Plataforma Operacional Desktop'
            if (Test-Path $ico) { $sc.IconLocation = "$ico,0" }
            $sc.Save()
        } catch {}
    }
}

function Compare-SemVer([string]$A, [string]$B) {
    $va = ($A -replace '^v', '') -split '\.' | ForEach-Object { [int]($_ -replace '[^0-9]', '') }
    $vb = ($B -replace '^v', '') -split '\.' | ForEach-Object { [int]($_ -replace '[^0-9]', '') }
    for ($i = 0; $i -lt 3; $i++) {
        $na = if ($i -lt $va.Count) { $va[$i] } else { 0 }
        $nb = if ($i -lt $vb.Count) { $vb[$i] } else { 0 }
        if ($na -ne $nb) { return [Math]::Sign($na - $nb) }
    }
    return 0
}

function Stop-WorkLineProcesses([string]$RootDir) {
    $norm = [System.IO.Path]::GetFullPath($RootDir).ToLowerInvariant()
    try {
        $procs = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
            $cmd = if ($_.CommandLine) { $_.CommandLine.ToLowerInvariant() } else { '' }
            $exe = if ($_.ExecutablePath) { $_.ExecutablePath.ToLowerInvariant() } else { '' }
            ($cmd.Contains($norm) -or $exe.Contains($norm)) -and ($_.ProcessId -ne $PID)
        }
        foreach ($p in $procs) {
            if ($p.Name -match '^(node|python|pythonw)\.exe$') {
                Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
            }
        }
        Start-Sleep -Milliseconds 400
    } catch {}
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

function Install-WorkLineDependencies {
    param(
        [string]$RootDir,
        [scriptblock]$OnProgress = $null,
        [scriptblock]$OnPump = $null,
        [scriptblock]$OnStep = $null
    )
    $appDir       = Join-Path $RootDir 'app'
    $nodeDir      = Join-Path $RootDir 'runtime\node'
    $nodeExe      = Join-Path $nodeDir 'node.exe'
    $pyDir        = Join-Path $RootDir 'runtime\python'
    $pyExe        = Join-Path $pyDir 'python.exe'
    $pywExe       = Join-Path $pyDir 'pythonw.exe'
    $sitePkg      = Join-Path $pyDir 'Lib\site-packages'
    $backendDir   = Join-Path $appDir 'backend'
    $bytenodeDir  = Join-Path $backendDir 'node_modules\bytenode'
    $puppeteerDir = Join-Path $backendDir 'node_modules\puppeteer'
    $tmpDir       = Join-Path $RootDir '.setup-tmp'

    $nodeVersion   = '22.14.0'
    $pythonVersion = '3.12.9'

    $needNode        = -not (Test-Path $nodeExe)
    $needBackendDeps = (-not (Test-Path $bytenodeDir)) -or (-not (Test-Path $puppeteerDir))
    $needPython      = -not (Test-Path $pywExe)
    $needValhalla    = -not (Test-Path (Join-Path $sitePkg 'valhalla'))
    $needWebview     = -not (Test-Path (Join-Path $sitePkg 'webview'))

    if ($OnStep) {
        if (-not $needNode)        { & $OnStep 'node' 'done' }
        if (-not $needBackendDeps) { & $OnStep 'backend' 'done' }
        if (-not $needPython)      { & $OnStep 'python' 'done' }
        if (-not $needValhalla)    { & $OnStep 'valhalla' 'done' }
        if (-not $needWebview)     { & $OnStep 'webview' 'done' }
    }

    if (-not ($needNode -or $needBackendDeps -or $needPython -or $needValhalla -or $needWebview)) {
        if ($OnProgress) { & $OnProgress (U "Todas as depend\u00eancias j\u00e1 est\u00e3o instaladas!") 100 }
        return
    }

    New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null
    try {
        if ($needNode -or $needBackendDeps) {
            if ($OnStep -and $needNode) { & $OnStep 'node' 'active' }
            if ($OnProgress) { & $OnProgress (U "Baixando Node.js v$nodeVersion oficial...") 5.0 28.0 }
            $nodeZip = Join-Path $tmpDir "node-v$nodeVersion-win-x64.zip"
            Download-RemoteFile -Url "https://nodejs.org/dist/v$nodeVersion/node-v$nodeVersion-win-x64.zip" -Dest $nodeZip -OnDownloadProgress {
                param($dlPct, $mb)
                if ($OnProgress) { & $OnProgress (U "Baixando Node.js v$nodeVersion ($mb)...") (5.0 + $dlPct * 0.23) 28.0 }
            }

            if ($OnProgress) { & $OnProgress (U "Extraindo Node.js v$nodeVersion...") 28.0 38.0 }
            $nodeExtract = Join-Path $tmpDir 'node-extract'
            Expand-ZipWithProgress -ZipPath $nodeZip -DestDir $nodeExtract -OnExtractProgress {
                param($exPct)
                if ($OnProgress) { & $OnProgress (U "Extraindo Node.js v$nodeVersion...") (28.0 + $exPct * 0.10) 38.0 }
            }
            $nodeInner = Get-ChildItem -Path $nodeExtract -Directory | Select-Object -First 1

            if ($needNode) {
                New-Item -ItemType Directory -Force -Path $nodeDir | Out-Null
                Copy-Item -Path (Join-Path $nodeInner.FullName 'node.exe') -Destination $nodeExe -Force
                if ($OnStep) { & $OnStep 'node' 'done' }
            }

            if ($needBackendDeps) {
                if ($OnStep) { & $OnStep 'backend' 'active' }
                if ($OnProgress) { & $OnProgress (U "Instalando depend\u00eancias do Backend (bytenode/puppeteer)...") 38.0 54.0 }
                Write-SetupLog $RootDir "Passo 2: instalando dependencias do backend em $backendDir"
                $nodeBin    = Join-Path $nodeInner.FullName 'node.exe'
                $npmCli     = Join-Path $nodeInner.FullName 'node_modules\npm\bin\npm-cli.js'
                $npmCache   = Join-Path $tmpDir 'npm-cache'
                $npmUserCfg = Join-Path $tmpDir 'empty.npmrc'
                New-Item -ItemType Directory -Force -Path $npmCache | Out-Null
                [System.IO.File]::WriteAllText($npmUserCfg, '', (New-Object System.Text.UTF8Encoding($false)))
                $npmFlags = @('install','--omit=dev','--ignore-scripts','--no-audit','--no-fund','--progress=false','--update-notifier=false','--loglevel=error','--registry=https://registry.npmjs.org/','--userconfig',$npmUserCfg,'--cache',$npmCache,'--fetch-retries=3','--fetch-retry-mintimeout=5000','--fetch-retry-maxtimeout=20000','--fetch-timeout=60000')
                $npmEnv = @{ PATH = "$($nodeInner.FullName);$($env:PATH)"; PUPPETEER_SKIP_DOWNLOAD = 'true'; PUPPETEER_SKIP_CHROMIUM_DOWNLOAD = 'true'; NPM_CONFIG_UPDATE_NOTIFIER = 'false' }
                $r = $null
                for ($tryNpm = 1; $tryNpm -le 2; $tryNpm++) {
                    if ($tryNpm -gt 1) {
                        Write-SetupLog $RootDir "Passo 2: retry $tryNpm apos falha: $($r.Err)"
                        $nmDir = Join-Path $backendDir 'node_modules'
                        if (Test-Path $nmDir) { Remove-Item -Recurse -Force $nmDir -ErrorAction SilentlyContinue }
                        Start-Sleep -Seconds 2
                    }
                    if (Test-Path $npmCli) {
                        $r = Run-HiddenProcess -Exe $nodeBin -ArgList (@($npmCli) + $npmFlags) -WorkDir $backendDir -ExtraEnv $npmEnv -OnPump $OnPump -TimeoutSec 300
                    } else {
                        $npmCmd = Join-Path $nodeInner.FullName 'npm.cmd'
                        $r = Run-HiddenProcess -Exe 'cmd.exe' -ArgList (@('/c', $npmCmd) + $npmFlags) -WorkDir $backendDir -ExtraEnv $npmEnv -OnPump $OnPump -TimeoutSec 300
                    }
                    if ($r.Code -eq 0 -and (Test-Path $bytenodeDir) -and (Test-Path $puppeteerDir)) { break }
                }
                if ($r.Code -ne 0 -or (-not (Test-Path $bytenodeDir)) -or (-not (Test-Path $puppeteerDir))) {
                    Write-SetupLog $RootDir "Passo 2 FALHOU (code=$($r.Code)): $($r.Err)"
                    throw "Falha ao instalar dependencias do Backend (codigo $($r.Code)): $($r.Err)"
                }
                Write-SetupLog $RootDir "Passo 2 concluido com sucesso."
                if ($OnStep) { & $OnStep 'backend' 'done' }
            }
        }

        if ($needPython) {
            if ($OnStep) { & $OnStep 'python' 'active' }
            if ($OnProgress) { & $OnProgress (U "Baixando Python $pythonVersion oficial...") 54.0 66.0 }
            $pyZip = Join-Path $tmpDir "python-$pythonVersion-embed-amd64.zip"
            Download-RemoteFile -Url "https://www.python.org/ftp/python/$pythonVersion/python-$pythonVersion-embed-amd64.zip" -Dest $pyZip -OnDownloadProgress {
                param($dlPct, $mb)
                if ($OnProgress) { & $OnProgress (U "Baixando Python $pythonVersion ($mb)...") (54.0 + $dlPct * 0.12) 66.0 }
            }

            if ($OnProgress) { & $OnProgress (U "Extraindo Python $pythonVersion...") 66.0 72.0 }
            Expand-ZipWithProgress -ZipPath $pyZip -DestDir $pyDir -OnExtractProgress {
                param($exPct)
                if ($OnProgress) { & $OnProgress (U "Extraindo Python $pythonVersion...") (66.0 + $exPct * 0.06) 72.0 }
            }

            $pthFile = Get-ChildItem -Path $pyDir -Filter 'python*._pth' | Select-Object -First 1
            $pthContent = (Get-Content -Path $pthFile.FullName -Raw) -replace '#import site', 'import site'
            if ($pthContent -notmatch 'Lib\\site-packages') {
                $pthContent = $pthContent.TrimEnd() + "`r`nLib\site-packages`r`n"
            }
            Set-Content -Path $pthFile.FullName -Value $pthContent -Encoding ASCII
        }

        if ($needPython -or $needValhalla -or $needWebview) {
            if (-not (Test-Path (Join-Path $sitePkg 'pip'))) {
                if ($OnStep) { & $OnStep 'python' 'active' }
                if ($OnProgress) { & $OnProgress (U "Configurando gerenciador pip...") 72.0 80.0 }
                $getPip = Join-Path $tmpDir 'get-pip.py'
                Download-RemoteFile -Url 'https://bootstrap.pypa.io/get-pip.py' -Dest $getPip -OnDownloadProgress {
                    param($dlPct, $mb)
                    if ($OnProgress) { & $OnProgress (U "Baixando pip ($mb)...") (72.0 + $dlPct * 0.03) 80.0 }
                }
                $r = Run-HiddenProcess -Exe $pyExe -ArgList @($getPip, '--no-warn-script-location', '--quiet') -OnPump $OnPump
                if ($r.Code -ne 0) { throw "Falha ao instalar pip: $($r.Err)" }
                $null = Run-HiddenProcess -Exe $pyExe -ArgList @('-m', 'pip', 'install', '--quiet', '--no-warn-script-location', 'setuptools', 'wheel') -OnPump $OnPump
            }
            if ($OnStep) { & $OnStep 'python' 'done' }
            if ($needValhalla) {
                if ($OnStep) { & $OnStep 'valhalla' 'active' }
                if ($OnProgress) { & $OnProgress (U "Instalando motor de rotas offline (pyvalhalla)...") 80.0 89.0 }
                $r = Run-HiddenProcess -Exe $pyExe -ArgList @('-m', 'pip', 'install', '--quiet', '--no-warn-script-location', '--only-binary=:all:', 'pyvalhalla') -OnPump $OnPump
                if ($r.Code -ne 0) { throw "Falha ao instalar pyvalhalla: $($r.Err)" }
                if ($OnStep) { & $OnStep 'valhalla' 'done' }
            }
            if ($needWebview) {
                if ($OnStep) { & $OnStep 'webview' 'active' }
                if ($OnProgress) { & $OnProgress (U "Instalando interface desktop nativa (pywebview)...") 89.0 95.0 }
                $r = Run-HiddenProcess -Exe $pyExe -ArgList @('-m', 'pip', 'install', '--quiet', '--no-warn-script-location', '--prefer-binary', 'pywebview') -OnPump $OnPump
                if ($r.Code -ne 0) { throw "Falha ao instalar pywebview: $($r.Err)" }
                if ($OnStep) { & $OnStep 'webview' 'done' }
            }
        }
    } finally {
        if (Test-Path $tmpDir) { Remove-Item -Recurse -Force $tmpDir -ErrorAction SilentlyContinue }
    }
}

function Check-RemoteUpdate([string]$UpdateUrl, [string]$CurrentVersion) {
    if ([string]::IsNullOrWhiteSpace($UpdateUrl)) {
        throw (U "URL de atualiza\u00e7\u00e3o n\u00e3o configurada (WORKLINE_UPDATE_URL no .env). Use 'Atualizar via arquivo .zip'.")
    }
    $wc = New-Object System.Net.WebClient
    $wc.Encoding = [System.Text.Encoding]::UTF8
    $wc.Headers.Add('User-Agent', 'WorkLine-Setup')
    $raw = $wc.DownloadString($UpdateUrl)
    $json = $raw | ConvertFrom-Json

    # Suporta formato GitHub Releases API ou latest.json proprio do WorkLine
    if ($json.tag_name) {
        $ver = ([string]$json.tag_name) -replace '^v', ''
        $asset = $json.assets | Where-Object { $_.name -match 'WorkLine-Update.*\.zip$' } | Select-Object -First 1
        if (-not $asset) { $asset = $json.assets | Where-Object { $_.name -match '\.zip$' } | Select-Object -First 1 }
        return [PSCustomObject]@{
            Version     = $ver
            IsNewer     = ((Compare-SemVer $ver $CurrentVersion) -gt 0)
            Notes       = if ($json.body) { [string]$json.body } else { '' }
            DownloadUrl = if ($asset) { [string]$asset.browser_download_url } else { '' }
            Sha256      = ''
        }
    }

    $ver = ([string]$json.version) -replace '^v', ''
    return [PSCustomObject]@{
        Version     = $ver
        IsNewer     = ((Compare-SemVer $ver $CurrentVersion) -gt 0)
        Notes       = if ($json.notes) { [string]$json.notes } else { '' }
        DownloadUrl = [string]$json.downloadUrl
        Sha256      = if ($json.sha256) { [string]$json.sha256 } else { '' }
    }
}

function Copy-AppFilesPreservingUserConfig([string]$SourceAppDir, [string]$TargetAppDir) {
    $envBackup = $null
    $envPath = Join-Path $TargetAppDir 'backend\.env'
    if (Test-Path $envPath) {
        $envBackup = [System.IO.File]::ReadAllBytes($envPath)
    }

    # Substitui frontend inteiro; em assets sobrescreve arquivo a arquivo (evita falha se Explorer/WPF travar workline.ico)
    $srcFe = Join-Path $SourceAppDir 'frontend'
    $dstFe = Join-Path $TargetAppDir 'frontend'
    if (Test-Path $srcFe) {
        if (Test-Path $dstFe) { Remove-Item -Recurse -Force $dstFe }
        Copy-Item -Path $srcFe -Destination $dstFe -Recurse -Force
    }
    $srcAssets = Join-Path $SourceAppDir 'assets'
    $dstAssets = Join-Path $TargetAppDir 'assets'
    if (Test-Path $srcAssets) {
        New-Item -ItemType Directory -Force -Path $dstAssets | Out-Null
        foreach ($af in (Get-ChildItem -Path $srcAssets -File -ErrorAction SilentlyContinue)) {
            try { Copy-Item -Path $af.FullName -Destination (Join-Path $dstAssets $af.Name) -Force } catch {}
        }
    }
    $srcDist = Join-Path $SourceAppDir 'backend\dist'
    $dstDist = Join-Path $TargetAppDir 'backend\dist'
    if (Test-Path $srcDist) {
        if (Test-Path $dstDist) { Remove-Item -Recurse -Force $dstDist }
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dstDist) | Out-Null
        Copy-Item -Path $srcDist -Destination $dstDist -Recurse -Force
    }
    $srcPkg = Join-Path $SourceAppDir 'backend\package.json'
    if (Test-Path $srcPkg) {
        Copy-Item -Path $srcPkg -Destination (Join-Path $TargetAppDir 'backend\package.json') -Force
    }
    foreach ($file in (Get-ChildItem -Path $SourceAppDir -File -ErrorAction SilentlyContinue)) {
        Copy-Item -Path $file.FullName -Destination (Join-Path $TargetAppDir $file.Name) -Force
    }

    if ($null -ne $envBackup) {
        [System.IO.File]::WriteAllBytes($envPath, $envBackup)
    }
}

function Apply-UpdateFromZip([string]$RootDir, [string]$ZipPath, [string]$ExpectedSha256 = '') {
    if (-not (Test-Path $ZipPath)) { throw (U "Arquivo de atualiza\u00e7\u00e3o n\u00e3o encontrado.") }
    if ($ExpectedSha256) {
        $actual = (Get-FileHash -Path $ZipPath -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($actual -ne $ExpectedSha256.Trim().ToLowerInvariant()) {
            throw (U "Integridade do arquivo inv\u00e1lida (SHA-256 n\u00e3o confere).")
        }
    }

    $tmpExtract = Join-Path $RootDir '.update-tmp'
    if (Test-Path $tmpExtract) { Remove-Item -Recurse -Force $tmpExtract }
    New-Item -ItemType Directory -Force -Path $tmpExtract | Out-Null

    try {
        Expand-Archive -Path $ZipPath -DestinationPath $tmpExtract -Force
        # Aceita ZIP cuja raiz seja app/ ou diretamente backend/ + frontend/
        $srcApp = $tmpExtract
        if (Test-Path (Join-Path $tmpExtract 'app\backend\dist\server.jsc')) {
            $srcApp = Join-Path $tmpExtract 'app'
        } else {
            $nested = Get-ChildItem -Path $tmpExtract -Directory | Select-Object -First 1
            if ($nested -and (Test-Path (Join-Path $nested.FullName 'app\backend\dist\server.jsc'))) {
                $srcApp = Join-Path $nested.FullName 'app'
            }
        }
        if (-not (Test-Path (Join-Path $srcApp 'backend\dist\server.jsc'))) {
            throw (U "O arquivo ZIP n\u00e3o \u00e9 um pacote de atualiza\u00e7\u00e3o v\u00e1lido do WorkLine.")
        }

        Stop-WorkLineProcesses -RootDir $RootDir

        # Backup automatico da versao atual em backups\prev (sem node_modules/.env)
        $appDir  = Join-Path $RootDir 'app'
        $prevDir = Join-Path $RootDir 'backups\prev'
        if (Test-Path $prevDir) { Remove-Item -Recurse -Force $prevDir }
        New-Item -ItemType Directory -Force -Path $prevDir | Out-Null
        Copy-AppFilesPreservingUserConfig -SourceAppDir $appDir -TargetAppDir $prevDir

        # Aplica nova versao preservando .env e node_modules
        Copy-AppFilesPreservingUserConfig -SourceAppDir $srcApp -TargetAppDir $appDir
    } finally {
        if (Test-Path $tmpExtract) { Remove-Item -Recurse -Force $tmpExtract -ErrorAction SilentlyContinue }
    }
}

function Invoke-RollbackVersion([string]$RootDir) {
    $appDir  = Join-Path $RootDir 'app'
    $prevDir = Join-Path $RootDir 'backups\prev'
    if (-not (Test-Path (Join-Path $prevDir 'backend\dist\server.jsc'))) {
        throw (U "Nenhuma vers\u00e3o anterior dispon\u00edvel para restaura\u00e7\u00e3o.")
    }
    Stop-WorkLineProcesses -RootDir $RootDir
    Copy-AppFilesPreservingUserConfig -SourceAppDir $prevDir -TargetAppDir $appDir
}

function Invoke-UninstallWorkLine([string]$RootDir, [bool]$RemoveData = $false) {
    Stop-WorkLineProcesses -RootDir $RootDir

    # Remover atalhos na Raiz, Area de Trabalho e Menu Iniciar
    $rootLnk = Join-Path $RootDir 'WorkLine.lnk'
    $desktopLnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'WorkLine.lnk'
    $programsLnk = Join-Path ([Environment]::GetFolderPath('Programs')) 'WorkLine.lnk'
    Remove-Item -Force $rootLnk, $desktopLnk, $programsLnk -ErrorAction SilentlyContinue

    # Agenda remocao limpa apos o Setup encerrar (evita lock no proprio script)
    $cleanupCmd = if ($RemoveData) {
        "ping 127.0.0.1 -n 3 >nul & rmdir /s /q `"$RootDir`""
    } else {
        "ping 127.0.0.1 -n 3 >nul & rmdir /s /q `"$RootDir\app`" & rmdir /s /q `"$RootDir\runtime`" & rmdir /s /q `"$RootDir\backups`" & del /f /q `"$RootDir\Setup-WorkLine.bat`" `"$RootDir\WorkLine.lnk`""
    }
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = 'cmd.exe'
    $psi.Arguments = "/c $cleanupCmd"
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
    [void][System.Diagnostics.Process]::Start($psi)
}
