# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietário e confidencial. Uso não autorizado é proibido.
#
# Bootstrap gráfico silencioso (sem tela preta) de primeira execução do WorkLine Portável.
# Confere todas as dependências (Node v22.14.0, bytenode, puppeteer, Python 3.12.9, pyvalhalla, pywebview)
# e instala automaticamente apenas o que estiver faltando.

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$appDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $appDir
$nodeDir = Join-Path $rootDir 'runtime\node'
$nodeExe = Join-Path $nodeDir 'node.exe'
$pyDir = Join-Path $rootDir 'runtime\python'
$pyExe = Join-Path $pyDir 'python.exe'
$pywExe = Join-Path $pyDir 'pythonw.exe'
$sitePkg = Join-Path $pyDir 'Lib\site-packages'
$backendDir = Join-Path $appDir 'backend'
$bytenodeDir = Join-Path $backendDir 'node_modules\bytenode'
$puppeteerDir = Join-Path $backendDir 'node_modules\puppeteer'
$tmpDir = Join-Path $rootDir '.setup-tmp'

$nodeVersion = '22.14.0'
$pythonVersion = '3.12.9'

# Checagem rápida: se todas as dependências já existem, encerra imediatamente
$needNode = -not (Test-Path $nodeExe)
$needBackendDeps = (-not (Test-Path $bytenodeDir)) -or (-not (Test-Path $puppeteerDir))
$needPython = -not (Test-Path $pywExe)
$needValhalla = -not (Test-Path (Join-Path $sitePkg 'valhalla'))
$needWebview = -not (Test-Path (Join-Path $sitePkg 'webview'))

if (-not ($needNode -or $needBackendDeps -or $needPython -or $needValhalla -or $needWebview)) {
    exit 0
}

# Janela gráfica limpa (tema escuro do WorkLine, sem console preto)
$form = New-Object System.Windows.Forms.Form
$form.Text = 'WorkLine — Preparando Ambiente'
$form.Size = New-Object System.Drawing.Size(460, 175)
$form.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen
$form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::FixedDialog
$form.MaximizeBox = $false
$form.MinimizeBox = $false
$form.ControlBox = $false
$form.BackColor = [System.Drawing.Color]::FromArgb(15, 23, 42)
$form.ForeColor = [System.Drawing.Color]::FromArgb(248, 250, 252)

$icoPath = Join-Path $appDir 'assets\workline.ico'
if (Test-Path $icoPath) {
    try { $form.Icon = New-Object System.Drawing.Icon($icoPath) } catch {}
}

$lblTitle = New-Object System.Windows.Forms.Label
$lblTitle.Text = 'WorkLine — Configuração Inicial'
$lblTitle.Font = New-Object System.Drawing.Font('Segoe UI', 12, [System.Drawing.FontStyle]::Bold)
$lblTitle.ForeColor = [System.Drawing.Color]::FromArgb(248, 250, 252)
$lblTitle.Location = New-Object System.Drawing.Point(22, 18)
$lblTitle.Size = New-Object System.Drawing.Size(410, 26)
$form.Controls.Add($lblTitle)

$lblStatus = New-Object System.Windows.Forms.Label
$lblStatus.Text = 'Verificando dependências do ambiente...'
$lblStatus.Font = New-Object System.Drawing.Font('Segoe UI', 9.5)
$lblStatus.ForeColor = [System.Drawing.Color]::FromArgb(148, 163, 184)
$lblStatus.Location = New-Object System.Drawing.Point(22, 50)
$lblStatus.Size = New-Object System.Drawing.Size(410, 34)
$form.Controls.Add($lblStatus)

$bar = New-Object System.Windows.Forms.ProgressBar
$bar.Location = New-Object System.Drawing.Point(22, 96)
$bar.Size = New-Object System.Drawing.Size(400, 16)
$bar.Minimum = 0
$bar.Maximum = 100
$bar.Value = 8
$form.Controls.Add($bar)

$lblNote = New-Object System.Windows.Forms.Label
$lblNote.Text = 'Isso ocorre apenas na primeira execução. Aguarde alguns instantes...'
$lblNote.Font = New-Object System.Drawing.Font('Segoe UI', 8)
$lblNote.ForeColor = [System.Drawing.Color]::FromArgb(100, 116, 139)
$lblNote.Location = New-Object System.Drawing.Point(22, 120)
$lblNote.Size = New-Object System.Drawing.Size(410, 20)
$form.Controls.Add($lblNote)

function Update-Ui {
    param([string]$Text, [int]$Pct)
    $lblStatus.Text = $Text
    $bar.Value = [Math]::Max(0, [Math]::Min(100, $Pct))
    [System.Windows.Forms.Application]::DoEvents()
}

function Run-Hidden {
    param([string]$Exe, [string[]]$ArgList, [string]$WorkDir = '', [hashtable]$ExtraEnv = $null)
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
        [System.Windows.Forms.Application]::DoEvents()
        Start-Sleep -Milliseconds 60
    }
    $errOut = $proc.StandardError.ReadToEnd()
    return @{ Code = $proc.ExitCode; Err = $errOut }
}

function Download-File {
    param([string]$Url, [string]$Dest)
    if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
        $r = Run-Hidden -Exe 'curl.exe' -ArgList @('-fsSL', '--retry', '3', '--ssl-no-revoke', '-o', $Dest, $Url)
        if ($r.Code -eq 0 -and (Test-Path $Dest)) { return }
    }
    $wc = New-Object System.Net.WebClient
    $wc.DownloadFile($Url, $Dest)
}

$form.Show()
[System.Windows.Forms.Application]::DoEvents()
New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null

$exitCode = 0
try {
    # 1. Node.js v22.14.0 oficial + dependências mínimas (bytenode/puppeteer)
    if ($needNode -or $needBackendDeps) {
        Update-Ui "Baixando Node.js v$nodeVersion oficial (nodejs.org)..." 15
        $nodeZip = Join-Path $tmpDir "node-v$nodeVersion-win-x64.zip"
        Download-File -Url "https://nodejs.org/dist/v$nodeVersion/node-v$nodeVersion-win-x64.zip" -Dest $nodeZip

        Update-Ui "Extraindo Node.js v$nodeVersion..." 30
        $nodeExtract = Join-Path $tmpDir 'node-extract'
        Expand-Archive -Path $nodeZip -DestinationPath $nodeExtract -Force
        $nodeInner = Get-ChildItem -Path $nodeExtract -Directory | Select-Object -First 1

        if ($needNode) {
            New-Item -ItemType Directory -Force -Path $nodeDir | Out-Null
            Copy-Item -Path (Join-Path $nodeInner.FullName 'node.exe') -Destination $nodeExe -Force
        }

        if ($needBackendDeps) {
            Update-Ui 'Instalando dependências do Backend (bytenode/puppeteer)...' 45
            $npmCmd = Join-Path $nodeInner.FullName 'npm.cmd'
            $r = Run-Hidden -Exe 'cmd.exe' -ArgList @('/c', $npmCmd, 'install', '--omit=dev', '--no-audit', '--no-fund', '--loglevel=error') -WorkDir $backendDir -ExtraEnv @{
                PATH = "$($nodeInner.FullName);$($env:PATH)"
                PUPPETEER_SKIP_DOWNLOAD = 'true'
            }
            if ($r.Code -ne 0) { throw "Falha ao instalar dependências do Backend: $($r.Err)" }
        }
    }

    # 2. Python 3.12.9 Embeddable oficial + pyvalhalla + pywebview
    if ($needPython) {
        Update-Ui "Baixando Python $pythonVersion oficial (python.org)..." 58
        $pyZip = Join-Path $tmpDir "python-$pythonVersion-embed-amd64.zip"
        Download-File -Url "https://www.python.org/ftp/python/$pythonVersion/python-$pythonVersion-embed-amd64.zip" -Dest $pyZip

        Update-Ui "Extraindo Python $pythonVersion..." 68
        New-Item -ItemType Directory -Force -Path $pyDir | Out-Null
        Expand-Archive -Path $pyZip -DestinationPath $pyDir -Force

        $pthFile = Get-ChildItem -Path $pyDir -Filter 'python*._pth' | Select-Object -First 1
        $pthContent = (Get-Content -Path $pthFile.FullName -Raw) -replace '#import site', 'import site'
        if ($pthContent -notmatch 'Lib\\site-packages') {
            $pthContent = $pthContent.TrimEnd() + "`r`nLib\site-packages`r`n"
        }
        Set-Content -Path $pthFile.FullName -Value $pthContent -Encoding ASCII
    }

    if ($needPython -or $needValhalla -or $needWebview) {
        if (-not (Test-Path (Join-Path $sitePkg 'pip'))) {
            Update-Ui 'Configurando gerenciador pip...' 74
            $getPip = Join-Path $tmpDir 'get-pip.py'
            Download-File -Url 'https://bootstrap.pypa.io/get-pip.py' -Dest $getPip
            $r = Run-Hidden -Exe $pyExe -ArgList @($getPip, '--no-warn-script-location', '--quiet')
            if ($r.Code -ne 0) { throw "Falha ao instalar pip: $($r.Err)" }
            $null = Run-Hidden -Exe $pyExe -ArgList @('-m', 'pip', 'install', '--quiet', '--no-warn-script-location', 'setuptools', 'wheel')
        }
        if ($needValhalla) {
            Update-Ui 'Instalando motor de rotas offline (pyvalhalla)...' 82
            $r = Run-Hidden -Exe $pyExe -ArgList @('-m', 'pip', 'install', '--quiet', '--no-warn-script-location', '--only-binary=:all:', 'pyvalhalla')
            if ($r.Code -ne 0) { throw "Falha ao instalar pyvalhalla: $($r.Err)" }
        }
        if ($needWebview) {
            Update-Ui 'Instalando interface desktop nativa (pywebview)...' 92
            $r = Run-Hidden -Exe $pyExe -ArgList @('-m', 'pip', 'install', '--quiet', '--no-warn-script-location', '--prefer-binary', 'pywebview')
            if ($r.Code -ne 0) { throw "Falha ao instalar pywebview: $($r.Err)" }
        }
    }

    Update-Ui 'Ambiente pronto! Abrindo o WorkLine...' 100
    Start-Sleep -Milliseconds 350
} catch {
    $exitCode = 1
    [System.Windows.Forms.MessageBox]::Show(
        "Não foi possível concluir a preparação inicial do WorkLine.`n`nVerifique a conexão com a internet e tente novamente.`n`nDetalhes: $($_.Exception.Message)",
        'WorkLine — Erro na Preparação',
        [System.Windows.Forms.MessageBoxButtons]::OK,
        [System.Windows.Forms.MessageBoxIcon]::Error
    ) | Out-Null
} finally {
    $form.Close()
    $form.Dispose()
    if (Test-Path $tmpDir) {
        Remove-Item -Recurse -Force $tmpDir -ErrorAction SilentlyContinue
    }
}

exit $exitCode
