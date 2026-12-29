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
            $_.CommandLine -and $_.CommandLine.ToLowerInvariant().Contains($norm) -and ($_.ProcessId -ne $PID)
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
        [scriptblock]$OnPump = $null
    )
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $Exe
    $psi.Arguments = ($ArgList | ForEach-Object { if ($_ -match '\s') { '"' + $_ + '"' } else { $_ } }) -join ' '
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
    while (-not $proc.HasExited) {
        if ($OnPump) { & $OnPump }
        Start-Sleep -Milliseconds 50
    }
    $errOut = $proc.StandardError.ReadToEnd()
    return @{ Code = $proc.ExitCode; Err = $errOut }
}

function Download-RemoteFile([string]$Url, [string]$Dest, [scriptblock]$OnPump = $null) {
    if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
        $r = Run-HiddenProcess -Exe 'curl.exe' -ArgList @('-fsSL', '--retry', '3', '--ssl-no-revoke', '-o', $Dest, $Url) -OnPump $OnPump
        if ($r.Code -eq 0 -and (Test-Path $Dest)) { return }
    }
    $wc = New-Object System.Net.WebClient
    $wc.Headers.Add('User-Agent', 'WorkLine-Setup')
    $wc.DownloadFile($Url, $Dest)
}

function Install-WorkLineDependencies {
    param(
        [string]$RootDir,
        [scriptblock]$OnProgress = $null,
        [scriptblock]$OnPump = $null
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

    if (-not ($needNode -or $needBackendDeps -or $needPython -or $needValhalla -or $needWebview)) {
        if ($OnProgress) { & $OnProgress (U "Todas as depend\u00eancias j\u00e1 est\u00e3o instaladas!") 100 }
        return
    }

    New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null
    try {
        if ($needNode -or $needBackendDeps) {
            if ($OnProgress) { & $OnProgress (U "Baixando Node.js v$nodeVersion oficial...") 10 26 }
            $nodeZip = Join-Path $tmpDir "node-v$nodeVersion-win-x64.zip"
            Download-RemoteFile -Url "https://nodejs.org/dist/v$nodeVersion/node-v$nodeVersion-win-x64.zip" -Dest $nodeZip -OnPump $OnPump

            if ($OnProgress) { & $OnProgress (U "Extraindo Node.js v$nodeVersion...") 28 38 }
            $nodeExtract = Join-Path $tmpDir 'node-extract'
            Expand-Archive -Path $nodeZip -DestinationPath $nodeExtract -Force
            if ($OnPump) { & $OnPump }
            $nodeInner = Get-ChildItem -Path $nodeExtract -Directory | Select-Object -First 1

            if ($needNode) {
                New-Item -ItemType Directory -Force -Path $nodeDir | Out-Null
                Copy-Item -Path (Join-Path $nodeInner.FullName 'node.exe') -Destination $nodeExe -Force
            }

            if ($needBackendDeps) {
                if ($OnProgress) { & $OnProgress (U "Instalando depend\u00eancias do Backend (bytenode/puppeteer)...") 40 54 }
                $npmCmd = Join-Path $nodeInner.FullName 'npm.cmd'
                $r = Run-HiddenProcess -Exe 'cmd.exe' -ArgList @('/c', $npmCmd, 'install', '--omit=dev', '--no-audit', '--no-fund', '--loglevel=error') -WorkDir $backendDir -ExtraEnv @{
                    PATH = "$($nodeInner.FullName);$($env:PATH)"
                    PUPPETEER_SKIP_DOWNLOAD = 'true'
                } -OnPump $OnPump
                if ($r.Code -ne 0) { throw "Falha ao instalar dependencias do Backend: $($r.Err)" }
            }
        }

        if ($needPython) {
            if ($OnProgress) { & $OnProgress (U "Baixando Python $pythonVersion oficial...") 56 66 }
            $pyZip = Join-Path $tmpDir "python-$pythonVersion-embed-amd64.zip"
            Download-RemoteFile -Url "https://www.python.org/ftp/python/$pythonVersion/python-$pythonVersion-embed-amd64.zip" -Dest $pyZip -OnPump $OnPump

            if ($OnProgress) { & $OnProgress (U "Extraindo Python $pythonVersion...") 67 72 }
            New-Item -ItemType Directory -Force -Path $pyDir | Out-Null
            Expand-Archive -Path $pyZip -DestinationPath $pyDir -Force
            if ($OnPump) { & $OnPump }

            $pthFile = Get-ChildItem -Path $pyDir -Filter 'python*._pth' | Select-Object -First 1
            $pthContent = (Get-Content -Path $pthFile.FullName -Raw) -replace '#import site', 'import site'
            if ($pthContent -notmatch 'Lib\\site-packages') {
                $pthContent = $pthContent.TrimEnd() + "`r`nLib\site-packages`r`n"
            }
            Set-Content -Path $pthFile.FullName -Value $pthContent -Encoding ASCII
        }

        if ($needPython -or $needValhalla -or $needWebview) {
            if (-not (Test-Path (Join-Path $sitePkg 'pip'))) {
                if ($OnProgress) { & $OnProgress (U "Configurando gerenciador pip...") 73 80 }
                $getPip = Join-Path $tmpDir 'get-pip.py'
                Download-RemoteFile -Url 'https://bootstrap.pypa.io/get-pip.py' -Dest $getPip -OnPump $OnPump
                $r = Run-HiddenProcess -Exe $pyExe -ArgList @($getPip, '--no-warn-script-location', '--quiet') -OnPump $OnPump
                if ($r.Code -ne 0) { throw "Falha ao instalar pip: $($r.Err)" }
                $null = Run-HiddenProcess -Exe $pyExe -ArgList @('-m', 'pip', 'install', '--quiet', '--no-warn-script-location', 'setuptools', 'wheel') -OnPump $OnPump
            }
            if ($needValhalla) {
                if ($OnProgress) { & $OnProgress (U "Instalando motor de rotas offline (pyvalhalla)...") 81 89 }
                $r = Run-HiddenProcess -Exe $pyExe -ArgList @('-m', 'pip', 'install', '--quiet', '--no-warn-script-location', '--only-binary=:all:', 'pyvalhalla') -OnPump $OnPump
                if ($r.Code -ne 0) { throw "Falha ao instalar pyvalhalla: $($r.Err)" }
            }
            if ($needWebview) {
                if ($OnProgress) { & $OnProgress (U "Instalando interface desktop nativa (pywebview)...") 90 95 }
                $r = Run-HiddenProcess -Exe $pyExe -ArgList @('-m', 'pip', 'install', '--quiet', '--no-warn-script-location', '--prefer-binary', 'pywebview') -OnPump $OnPump
                if ($r.Code -ne 0) { throw "Falha ao instalar pywebview: $($r.Err)" }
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

    # Substitui pastas/arquivos do app preservando backend\node_modules e backend\.env
    foreach ($sub in @('frontend', 'assets')) {
        $src = Join-Path $SourceAppDir $sub
        $dst = Join-Path $TargetAppDir $sub
        if (Test-Path $src) {
            if (Test-Path $dst) { Remove-Item -Recurse -Force $dst }
            Copy-Item -Path $src -Destination $dst -Recurse -Force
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
