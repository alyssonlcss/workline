# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietario e confidencial. Uso nao autorizado e proibido.
#
# Instalador grafico moderno (WPF, sem tela preta) de primeira execucao do WorkLine Portavel.
# Confere todas as dependencias e baixa apenas o que estiver faltando.

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase
try {
    Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class WlDpiSetup { [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v); [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); public static void Enable() { try { if (!SetProcessDpiAwarenessContext(new IntPtr(-4))) SetProcessDPIAware(); } catch { try { SetProcessDPIAware(); } catch {} } } }'
    [WlDpiSetup]::Enable()
} catch {}

$appDir       = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir      = Split-Path -Parent $appDir
$nodeDir      = Join-Path $rootDir 'runtime\node'
$nodeExe      = Join-Path $nodeDir 'node.exe'
$pyDir        = Join-Path $rootDir 'runtime\python'
$pyExe        = Join-Path $pyDir 'python.exe'
$pywExe       = Join-Path $pyDir 'pythonw.exe'
$sitePkg      = Join-Path $pyDir 'Lib\site-packages'
$backendDir   = Join-Path $appDir 'backend'
$bytenodeDir  = Join-Path $backendDir 'node_modules\bytenode'
$puppeteerDir = Join-Path $backendDir 'node_modules\puppeteer'
$tmpDir       = Join-Path $rootDir '.setup-tmp'

$nodeVersion   = '22.14.0'
$pythonVersion = '3.12.9'

$needNode        = -not (Test-Path $nodeExe)
$needBackendDeps = (-not (Test-Path $bytenodeDir)) -or (-not (Test-Path $puppeteerDir))
$needPython      = -not (Test-Path $pywExe)
$needValhalla    = -not (Test-Path (Join-Path $sitePkg 'valhalla'))
$needWebview     = -not (Test-Path (Join-Path $sitePkg 'webview'))

if (-not ($needNode -or $needBackendDeps -or $needPython -or $needValhalla -or $needWebview)) {
    exit 0
}

# Helper 100% imune a encoding do PowerShell 5.1 (converte escapes \uXXXX em Unicode real)
function U([string]$s) {
    if (-not $s) { return '' }
    return [regex]::Replace($s, '\\u([0-9a-fA-F]{4})', { param($m) [char][int]('0x' + $m.Groups[1].Value) })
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
                        [void]$sb.AppendLine('-----BEGIN CERTIFICATE-----'); [void]$sb.AppendLine($b64); [void]$sb.AppendLine('-----END CERTIFICATE-----')
                    }
                }
            } catch {} finally { if ($store) { try { $store.Close() } catch {} } }
        }
    }
    if ($seen.Count -gt 0) { [System.IO.File]::WriteAllText($DestPath, $sb.ToString(), (New-Object System.Text.UTF8Encoding($false))); return $seen.Count }
    return 0
}

[xml]$xaml = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="WorkLine" Width="520" Height="345"
        WindowStartupLocation="CenterScreen"
        WindowStyle="None" AllowsTransparency="True" Background="Transparent"
        ResizeMode="NoResize" Topmost="False" ShowInTaskbar="True"
        UseLayoutRounding="True" SnapsToDevicePixels="True"
        TextOptions.TextFormattingMode="Display" TextOptions.TextRenderingMode="ClearType"
        RenderOptions.BitmapScalingMode="HighQuality">
  <Border Margin="14" CornerRadius="16" BorderBrush="#334155" BorderThickness="1">
    <Border.Background>
      <LinearGradientBrush StartPoint="0,0" EndPoint="1,1">
        <GradientStop Color="#0F172A" Offset="0.0"/>
        <GradientStop Color="#16233B" Offset="0.55"/>
        <GradientStop Color="#0F172A" Offset="1.0"/>
      </LinearGradientBrush>
    </Border.Background>
    <Border.Effect>
      <DropShadowEffect BlurRadius="22" ShadowDepth="6" Opacity="0.45" Color="#000000"/>
    </Border.Effect>

    <Grid Margin="26,22,26,20">
      <Grid.RowDefinitions>
        <RowDefinition Height="Auto"/>
        <RowDefinition Height="Auto"/>
        <RowDefinition Height="Auto"/>
        <RowDefinition Height="*"/>
        <RowDefinition Height="Auto"/>
      </Grid.RowDefinitions>

      <!-- Cabecalho com Logo -->
      <Grid Grid.Row="0" Margin="0,0,0,18">
        <Grid.ColumnDefinitions>
          <ColumnDefinition Width="Auto"/>
          <ColumnDefinition Width="*"/>
          <ColumnDefinition Width="Auto"/>
        </Grid.ColumnDefinitions>
        <Border x:Name="LogoWrap" Width="46" Height="46" CornerRadius="11" Background="#1E293B" BorderBrush="#2563EB" BorderThickness="1.2" Margin="0,0,14,0">
          <Image x:Name="LogoImg" Width="38" Height="38" Stretch="Uniform"/>
        </Border>
        <StackPanel Grid.Column="1" VerticalAlignment="Center">
          <TextBlock Text="WorkLine" FontFamily="Segoe UI" FontSize="20" FontWeight="Bold" Foreground="#F8FAFC"/>
          <TextBlock Text="Prepara&#231;&#227;o inicial do ambiente" FontFamily="Segoe UI" FontSize="12" Foreground="#94A3B8" Margin="0,1,0,0"/>
        </StackPanel>
        <Border Grid.Column="2" VerticalAlignment="Center" CornerRadius="99" Background="#1E3A8A" BorderBrush="#3B82F6" BorderThickness="1" Padding="10,4">
          <TextBlock x:Name="PctLabel" Text="0%" FontFamily="Segoe UI" FontSize="12" FontWeight="Bold" Foreground="#DBEAFE"/>
        </Border>
      </Grid>

      <!-- Status atual -->
      <TextBlock x:Name="StatusLabel" Grid.Row="1" Text="Verificando depend&#234;ncias..." FontFamily="Segoe UI" FontSize="13" FontWeight="SemiBold" Foreground="#E2E8F0" Margin="0,0,0,10" TextTrimming="CharacterEllipsis"/>

      <!-- Barra de progresso moderna azul -->
      <Grid Grid.Row="2" Height="10" Margin="0,0,0,18">
        <Border x:Name="TrackBar" Background="#1E293B" CornerRadius="5" BorderBrush="#334155" BorderThickness="1"/>
        <Border x:Name="FillBar" HorizontalAlignment="Left" Width="18" CornerRadius="5">
          <Border.Background>
            <LinearGradientBrush StartPoint="0,0" EndPoint="1,0">
              <GradientStop Color="#60A5FA" Offset="0.0"/>
              <GradientStop Color="#2563EB" Offset="1.0"/>
            </LinearGradientBrush>
          </Border.Background>
        </Border>
      </Grid>

      <!-- Checklist das 4 etapas -->
      <Border Grid.Row="3" Background="#111C33" CornerRadius="10" BorderBrush="#1E293B" BorderThickness="1" Padding="14,10" Margin="0,0,0,12">
        <UniformGrid Columns="2" Rows="2">
          <StackPanel Orientation="Horizontal" VerticalAlignment="Center" Margin="0,3,8,3">
            <Ellipse x:Name="Dot1" Width="9" Height="9" Fill="#475569" Margin="0,0,8,0"/>
            <TextBlock x:Name="Step1" Text="Runtime Node.js v22" FontFamily="Segoe UI" FontSize="11.5" Foreground="#94A3B8"/>
          </StackPanel>
          <StackPanel Orientation="Horizontal" VerticalAlignment="Center" Margin="8,3,0,3">
            <Ellipse x:Name="Dot2" Width="9" Height="9" Fill="#475569" Margin="0,0,8,0"/>
            <TextBlock x:Name="Step2" Text="Depend&#234;ncias do Backend" FontFamily="Segoe UI" FontSize="11.5" Foreground="#94A3B8"/>
          </StackPanel>
          <StackPanel Orientation="Horizontal" VerticalAlignment="Center" Margin="0,3,8,3">
            <Ellipse x:Name="Dot3" Width="9" Height="9" Fill="#475569" Margin="0,0,8,0"/>
            <TextBlock x:Name="Step3" Text="Runtime Python 3.12" FontFamily="Segoe UI" FontSize="11.5" Foreground="#94A3B8"/>
          </StackPanel>
          <StackPanel Orientation="Horizontal" VerticalAlignment="Center" Margin="8,3,0,3">
            <Ellipse x:Name="Dot4" Width="9" Height="9" Fill="#475569" Margin="0,0,8,0"/>
            <TextBlock x:Name="Step4" Text="Interface e Rotas Offline" FontFamily="Segoe UI" FontSize="11.5" Foreground="#94A3B8"/>
          </StackPanel>
        </UniformGrid>
      </Border>

      <!-- Rodape -->
      <TextBlock Grid.Row="4" Text="Executado apenas na primeira abertura. O WorkLine abrir&#225; automaticamente." FontFamily="Segoe UI" FontSize="11" Foreground="#64748B" HorizontalAlignment="Center"/>
    </Grid>
  </Border>
</Window>
'@

$reader = New-Object System.Xml.XmlNodeReader $xaml
$win = [Windows.Markup.XamlReader]::Load($reader)

# Arrastar janela clicando em qualquer ponto
$win.Add_MouseLeftButtonDown({ try { $win.DragMove() } catch {} })

$logoImg     = $win.FindName('LogoImg')
$logoWrap    = $win.FindName('LogoWrap')
$pctLabel    = $win.FindName('PctLabel')
$statusLabel = $win.FindName('StatusLabel')
$trackBar    = $win.FindName('TrackBar')
$fillBar     = $win.FindName('FillBar')

$dots  = @($win.FindName('Dot1'), $win.FindName('Dot2'), $win.FindName('Dot3'), $win.FindName('Dot4'))
$steps = @($win.FindName('Step1'), $win.FindName('Step2'), $win.FindName('Step3'), $win.FindName('Step4'))

$logoPath = Join-Path $appDir 'assets\workline-logo.png'
if (Test-Path $logoPath) {
    try {
        $bmp = New-Object System.Windows.Media.Imaging.BitmapImage
        $bmp.BeginInit()
        $bmp.UriSource = New-Object System.Uri($logoPath)
        $bmp.CacheOption = [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad
        $bmp.EndInit()
        $logoImg.Source = $bmp
    } catch { $logoWrap.Visibility = 'Collapsed' }
} else {
    $logoWrap.Visibility = 'Collapsed'
}

$icoPath = Join-Path $appDir 'assets\workline.ico'
if (Test-Path $icoPath) {
    try { $win.Icon = [System.Windows.Media.Imaging.BitmapFrame]::Create((New-Object System.Uri($icoPath))) } catch {}
}

$brushPending = [System.Windows.Media.SolidColorBrush]([System.Windows.Media.ColorConverter]::ConvertFromString('#475569'))
$brushActive  = [System.Windows.Media.SolidColorBrush]([System.Windows.Media.ColorConverter]::ConvertFromString('#38BDF8'))
$brushDone    = [System.Windows.Media.SolidColorBrush]([System.Windows.Media.ColorConverter]::ConvertFromString('#2563EB'))
$txtMuted     = [System.Windows.Media.SolidColorBrush]([System.Windows.Media.ColorConverter]::ConvertFromString('#94A3B8'))
$txtBright    = [System.Windows.Media.SolidColorBrush]([System.Windows.Media.ColorConverter]::ConvertFromString('#F8FAFC'))
$txtDone      = [System.Windows.Media.SolidColorBrush]([System.Windows.Media.ColorConverter]::ConvertFromString('#93C5FD'))

function Pump-Ui {
    $win.Dispatcher.Invoke([Action]{}, [System.Windows.Threading.DispatcherPriority]::Background)
}

function Set-StepState([int]$Idx, [string]$State) {
    if ($State -eq 'done') {
        $dots[$Idx].Fill = $brushDone
        $steps[$Idx].Foreground = $txtDone
    } elseif ($State -eq 'active') {
        $dots[$Idx].Fill = $brushActive
        $steps[$Idx].Foreground = $txtBright
    } else {
        $dots[$Idx].Fill = $brushPending
        $steps[$Idx].Foreground = $txtMuted
    }
    Pump-Ui
}

function Update-Ui([string]$Text, [int]$Pct) {
    $clamped = [Math]::Max(0, [Math]::Min(100, $Pct))
    $statusLabel.Text = $Text
    $pctLabel.Text = "$clamped%"
    $trackW = if ($trackBar.ActualWidth -gt 0) { $trackBar.ActualWidth } else { 420 }
    $fillBar.Width = [Math]::Max(12, ($trackW * $clamped) / 100.0)
    Pump-Ui
}

function Run-Hidden {
    param([string]$Exe, [string[]]$ArgList, [string]$WorkDir = '', [hashtable]$ExtraEnv = $null, [int]$TimeoutSec = 300)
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
    $outTask = $proc.StandardOutput.ReadToEndAsync()
    $errTask = $proc.StandardError.ReadToEndAsync()
    $deadline = if ($TimeoutSec -gt 0) { (Get-Date).AddSeconds($TimeoutSec) } else { [DateTime]::MaxValue }
    $timedOut = $false
    while (-not $proc.HasExited) {
        if ((Get-Date) -ge $deadline) { $timedOut = $true; try { $proc.Kill() } catch {}; break }
        Pump-Ui
        Start-Sleep -Milliseconds 50
    }
    try { $proc.WaitForExit(3000) | Out-Null } catch {}
    $stdOut = ''; $errOut = ''
    try { if ($outTask.Wait(2000)) { $stdOut = $outTask.Result } } catch {}
    try { if ($errTask.Wait(2000)) { $errOut = $errTask.Result } } catch {}
    if ($timedOut) { return @{ Code = -1; Err = "Tempo limite excedido (${TimeoutSec}s). $errOut".Trim() } }
    $msg = if ($errOut -and $errOut.Trim()) { $errOut.Trim() } elseif ($stdOut -and $stdOut.Trim()) { $stdOut.Trim() } else { '' }
    return @{ Code = $proc.ExitCode; Err = $msg }
}

function Download-File([string]$Url, [string]$Dest) {
    if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
        $r = Run-Hidden -Exe 'curl.exe' -ArgList @('-fsSL', '--retry', '3', '--ssl-no-revoke', '-o', $Dest, $Url)
        if ($r.Code -eq 0 -and (Test-Path $Dest)) { return }
    }
    $wc = New-Object System.Net.WebClient
    $wc.DownloadFile($Url, $Dest)
}

$win.Show()
Pump-Ui

if (-not $needNode)        { Set-StepState 0 'done' }
if (-not $needBackendDeps) { Set-StepState 1 'done' }
if (-not $needPython)      { Set-StepState 2 'done' }
if (-not ($needValhalla -or $needWebview)) { Set-StepState 3 'done' }

New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null
$caBundle = Join-Path $tmpDir 'win-ca-bundle.pem'
$hasCa = ((Export-WindowsCaBundle -DestPath $caBundle) -gt 0 -and (Test-Path $caBundle))
$pyEnv = if ($hasCa) { @{ PIP_CERT = $caBundle; SSL_CERT_FILE = $caBundle; REQUESTS_CA_BUNDLE = $caBundle } } else { $null }
$exitCode = 0

try {
    if ($needNode -or $needBackendDeps) {
        Set-StepState 0 'active'
        Update-Ui (U "Baixando Node.js v$nodeVersion oficial...") 12
        $nodeZip = Join-Path $tmpDir "node-v$nodeVersion-win-x64.zip"
        Download-File "https://nodejs.org/dist/v$nodeVersion/node-v$nodeVersion-win-x64.zip" $nodeZip

        Update-Ui (U "Extraindo Node.js v$nodeVersion...") 28
        $nodeExtract = Join-Path $tmpDir 'node-extract'
        Expand-Archive -Path $nodeZip -DestinationPath $nodeExtract -Force
        $nodeInner = Get-ChildItem -Path $nodeExtract -Directory | Select-Object -First 1

        if ($needNode) {
            New-Item -ItemType Directory -Force -Path $nodeDir | Out-Null
            Copy-Item -Path (Join-Path $nodeInner.FullName 'node.exe') -Destination $nodeExe -Force
        }
        Set-StepState 0 'done'

        if ($needBackendDeps) {
            Set-StepState 1 'active'
            Update-Ui (U "Instalando depend\u00eancias do Backend...") 42
            $nodeBin    = Join-Path $nodeInner.FullName 'node.exe'
            $npmCli     = Join-Path $nodeInner.FullName 'node_modules\npm\bin\npm-cli.js'
            $npmCache   = Join-Path $tmpDir 'npm-cache'
            $npmUserCfg = Join-Path $tmpDir 'empty.npmrc'
            New-Item -ItemType Directory -Force -Path $npmCache | Out-Null
            [System.IO.File]::WriteAllText($npmUserCfg, '', (New-Object System.Text.UTF8Encoding($false)))
            $npmFlags = @(
                'install', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund',
                '--progress=false', '--update-notifier=false', '--loglevel=error',
                '--registry=https://registry.npmjs.org/',
                '--userconfig', $npmUserCfg, '--cache', $npmCache,
                '--fetch-retries=3', '--fetch-retry-mintimeout=5000', '--fetch-retry-maxtimeout=20000', '--fetch-timeout=60000'
            )
            $npmEnv = @{
                PATH = "$($nodeInner.FullName);$($env:PATH)"
                PUPPETEER_SKIP_DOWNLOAD = 'true'
                PUPPETEER_SKIP_CHROMIUM_DOWNLOAD = 'true'
                NPM_CONFIG_UPDATE_NOTIFIER = 'false'
            }
            if ($hasCa) { $npmEnv['NODE_EXTRA_CA_CERTS'] = $caBundle }
            $r = if (Test-Path $npmCli) {
                Run-Hidden -Exe $nodeBin -ArgList (@($npmCli) + $npmFlags) -WorkDir $backendDir -ExtraEnv $npmEnv
            } else {
                Run-Hidden -Exe 'cmd.exe' -ArgList (@('/c', (Join-Path $nodeInner.FullName 'npm.cmd')) + $npmFlags) -WorkDir $backendDir -ExtraEnv $npmEnv
            }
            if ($r.Code -ne 0) { throw "Falha ao instalar dependencias do Backend: $($r.Err)" }
        }
        Set-StepState 1 'done'
    }

    if ($needPython) {
        Set-StepState 2 'active'
        Update-Ui (U "Baixando Python $pythonVersion oficial...") 56
        $pyZip = Join-Path $tmpDir "python-$pythonVersion-embed-amd64.zip"
        Download-File "https://www.python.org/ftp/python/$pythonVersion/python-$pythonVersion-embed-amd64.zip" $pyZip

        Update-Ui (U "Extraindo Python $pythonVersion...") 68
        New-Item -ItemType Directory -Force -Path $pyDir | Out-Null
        Expand-Archive -Path $pyZip -DestinationPath $pyDir -Force

        $pthFile = Get-ChildItem -Path $pyDir -Filter 'python*._pth' | Select-Object -First 1
        $pthContent = (Get-Content -Path $pthFile.FullName -Raw) -replace '#import site', 'import site'
        if ($pthContent -notmatch 'Lib\\site-packages') {
            $pthContent = $pthContent.TrimEnd() + "`r`nLib\site-packages`r`n"
        }
        Set-Content -Path $pthFile.FullName -Value $pthContent -Encoding ASCII
        Set-StepState 2 'done'
    }

    if ($needPython -or $needValhalla -or $needWebview) {
        Set-StepState 3 'active'
        if (-not (Test-Path (Join-Path $sitePkg 'pip'))) {
            Update-Ui (U "Configurando gerenciador pip...") 74
            $getPip = Join-Path $tmpDir 'get-pip.py'
            Download-File 'https://bootstrap.pypa.io/get-pip.py' $getPip
            $r = Run-Hidden -Exe $pyExe -ArgList @($getPip, '--no-warn-script-location', '--quiet') -ExtraEnv $pyEnv
            if ($r.Code -ne 0) { throw "Falha ao instalar pip: $($r.Err)" }
            $null = Run-Hidden -Exe $pyExe -ArgList @('-m', 'pip', 'install', '--quiet', '--no-warn-script-location', '--disable-pip-version-check', 'setuptools', 'wheel') -ExtraEnv $pyEnv
        }
        if ($needValhalla) {
            Update-Ui (U "Instalando motor de rotas offline (pyvalhalla)...") 82
            $r = Run-Hidden -Exe $pyExe -ArgList @('-m', 'pip', 'install', '--quiet', '--no-warn-script-location', '--disable-pip-version-check', '--only-binary=:all:', 'pyvalhalla') -ExtraEnv $pyEnv
            if ($r.Code -ne 0) { throw "Falha ao instalar pyvalhalla: $($r.Err)" }
        }
        if ($needWebview) {
            Update-Ui (U "Instalando interface desktop nativa (pywebview)...") 92
            $r = Run-Hidden -Exe $pyExe -ArgList @('-m', 'pip', 'install', '--quiet', '--no-warn-script-location', '--disable-pip-version-check', '--prefer-binary', 'pywebview') -ExtraEnv $pyEnv
            if ($r.Code -ne 0) { throw "Falha ao instalar pywebview: $($r.Err)" }
        }
        Set-StepState 3 'done'
    }

    Update-Ui (U "Ambiente pronto! Abrindo o WorkLine...") 100
    Start-Sleep -Milliseconds 450
} catch {
    $exitCode = 1
    [System.Windows.MessageBox]::Show(
        (U "N\u00e3o foi poss\u00edvel concluir a prepara\u00e7\u00e3o inicial do WorkLine.`n`nVerifique a conex\u00e3o com a internet e tente novamente.`n`nDetalhes: $($_.Exception.Message)"),
        (U "WorkLine \u2014 Erro na Prepara\u00e7\u00e3o"),
        [System.Windows.MessageBoxButton]::OK,
        [System.Windows.MessageBoxImage]::Error
    ) | Out-Null
} finally {
    try { $win.Close() } catch {}
    if (Test-Path $tmpDir) {
        Remove-Item -Recurse -Force $tmpDir -ErrorAction SilentlyContinue
    }
}

exit $exitCode
