# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietario e confidencial. Uso nao autorizado e proibido.
#
# Interface grafica (WPF) do Assistente de Manutencao / Setup do WorkLine Desktop:
#   - Verificar e instalar nova release (URL remota ou arquivo .zip local)
#   - Voltar para a versao anterior (Rollback)
#   - Verificar e instalar/reparar dependencias
#   - Desinstalar WorkLine de forma limpa

$ErrorActionPreference = 'Stop'
$appDir  = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $appDir

# HiDPI Per-Monitor V2 instantaneo em memoria (Reflection.Emit — zero csc.exe, zero DLL/EXE em disco)
try {
    $ab = [AppDomain]::CurrentDomain.DefineDynamicAssembly((New-Object Reflection.AssemblyName 'WlDpiMem'), [Reflection.Emit.AssemblyBuilderAccess]::Run)
    $tb = $ab.DefineDynamicModule('M').DefineType('U', 'Public,Abstract,Sealed')
    [void]$tb.DefinePInvokeMethod('SetProcessDpiAwarenessContext', 'user32.dll', 'Public,Static,PinvokeImpl', 'Standard', [bool], @([IntPtr]), 'Winapi', 'Auto')
    [void]$tb.DefinePInvokeMethod('SetProcessDPIAware', 'user32.dll', 'Public,Static,PinvokeImpl', 'Standard', [bool], @(), 'Winapi', 'Auto')
    $u = $tb.CreateType()
    if (-not $u::SetProcessDpiAwarenessContext([IntPtr](-4))) { $null = $u::SetProcessDPIAware() }
} catch { try { if ($u) { $null = $u::SetProcessDPIAware() } } catch {} }

Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase
. (Join-Path $appDir 'setup-core.ps1')

[xml]$xaml = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="WorkLine Setup" Width="610" SizeToContent="Height"
        WindowStartupLocation="CenterScreen"
        WindowStyle="None" AllowsTransparency="True" Background="Transparent"
        ResizeMode="NoResize" ShowInTaskbar="True"
        UseLayoutRounding="True" SnapsToDevicePixels="True"
        TextOptions.TextFormattingMode="Display" TextOptions.TextRenderingMode="ClearType"
        RenderOptions.BitmapScalingMode="HighQuality">
  <Window.Resources>
    <Style x:Key="ActionBtn" TargetType="Button">
      <Setter Property="Background" Value="#1E293B"/>
      <Setter Property="Foreground" Value="#F8FAFC"/>
      <Setter Property="BorderBrush" Value="#334155"/>
      <Setter Property="BorderThickness" Value="1"/>
      <Setter Property="Padding" Value="14,10"/>
      <Setter Property="FontFamily" Value="Segoe UI"/>
      <Setter Property="FontSize" Value="12.5"/>
      <Setter Property="FontWeight" Value="SemiBold"/>
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="HorizontalContentAlignment" Value="Left"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border x:Name="bd" Background="{TemplateBinding Background}" BorderBrush="{TemplateBinding BorderBrush}" BorderThickness="{TemplateBinding BorderThickness}" CornerRadius="10" Padding="{TemplateBinding Padding}">
              <ContentPresenter HorizontalAlignment="{TemplateBinding HorizontalContentAlignment}" VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True">
                <Setter TargetName="bd" Property="Background" Value="#26354D"/>
                <Setter TargetName="bd" Property="BorderBrush" Value="#3B82F6"/>
              </Trigger>
              <Trigger Property="IsEnabled" Value="False">
                <Setter TargetName="bd" Property="Opacity" Value="0.42"/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
    <Style x:Key="PrimaryBtn" TargetType="Button" BasedOn="{StaticResource ActionBtn}">
      <Setter Property="Background" Value="#2563EB"/>
      <Setter Property="BorderBrush" Value="#3B82F6"/>
      <Setter Property="HorizontalContentAlignment" Value="Center"/>
    </Style>
    <Style x:Key="DangerBtn" TargetType="Button" BasedOn="{StaticResource ActionBtn}">
      <Setter Property="Background" Value="#2A1219"/>
      <Setter Property="BorderBrush" Value="#9F1239"/>
      <Setter Property="Foreground" Value="#FDA4AF"/>
    </Style>
  </Window.Resources>

  <Border Margin="14" CornerRadius="16" BorderBrush="#334155" BorderThickness="1">
    <Border.Background>
      <LinearGradientBrush StartPoint="0,0" EndPoint="1,1"><GradientStop Color="#0F172A" Offset="0"/><GradientStop Color="#16233B" Offset="0.55"/><GradientStop Color="#0F172A" Offset="1"/></LinearGradientBrush>
    </Border.Background>
    <Border.Effect><DropShadowEffect BlurRadius="22" ShadowDepth="6" Opacity="0.48" Color="#000000"/></Border.Effect>

    <Grid Margin="24,20,24,18">
      <Grid.RowDefinitions><RowDefinition Height="Auto"/><RowDefinition Height="*"/><RowDefinition Height="Auto"/><RowDefinition Height="Auto"/></Grid.RowDefinitions>

      <Grid Grid.Row="0" Margin="0,0,0,16">
        <Grid.ColumnDefinitions><ColumnDefinition Width="Auto"/><ColumnDefinition Width="*"/><ColumnDefinition Width="Auto"/></Grid.ColumnDefinitions>
        <Border x:Name="LogoWrap" Width="46" Height="46" CornerRadius="11" Background="#1E293B" BorderBrush="#2563EB" BorderThickness="1.2" Margin="0,0,13,0">
          <Image x:Name="LogoImg" Width="38" Height="38" Stretch="Uniform"/>
        </Border>
        <StackPanel Grid.Column="1" VerticalAlignment="Center">
          <TextBlock x:Name="TitleText" Text="WorkLine Setup v2.2.1" FontFamily="Segoe UI" FontSize="19" FontWeight="Bold" Foreground="#F8FAFC"/>
          <TextBlock x:Name="DepsSummary" Text="Verificando estado do ambiente..." FontFamily="Segoe UI" FontSize="11.5" Foreground="#94A3B8" Margin="0,2,0,0" TextTrimming="CharacterEllipsis"/>
        </StackPanel>
        <Button x:Name="CloseXBtn" Grid.Column="2" Content="&#215;" Width="30" Height="30" VerticalAlignment="Top" Background="Transparent" Foreground="#94A3B8" BorderThickness="0" FontSize="18" FontWeight="Bold" Cursor="Hand"/>
      </Grid>

      <!-- Painel de Primeira Instalacao (visivel apenas quando ainda nao instalado) -->
      <Border x:Name="FirstInstallPanel" Grid.Row="1" Visibility="Collapsed" Background="#111C33" BorderBrush="#2563EB" BorderThickness="1" CornerRadius="12" Padding="16,14">
        <StackPanel>
          <TextBlock Text="Bem-vindo ao WorkLine!" FontFamily="Segoe UI" FontSize="15.5" FontWeight="Bold" Foreground="#F8FAFC" Margin="0,0,0,4"/>
          <TextBlock Text="Detectamos a primeira execu&#231;&#227;o neste computador. Componentes configurados automaticamente:" FontFamily="Segoe UI" FontSize="11.5" Foreground="#CBD5E1" TextWrapping="Wrap" Margin="0,0,0,10"/>
          <StackPanel x:Name="InstallChecklist"/>
        </StackPanel>
      </Border>

      <!-- Acoes principais (Modo Manutencao — visivel quando ja instalado) -->
      <StackPanel x:Name="MaintenancePanel" Grid.Row="1">
        <!-- Atualizar -->
        <Grid Margin="0,0,0,10">
          <Grid.ColumnDefinitions>
            <ColumnDefinition Width="*"/>
            <ColumnDefinition Width="Auto"/>
          </Grid.ColumnDefinitions>
          <Button x:Name="BtnCheckUpdate" Grid.Column="0" Style="{StaticResource ActionBtn}" Margin="0,0,8,0">
            <StackPanel>
              <TextBlock Text="Verificar e Instalar Atualiza&#231;&#227;o" FontWeight="Bold" FontSize="13" Foreground="#F8FAFC"/>
              <TextBlock x:Name="TxtUpdateSub" Text="Busca nova release oficial e preserva licen&#231;a, mapas e configura&#231;&#245;es" FontSize="11" Foreground="#94A3B8" Margin="0,2,0,0" TextTrimming="CharacterEllipsis"/>
            </StackPanel>
          </Button>
          <Button x:Name="BtnUpdateZip" Grid.Column="1" Style="{StaticResource ActionBtn}" Padding="12,10" ToolTip="Selecionar pacote WorkLine-Update-*.zip local">
            <StackPanel HorizontalAlignment="Center">
              <TextBlock Text="Via .ZIP" FontWeight="Bold" FontSize="12" Foreground="#93C5FD" HorizontalAlignment="Center"/>
              <TextBlock Text="Offline" FontSize="10.5" Foreground="#64748B" HorizontalAlignment="Center"/>
            </StackPanel>
          </Button>
        </Grid>

        <!-- Rollback -->
        <Button x:Name="BtnRollback" Style="{StaticResource ActionBtn}" Margin="0,0,0,10">
          <StackPanel>
            <TextBlock Text="Voltar para a Vers&#227;o Anterior (Rollback)" FontWeight="Bold" FontSize="13" Foreground="#F8FAFC"/>
            <TextBlock x:Name="TxtRollbackSub" Text="Nenhum backup de vers&#227;o anterior dispon&#237;vel" FontSize="11" Foreground="#94A3B8" Margin="0,2,0,0"/>
          </StackPanel>
        </Button>

        <!-- Dependencias -->
        <Button x:Name="BtnRepairDeps" Style="{StaticResource ActionBtn}" Margin="0,0,0,10">
          <StackPanel>
            <TextBlock Text="Verificar e Baixar Depend&#234;ncias" FontWeight="Bold" FontSize="13" Foreground="#F8FAFC"/>
            <TextBlock x:Name="TxtDepsSub" Text="Confere Node.js, Python, pywebview, pyvalhalla, bytenode e puppeteer" FontSize="11" Foreground="#94A3B8" Margin="0,2,0,0" TextTrimming="CharacterEllipsis"/>
          </StackPanel>
        </Button>

        <!-- Desinstalar -->
        <Border Background="#18121A" BorderBrush="#4C1D2A" BorderThickness="1" CornerRadius="10" Padding="12,10">
          <Grid>
            <Grid.ColumnDefinitions>
              <ColumnDefinition Width="*"/>
              <ColumnDefinition Width="Auto"/>
            </Grid.ColumnDefinitions>
            <StackPanel Grid.Column="0" VerticalAlignment="Center">
              <TextBlock Text="Desinstalar WorkLine" FontWeight="Bold" FontSize="12.5" Foreground="#FDA4AF"/>
              <CheckBox x:Name="ChkRemoveData" Content="Remover tamb&#233;m licen&#231;a e mapas locais (data/)" Foreground="#94A3B8" FontSize="11" Margin="0,4,0,0"/>
            </StackPanel>
            <Button x:Name="BtnUninstall" Grid.Column="1" Style="{StaticResource DangerBtn}" Content="Desinstalar" Padding="14,8" VerticalAlignment="Center"/>
          </Grid>
        </Border>
      </StackPanel>

      <!-- Status e Progresso -->
      <StackPanel Grid.Row="2" Margin="0,12,0,12">
        <Grid Margin="0,0,0,6">
          <Grid.ColumnDefinitions>
            <ColumnDefinition Width="*"/>
            <ColumnDefinition Width="Auto"/>
          </Grid.ColumnDefinitions>
          <TextBlock x:Name="StatusText" Grid.Column="0" Text="Pronto." FontFamily="Segoe UI" FontSize="11.5" Foreground="#CBD5E1" TextTrimming="CharacterEllipsis" Margin="0,0,10,0"/>
          <TextBlock x:Name="ProgressMeta" Grid.Column="1" Text="" FontFamily="Segoe UI" FontSize="11.5" FontWeight="SemiBold" Foreground="#93C5FD"/>
        </Grid>
        <Grid Height="8">
          <Border x:Name="TrackBar" Background="#1E293B" CornerRadius="4" BorderBrush="#334155" BorderThickness="1"/>
          <Border x:Name="FillBar" HorizontalAlignment="Left" Width="0" CornerRadius="4">
            <Border.Background>
              <LinearGradientBrush StartPoint="0,0" EndPoint="1,0">
                <GradientStop Color="#60A5FA" Offset="0.0"/>
                <GradientStop Color="#2563EB" Offset="1.0"/>
              </LinearGradientBrush>
            </Border.Background>
          </Border>
        </Grid>
      </StackPanel>

      <!-- Rodape -->
      <Grid Grid.Row="3">
        <Grid.ColumnDefinitions>
          <ColumnDefinition Width="*"/>
          <ColumnDefinition Width="Auto"/>
        </Grid.ColumnDefinitions>
        <Button x:Name="BtnLaunch" Grid.Column="0" Style="{StaticResource PrimaryBtn}" Content="Abrir WorkLine" Margin="0,0,8,0"/>
        <Button x:Name="BtnClose" Grid.Column="1" Style="{StaticResource ActionBtn}" Content="Fechar" Padding="18,10"/>
      </Grid>
    </Grid>
  </Border>
</Window>
'@

$win = [Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $xaml))
$win.Add_MouseLeftButtonDown({ try { $win.DragMove() } catch {} })

$logoImg        = $win.FindName('LogoImg')
$logoWrap       = $win.FindName('LogoWrap')
$titleText      = $win.FindName('TitleText')
$depsSummary    = $win.FindName('DepsSummary')
$txtUpdateSub   = $win.FindName('TxtUpdateSub')
$txtRollbackSub = $win.FindName('TxtRollbackSub')
$txtDepsSub     = $win.FindName('TxtDepsSub')
$statusText     = $win.FindName('StatusText')
$progressMeta   = $win.FindName('ProgressMeta')
$trackBar       = $win.FindName('TrackBar')
$fillBar        = $win.FindName('FillBar')
$chkRemoveData  = $win.FindName('ChkRemoveData')

$btnCheckUpdate = $win.FindName('BtnCheckUpdate')
$btnUpdateZip   = $win.FindName('BtnUpdateZip')
$btnRollback    = $win.FindName('BtnRollback')
$btnRepairDeps  = $win.FindName('BtnRepairDeps')
$btnUninstall   = $win.FindName('BtnUninstall')
$btnLaunch      = $win.FindName('BtnLaunch')
$btnClose       = $win.FindName('BtnClose')
$closeXBtn      = $win.FindName('CloseXBtn')
$firstPanel     = $win.FindName('FirstInstallPanel')
$maintPanel     = $win.FindName('MaintenancePanel')
$installList    = $win.FindName('InstallChecklist')
$script:stepRows = @{}
$script:stepState = @{}
$script:spinFrames = @((U '\u25d0'), (U '\u25d3'), (U '\u25d1'), (U '\u25d2'))
$script:spinIdx = 0

function Build-InstallChecklist([object]$St) {
    $installList.Children.Clear(); $script:stepRows.Clear(); $script:stepState.Clear()
    $bc = New-Object System.Windows.Media.BrushConverter
    $items = @(
        @{ k='node';      t='Node.js v22.14 (Runtime oficial)';              d='Motor local do servidor e processamento anal\u00edtico';          m='Node.js' }
        @{ k='backend';   t='M\u00f3dulos do Backend (bytenode e puppeteer)'; d='Execu\u00e7\u00e3o protegida e exporta\u00e7\u00e3o de PDF/HTML'; m='bytenode' }
        @{ k='python';    t='Python 3.12 Embeddable + pip';                   d='Ambiente desktop isolado para o aplicativo nativo';               m='Python' }
        @{ k='valhalla';  t='Motor de rotas offline (pyvalhalla)';            d='C\u00e1lculo local de deslocamentos e mapas sem internet';        m='pyvalhalla' }
        @{ k='webview';   t='Interface desktop nativa (pywebview)';           d='Janela pr\u00f3pria do WorkLine integrada ao Windows';            m='pywebview' }
        @{ k='shortcuts'; t='Atalhos do WorkLine';                            d='\u00cdcone na pasta raiz, \u00c1rea de Trabalho e Menu Iniciar';  m='__lnk__' }
    )
    foreach ($it in $items) {
        $row = New-Object System.Windows.Controls.DockPanel; $row.Margin = [System.Windows.Thickness]::new(0,3,0,3)
        $ico = New-Object System.Windows.Controls.TextBlock; $ico.Width = 22; $ico.FontSize = 13; $ico.FontWeight = 'Bold'; $ico.VerticalAlignment = 'Center'
        [System.Windows.Controls.DockPanel]::SetDock($ico, 'Left')
        $sp = New-Object System.Windows.Controls.StackPanel
        $tbT = New-Object System.Windows.Controls.TextBlock; $tbT.Text = (U $it.t); $tbT.FontSize = 12; $tbT.FontWeight = 'SemiBold'
        $tbD = New-Object System.Windows.Controls.TextBlock; $tbD.Text = (U $it.d); $tbD.FontSize = 10.5; $tbD.Foreground = $bc.ConvertFromString('#94A3B8')
        [void]$sp.Children.Add($tbT); [void]$sp.Children.Add($tbD); [void]$row.Children.Add($ico); [void]$row.Children.Add($sp)
        [void]$installList.Children.Add($row)
        $script:stepRows[$it.k] = @{ Ico = $ico; Title = $tbT }
        $done = if ($it.m -eq '__lnk__') { (Test-Path (Join-Path $rootDir 'WorkLine.lnk')) }
                elseif ($it.k -eq 'backend') { (-not ($St.MissingDeps -contains 'bytenode')) -and (-not ($St.MissingDeps -contains 'puppeteer')) }
                else { -not ($St.MissingDeps -contains $it.m) }
        Set-InstallStep $it.k $(if ($done) { 'done' } else { 'pending' })
    }
}

function Set-InstallStep([string]$Key, [string]$State) {
    if (-not $script:stepRows.ContainsKey($Key)) { return }
    $script:stepState[$Key] = $State
    $r = $script:stepRows[$Key]; $bc = New-Object System.Windows.Media.BrushConverter
    if ($State -eq 'done') {
        $r.Ico.Text = U '\u2713'; $r.Ico.Foreground = $bc.ConvertFromString('#22C55E'); $r.Title.Foreground = $bc.ConvertFromString('#E2E8F0')
    } elseif ($State -eq 'active') {
        $r.Ico.Text = $script:spinFrames[$script:spinIdx % $script:spinFrames.Count]; $r.Ico.Foreground = $bc.ConvertFromString('#60A5FA'); $r.Title.Foreground = $bc.ConvertFromString('#FFFFFF')
    } else {
        $r.Ico.Text = $script:spinFrames[0]; $r.Ico.Foreground = $bc.ConvertFromString('#64748B'); $r.Title.Foreground = $bc.ConvertFromString('#CBD5E1')
    }
}

function Advance-StepSpinners {
    $script:spinIdx++
    $frame = $script:spinFrames[$script:spinIdx % $script:spinFrames.Count]
    foreach ($k in @($script:stepState.Keys)) {
        if ($script:stepState[$k] -ne 'done') { $script:stepRows[$k].Ico.Text = $frame }
    }
}

$logoPath = Join-Path $appDir 'assets\workline-logo.png'
if (Test-Path $logoPath) {
    try {
        $msLogo = New-Object System.IO.MemoryStream(,[System.IO.File]::ReadAllBytes($logoPath))
        $bmp = New-Object System.Windows.Media.Imaging.BitmapImage
        $bmp.BeginInit(); $bmp.StreamSource = $msLogo
        $bmp.CacheOption = [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad; $bmp.EndInit()
        $bmp.Freeze(); $msLogo.Dispose()
        $logoImg.Source = $bmp
    } catch { $logoWrap.Visibility = 'Collapsed' }
} else { $logoWrap.Visibility = 'Collapsed' }

$icoPath = Join-Path $appDir 'assets\workline.ico'
if (Test-Path $icoPath) {
    try {
        $msIco = New-Object System.IO.MemoryStream(,[System.IO.File]::ReadAllBytes($icoPath))
        $icoFrame = [System.Windows.Media.Imaging.BitmapFrame]::Create($msIco, [System.Windows.Media.Imaging.BitmapCreateOptions]::None, [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad)
        $icoFrame.Freeze(); $msIco.Dispose()
        $win.Icon = $icoFrame
    } catch {}
}

function Pump-Ui {
    $win.Dispatcher.Invoke([Action]{}, [System.Windows.Threading.DispatcherPriority]::Background)
}

$script:opStartTime  = $null
$script:curPct       = 0.0
$script:stageMaxPct  = 0.0
$script:lastTickTime = [DateTime]::MinValue

function Format-Eta([int]$Pct) {
    if ($Pct -le 0) { return '' }
    if ($Pct -ge 100) { return '100%' }
    if ($null -eq $script:opStartTime -or $Pct -lt 4) { return "$Pct%" }
    $elapsed = ((Get-Date) - $script:opStartTime).TotalSeconds
    if ($elapsed -lt 1.0) { return "$Pct%" }
    $rem = [int][Math]::Ceiling(($elapsed / $Pct) * (100 - $Pct))
    $sep = U "\u00b7"
    if ($rem -le 5) { return "$Pct% $sep quase pronto" }
    if ($rem -lt 60) { return "$Pct% $sep ~${rem}s restantes" }
    $m = [int][Math]::Floor($rem / 60)
    $s = $rem % 60
    return "$Pct% $sep ~${m}m ${s}s restantes"
}

function Render-Bar([double]$Pct) {
    $intPct = [int][Math]::Round([Math]::Max(0, [Math]::Min(100, $Pct)))
    $progressMeta.Text = Format-Eta $intPct
    $w = if ($trackBar.ActualWidth -gt 0) { $trackBar.ActualWidth } else { 520 }
    $fillBar.Width = if ($Pct -le 0) { 0 } else { [Math]::Max(8, ($w * [Math]::Min(100.0, $Pct)) / 100.0) }
}

function Set-Progress([string]$Msg, [double]$Pct = 0, [double]$MaxPct = 0) {
    if ($Pct -le 0) {
        $script:opStartTime = $null
        $script:curPct = 0.0
        $script:stageMaxPct = 0.0
    } else {
        if ($null -eq $script:opStartTime) { $script:opStartTime = Get-Date }
        $script:curPct = [Math]::Max($script:curPct, $Pct)
        $script:stageMaxPct = if ($MaxPct -gt $Pct) { $MaxPct } else { $Pct }
    }
    $script:lastTickTime = Get-Date
    $statusText.Text = $Msg
    Advance-StepSpinners
    Render-Bar $script:curPct
    Pump-Ui
}

function Tick-Progress {
    $now = Get-Date
    if (($now - $script:lastTickTime).TotalMilliseconds -ge 200) {
        $script:lastTickTime = $now
        Advance-StepSpinners
        if ($script:stageMaxPct -gt $script:curPct) {
            $gap = $script:stageMaxPct - $script:curPct
            $step = [Math]::Max(0.14, $gap * 0.05)
            $script:curPct = [Math]::Min($script:stageMaxPct - 0.15, $script:curPct + $step)
            Render-Bar $script:curPct
        } elseif ($script:curPct -gt 0 -and $script:curPct -lt 100) {
            Render-Bar $script:curPct
        }
    }
    Pump-Ui
}

function Start-WorkLineAndWait {
    $pyw = Join-Path $rootDir 'runtime\python\pythonw.exe'
    $launcher = Join-Path $appDir 'launcher.pyc'
    Set-Progress (U "Iniciando o WorkLine... aguarde a janela abrir.") 98
    $proc = Start-Process -FilePath $pyw -ArgumentList "`"$launcher`"" -WorkingDirectory $rootDir -PassThru
    $deadline = (Get-Date).AddSeconds(22)
    while ((Get-Date) -lt $deadline) {
        Pump-Ui
        try {
            $proc.Refresh()
            if ($proc.HasExited) { break }
            if ($proc.MainWindowHandle -ne [IntPtr]::Zero) {
                Start-Sleep -Milliseconds 300
                break
            }
        } catch { break }
        Start-Sleep -Milliseconds 120
    }
    $win.Close()
}

function Set-Busy([bool]$Busy) {
    foreach ($b in @($btnCheckUpdate, $btnUpdateZip, $btnRepairDeps, $btnUninstall, $btnLaunch, $btnClose, $closeXBtn)) {
        $b.IsEnabled = -not $Busy
    }
    if ($Busy) { $btnRollback.IsEnabled = $false }
    Pump-Ui
}

function Refresh-State {
    $st = Get-WorkLineStatus -RootDir $rootDir
    $titleText.Text = "WorkLine Setup v$($st.Version)"
    $win.Title = "WorkLine Setup v$($st.Version)"
    if ($st.IsFirstSetup) {
        $firstPanel.Visibility = 'Visible'
        $maintPanel.Visibility = 'Collapsed'
        Build-InstallChecklist $st
        $depsSummary.Text = U "Primeira instala\u00e7\u00e3o detectada \u2014 pronto para instalar."
        $btnLaunch.Content = U "Instalar WorkLine"
    } else {
        $firstPanel.Visibility = 'Collapsed'
        $maintPanel.Visibility = 'Visible'
        $depsSummary.Text = U "WorkLine instalado \u2014 Modo Manuten\u00e7\u00e3o (todas as depend\u00eancias OK)."
        $txtDepsSub.Text  = U "Ambiente completo (Node, Python, pywebview, pyvalhalla, bytenode, puppeteer)"
        $btnLaunch.Content = U "Abrir WorkLine"
    }
    $btnRollback.IsEnabled = $st.HasRollback
    $txtRollbackSub.Text = if ($st.HasRollback) {
        U "Restaurar backup salvo (v$($st.PrevVersion)) preservando licen\u00e7a e dados"
    } else {
        U "Nenhum backup de vers\u00e3o anterior dispon\u00edvel"
    }
    if (-not $st.UpdateUrl) {
        $txtUpdateSub.Text = U "Sem URL remota no .env \u2014 use 'Via .ZIP' ou configure WORKLINE_UPDATE_URL"
    } else {
        $txtUpdateSub.Text = U "Verifica nova release oficial preservando licen\u00e7a, mapas e configura\u00e7\u00f5es"
    }
    return $st
}

$btnClose.Add_Click({ $win.Close() })
$closeXBtn.Add_Click({ $win.Close() })

$btnLaunch.Add_Click({
    $st = Get-WorkLineStatus -RootDir $rootDir
    Set-Busy $true
    $script:opStartTime = Get-Date
    if (-not $st.DepsOk) {
        try {
            Install-WorkLineDependencies -RootDir $rootDir -OnProgress { param($m, $p, $mx) Set-Progress $m $p $mx } -OnPump { Tick-Progress } -OnStep { param($k, $s) Set-InstallStep $k $s; Pump-Ui }
            Set-InstallStep 'shortcuts' 'active'
            Set-Progress (U "Criando atalhos do WorkLine na pasta raiz e \u00c1rea de Trabalho...") 95
            New-WorkLineShortcuts -RootDir $rootDir
            Set-InstallStep 'shortcuts' 'done'
        } catch {
            Write-SetupLog $rootDir "Erro na instalacao: $($_.Exception.Message)"
            Set-Progress (U "Falha na instala\u00e7\u00e3o.") 0
            [System.Windows.MessageBox]::Show(
                (U "N\u00e3o foi poss\u00edvel concluir a instala\u00e7\u00e3o.`n`nVerifique a conex\u00e3o com a internet e tente novamente. O log completo foi salvo em setup.log.`n`nDetalhes: $($_.Exception.Message)"),
                'WorkLine Setup', 'OK', 'Error'
            ) | Out-Null
            Set-Busy $false
            $null = Refresh-State
            return
        }
    } else {
        New-WorkLineShortcuts -RootDir $rootDir
    }
    Start-WorkLineAndWait
})

$btnRepairDeps.Add_Click({
    Set-Busy $true
    try {
        Install-WorkLineDependencies -RootDir $rootDir -OnProgress { param($m, $p, $mx) Set-Progress $m $p $mx } -OnPump { Tick-Progress }
        New-WorkLineShortcuts -RootDir $rootDir
        Set-Progress (U "Depend\u00eancias verificadas e prontas!") 100
    } catch {
        Set-Progress (U "Erro: $($_.Exception.Message)") 0
        [System.Windows.MessageBox]::Show($_.Exception.Message, 'WorkLine Setup', 'OK', 'Error') | Out-Null
    } finally {
        Set-Busy $false
        $null = Refresh-State
    }
})

$btnCheckUpdate.Add_Click({
    $st = Get-WorkLineStatus -RootDir $rootDir
    Set-Busy $true
    try {
        Set-Progress (U "Consultando servidor de releases...") 25
        $rel = Check-RemoteUpdate -UpdateUrl $st.UpdateUrl -CurrentVersion $st.Version
        if (-not $rel.IsNewer) {
            Set-Progress (U "Voc\u00ea j\u00e1 est\u00e1 na vers\u00e3o mais recente (v$($st.Version)).") 100
            [System.Windows.MessageBox]::Show(
                (U "O WorkLine j\u00e1 est\u00e1 atualizado na vers\u00e3o v$($st.Version)."),
                'WorkLine Setup', 'OK', 'Information'
            ) | Out-Null
            return
        }
        $ask = [System.Windows.MessageBox]::Show(
            (U "Nova vers\u00e3o dispon\u00edvel: v$($rel.Version) (atual: v$($st.Version)).`n`n$($rel.Notes)`n`nDeseja baixar e atualizar agora?"),
            (U "WorkLine \u2014 Nova Atualiza\u00e7\u00e3o"), 'YesNo', 'Question'
        )
        if ($ask -ne 'Yes') { Set-Progress (U "Atualiza\u00e7\u00e3o cancelada.") 0; return }
        if (-not $rel.DownloadUrl) { throw (U "Link do pacote ZIP n\u00e3o encontrado na release.") }

        $dlZip = Join-Path $rootDir ".update-v$($rel.Version).zip"
        try {
            Set-Progress (U "Baixando WorkLine v$($rel.Version)...") 30 80
            Download-RemoteFile -Url $rel.DownloadUrl -Dest $dlZip -OnDownloadProgress {
                param($dlPct, $mb)
                Set-Progress (U "Baixando WorkLine v$($rel.Version) ($mb)...") (30.0 + $dlPct * 0.50) 80.0
            }

            Set-Progress (U "Criando backup da vers\u00e3o atual e aplicando v$($rel.Version)...") 82 98
            Apply-UpdateFromZip -RootDir $rootDir -ZipPath $dlZip -ExpectedSha256 $rel.Sha256
        } finally {
            if (Test-Path $dlZip) { Remove-Item -Force $dlZip -ErrorAction SilentlyContinue }
        }

        Set-Progress (U "Atualizado com sucesso para v$($rel.Version)!") 100
        [System.Windows.MessageBox]::Show(
            (U "WorkLine atualizado para v$($rel.Version) com sucesso! Um backup da vers\u00e3o anterior foi salvo para rollback."),
            'WorkLine Setup', 'OK', 'Information'
        ) | Out-Null
    } catch {
        Set-Progress (U "Falha ao atualizar.") 0
        [System.Windows.MessageBox]::Show($_.Exception.Message, 'WorkLine Setup', 'OK', 'Error') | Out-Null
    } finally {
        Set-Busy $false
        $null = Refresh-State
    }
})

$btnUpdateZip.Add_Click({
    Add-Type -AssemblyName System.Windows.Forms
    $dlg = New-Object System.Windows.Forms.OpenFileDialog
    $dlg.Title = U "Selecionar pacote de atualiza\u00e7\u00e3o do WorkLine (.zip)"
    $dlg.Filter = 'Pacote WorkLine (*.zip)|*.zip'
    if ($dlg.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) { return }

    Set-Busy $true
    try {
        Set-Progress (U "Criando backup e aplicando pacote selecionado...") 60
        Apply-UpdateFromZip -RootDir $rootDir -ZipPath $dlg.FileName
        $st = Refresh-State
        Set-Progress (U "Atualiza\u00e7\u00e3o aplicada com sucesso (v$($st.Version))!") 100
        [System.Windows.MessageBox]::Show(
            (U "WorkLine atualizado para v$($st.Version)! A vers\u00e3o anterior foi salva em backup caso precise voltar."),
            'WorkLine Setup', 'OK', 'Information'
        ) | Out-Null
    } catch {
        Set-Progress (U "Falha ao aplicar ZIP.") 0
        [System.Windows.MessageBox]::Show($_.Exception.Message, 'WorkLine Setup', 'OK', 'Error') | Out-Null
    } finally {
        Set-Busy $false
        $null = Refresh-State
    }
})

$btnRollback.Add_Click({
    $st = Get-WorkLineStatus -RootDir $rootDir
    $ask = [System.Windows.MessageBox]::Show(
        (U "Deseja voltar o WorkLine da vers\u00e3o v$($st.Version) para v$($st.PrevVersion)?`n`nSua licen\u00e7a, mapas e configura\u00e7\u00f5es ser\u00e3o preservados."),
        'WorkLine Setup — Rollback', 'YesNo', 'Question'
    )
    if ($ask -ne 'Yes') { return }
    Set-Busy $true
    try {
        Set-Progress (U "Restaurando vers\u00e3o anterior v$($st.PrevVersion)...") 65
        Invoke-RollbackVersion -RootDir $rootDir
        $st2 = Refresh-State
        Set-Progress (U "Vers\u00e3o v$($st2.Version) restaurada com sucesso!") 100
        [System.Windows.MessageBox]::Show(
            (U "WorkLine restaurado para v$($st2.Version) com sucesso."),
            'WorkLine Setup', 'OK', 'Information'
        ) | Out-Null
    } catch {
        Set-Progress (U "Falha no rollback.") 0
        [System.Windows.MessageBox]::Show($_.Exception.Message, 'WorkLine Setup', 'OK', 'Error') | Out-Null
    } finally {
        Set-Busy $false
        $null = Refresh-State
    }
})

$btnUninstall.Add_Click({
    $removeData = [bool]$chkRemoveData.IsChecked
    $extraMsg = if ($removeData) { U "`nATEN\u00c7\u00c3O: a licen\u00e7a e os mapas locais (data/) tamb\u00e9m ser\u00e3o apagados." } else { U "`nSua licen\u00e7a e mapas em data/ ser\u00e3o preservados." }
    $ask = [System.Windows.MessageBox]::Show(
        (U "Tem certeza que deseja desinstalar o WorkLine deste computador?$extraMsg"),
        (U "WorkLine \u2014 Desinstalar"), 'YesNo', 'Warning'
    )
    if ($ask -ne 'Yes') { return }
    Set-Progress (U "Removendo atalhos e encerrando processos...") 80
    Invoke-UninstallWorkLine -RootDir $rootDir -RemoveData $removeData
    [System.Windows.MessageBox]::Show(
        (U "WorkLine desinstalado com sucesso."),
        'WorkLine Setup', 'OK', 'Information'
    ) | Out-Null
    $win.Close()
})

$win.Dispatcher.add_UnhandledException({ param($s, $e); Write-SetupLog $rootDir "Unhandled WPF: $($e.Exception)"; $e.Handled = $true })
$null = Refresh-State
[void]$win.ShowDialog()
