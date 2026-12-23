param(
    [ValidateSet('Resumo', 'Completo')]
    [string]$Modo = 'Completo'
)

$ErrorActionPreference = 'SilentlyContinue'
$ProgressPreference = 'SilentlyContinue'
$utf8Encoding = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = $utf8Encoding
$OutputEncoding = $utf8Encoding

function Format-Size([double]$Bytes) {
    if ($Bytes -lt 1KB) { return ('{0:N0} bytes' -f $Bytes) }
    if ($Bytes -lt 1MB) { return ('{0:N2} KB' -f ($Bytes / 1KB)) }
    if ($Bytes -lt 1GB) { return ('{0:N2} MB' -f ($Bytes / 1MB)) }
    if ($Bytes -lt 1TB) { return ('{0:N2} GB' -f ($Bytes / 1GB)) }
    return ('{0:N2} TB' -f ($Bytes / 1TB))
}

function Write-Field([string]$Label, [object]$Value) {
    if ($null -eq $Value -or [string]::IsNullOrWhiteSpace([string]$Value)) {
        $Value = 'Nao informado'
    }
    Write-Host ('  {0,-22} {1}' -f ($Label + ':'), $Value)
}

function Get-CimList([string]$ClassName, [string]$Filter) {
    try {
        if ($Filter) {
            return @(Get-CimInstance -ClassName $ClassName -Filter $Filter -ErrorAction Stop)
        }
        return @(Get-CimInstance -ClassName $ClassName -ErrorAction Stop)
    } catch {
        return @()
    }
}

function Write-Section([string]$Title) {
    Write-Host ''
    Write-Host ('  ' + $Title.ToUpperInvariant()) -ForegroundColor Cyan
    Write-Host ('  ' + ('-' * $Title.Length)) -ForegroundColor DarkCyan
}

$computer = (Get-CimList 'Win32_ComputerSystem' '') | Select-Object -First 1
$operatingSystem = (Get-CimList 'Win32_OperatingSystem' '') | Select-Object -First 1
$processor = (Get-CimList 'Win32_Processor' '') | Select-Object -First 1
$baseBoard = (Get-CimList 'Win32_BaseBoard' '') | Select-Object -First 1
$bios = (Get-CimList 'Win32_BIOS' '') | Select-Object -First 1
$videoControllers = Get-CimList 'Win32_VideoController' ''
$memoryModules = Get-CimList 'Win32_PhysicalMemory' ''
$physicalDrives = Get-CimList 'Win32_DiskDrive' ''
$logicalDrives = Get-CimList 'Win32_LogicalDisk' 'DriveType=3'
$networkAdapters = Get-CimList 'Win32_NetworkAdapter' 'PhysicalAdapter=True'
$printers = Get-CimList 'Win32_Printer' ''
$services = Get-CimList 'Win32_Service' ''
$startupItems = Get-CimList 'Win32_StartupCommand' ''
$battery = (Get-CimList 'Win32_Battery' '') | Select-Object -First 1
$soundDevices = Get-CimList 'Win32_SoundDevice' ''
$usbControllers = Get-CimList 'Win32_USBController' ''
$hotfixes = Get-CimList 'Win32_QuickFixEngineering' ''
$enclosures = Get-CimList 'Win32_SystemEnclosure' ''
$pageFile = Get-CimList 'Win32_PageFileUsage' ''
$storageDevices = @()
try { $storageDevices = @(Get-PhysicalDisk -ErrorAction Stop) } catch { }

if ($Modo -eq 'Resumo') {
    Write-Host ''
    Write-Host '  ESPECIFICACOES PRINCIPAIS DO COMPUTADOR' -ForegroundColor Cyan
    Write-Host '  ========================================'
    Write-Host ('  Coletado em: {0}' -f (Get-Date -Format 'dd/MM/yyyy HH:mm:ss'))
    Write-Section 'Computador e Windows'
    Write-Field 'Computador' $env:COMPUTERNAME
    Write-Field 'Fabricante e modelo' ('{0} {1}' -f $computer.Manufacturer, $computer.Model)
    Write-Field 'Windows' ('{0} - versao {1}, build {2}' -f $operatingSystem.Caption, $operatingSystem.Version, $operatingSystem.BuildNumber)
    Write-Field 'Arquitetura' $operatingSystem.OSArchitecture
    Write-Section 'Processador'
    Write-Field 'Modelo' $processor.Name
    Write-Field 'Nucleos / processadores logicos' ('{0} / {1}' -f $processor.NumberOfCores, $processor.NumberOfLogicalProcessors)
    if ($processor.MaxClockSpeed) { Write-Field 'Frequencia maxima' ('{0:N0} MHz' -f $processor.MaxClockSpeed) }
    Write-Section 'Placa-mae e memoria'
    Write-Field 'Placa-mae' ('{0} {1}' -f $baseBoard.Manufacturer, $baseBoard.Product)
    Write-Field 'Memoria RAM total' (Format-Size ([double](($memoryModules | Measure-Object -Property Capacity -Sum).Sum)))
    Write-Field 'Modulos de memoria' $memoryModules.Count
    Write-Section 'Video e armazenamento'
    foreach ($gpu in $videoControllers) { Write-Field 'Placa de video' $gpu.Name }
    foreach ($drive in $physicalDrives) { Write-Field 'Unidade' ('{0} - {1}' -f $drive.Model, (Format-Size ([double]$drive.Size))) }
    foreach ($drive in $logicalDrives) { Write-Field ('Espaco livre em {0}' -f $drive.DeviceID) (Format-Size ([double]$drive.FreeSpace)) }
    Write-Host ''
    Write-Host '  Fim do resumo.' -ForegroundColor Green
    exit 0
}

Write-Host ''
Write-Host '  ESPECIFICACOES DO COMPUTADOR' -ForegroundColor Cyan
Write-Host '  ============================'
Write-Host ('  Coletado em: {0}' -f (Get-Date -Format 'dd/MM/yyyy HH:mm:ss'))

Write-Section 'Computador e Windows'
Write-Field 'Nome do computador' $env:COMPUTERNAME
Write-Field 'Fabricante' $computer.Manufacturer
Write-Field 'Modelo' $computer.Model
if ($operatingSystem) {
    $windowsVersion = '{0} (versao {1}, build {2})' -f $operatingSystem.Caption, $operatingSystem.Version, $operatingSystem.BuildNumber
    Write-Field 'Sistema operacional' $windowsVersion
    Write-Field 'Arquitetura' $operatingSystem.OSArchitecture
    Write-Field 'Ultima inicializacao' $operatingSystem.LastBootUpTime
    Write-Field 'Diretorio Windows' $operatingSystem.WindowsDirectory
    Write-Field 'Diretorio do sistema' $operatingSystem.SystemDirectory
    try { Write-Field 'Instalado em' ([Management.ManagementDateTimeConverter]::ToDateTime($operatingSystem.InstallDate).ToString('dd/MM/yyyy')) } catch { }
}

Write-Section 'Processador'
if ($processor) {
    Write-Field 'Modelo' ($processor.Name.Trim())
    Write-Field 'Nucleos' $processor.NumberOfCores
    Write-Field 'Processadores logicos' $processor.NumberOfLogicalProcessors
    Write-Field 'Identificador' $processor.ProcessorId
    Write-Field 'Soquete' $processor.SocketDesignation
    Write-Field 'Estado' $processor.Status
    if ($processor.MaxClockSpeed) { Write-Field 'Frequencia maxima' ('{0:N0} MHz' -f $processor.MaxClockSpeed) }
} else {
    Write-Field 'Processador' 'Nao foi possivel consultar'
}

Write-Section 'Memoria RAM'
if ($memoryModules.Count -gt 0) {
    $totalMemoryBytes = [double](($memoryModules | Measure-Object -Property Capacity -Sum).Sum)
    Write-Field 'Memoria instalada' (Format-Size $totalMemoryBytes)
    Write-Field 'Modulos detectados' $memoryModules.Count
    $moduleIndex = 0
    foreach ($module in $memoryModules) {
        $moduleIndex++
        $moduleSize = Format-Size ([double]$module.Capacity)
        $moduleSpeed = if ($module.ConfiguredClockSpeed) { $module.ConfiguredClockSpeed } else { $module.Speed }
        $moduleDetails = $moduleSize
        if ($moduleSpeed) { $moduleDetails += (' a {0:N0} MHz' -f $moduleSpeed) }
        if ($module.Manufacturer) { $moduleDetails += (' - ' + $module.Manufacturer.Trim()) }
        Write-Field ('Modulo {0}' -f $moduleIndex) $moduleDetails
    }
} else {
    Write-Field 'Memoria RAM' 'Nao foi possivel consultar'
}

Write-Section 'Placa de video'
if ($videoControllers.Count -gt 0) {
    $gpuIndex = 0
    foreach ($gpu in $videoControllers) {
        $gpuIndex++
        Write-Field ('Adaptador {0}' -f $gpuIndex) $gpu.Name
        if ($gpu.AdapterRAM -gt 0) { Write-Field 'Memoria de video' (Format-Size ([double]$gpu.AdapterRAM)) }
        if ($gpu.DriverVersion) { Write-Field 'Driver' $gpu.DriverVersion }
        if ($gpu.CurrentHorizontalResolution -and $gpu.CurrentVerticalResolution) {
            Write-Field 'Resolucao atual' ('{0} x {1}' -f $gpu.CurrentHorizontalResolution, $gpu.CurrentVerticalResolution)
        }
    }
} else {
    Write-Field 'Placa de video' 'Nao foi possivel consultar'
}

Write-Section 'Placa-mae e BIOS'
Write-Field 'Fabricante da placa' $baseBoard.Manufacturer
Write-Field 'Modelo da placa' $baseBoard.Product
Write-Field 'Versao da BIOS' $bios.SMBIOSBIOSVersion
Write-Field 'Data da BIOS' $bios.ReleaseDate
Write-Field 'Numero de serie' $baseBoard.SerialNumber
Write-Field 'Fabricante do BIOS' $bios.Manufacturer
Write-Field 'Versao SMBIOS' ('{0}.{1}' -f $bios.SMBIOSMajorVersion, $bios.SMBIOSMinorVersion)
Write-Field 'Tipo de gabinete' (($enclosures.ChassisTypes | ForEach-Object { $_ }) -join ', ')

Write-Section 'Armazenamento'
if ($physicalDrives.Count -gt 0) {
    $diskIndex = 0
    foreach ($drive in $physicalDrives) {
        $diskIndex++
        Write-Field ('Unidade fisica {0}' -f $diskIndex) ('{0} - {1}' -f $drive.Model, (Format-Size ([double]$drive.Size)))
        if ($drive.InterfaceType) { Write-Field 'Interface' $drive.InterfaceType }
    }
} else {
    Write-Field 'Unidades fisicas' 'Nao foi possivel consultar'
}
if ($storageDevices.Count -gt 0) {
    foreach ($device in $storageDevices) {
        $mediaDetails = $device.MediaType
        if ($device.HealthStatus) { $mediaDetails += (' - saude: ' + $device.HealthStatus) }
        Write-Field ('Tipo de midia: {0}' -f $device.FriendlyName) $mediaDetails
    }
}
foreach ($drive in $logicalDrives) {
    $usedBytes = [double]$drive.Size - [double]$drive.FreeSpace
    Write-Field ('Volume {0}' -f $drive.DeviceID) ('{0} usados de {1}; {2} livres' -f (Format-Size $usedBytes), (Format-Size ([double]$drive.Size)), (Format-Size ([double]$drive.FreeSpace)))
}

Write-Section 'Adaptadores de rede'
$visibleAdapters = @($networkAdapters | Where-Object { $_.Name -and $_.Name -notmatch 'Miniport|WAN' })
if ($visibleAdapters.Count -gt 0) {
    foreach ($adapter in $visibleAdapters) {
        $state = if ($adapter.NetEnabled) { 'Ativo' } else { 'Desconectado ou desativado' }
        $speed = if ($adapter.Speed -gt 0) { ' - {0:N0} Mbps' -f ($adapter.Speed / 1000000) } else { '' }
        Write-Field $adapter.Name ($state + $speed)
    }
} else {
    Write-Field 'Adaptadores' 'Nao foi possivel consultar'
}

Write-Section 'Audio, USB e impressoras'
foreach ($device in $soundDevices) { Write-Field 'Dispositivo de audio' $device.Name }
Write-Field 'Controladores USB' $usbControllers.Count
foreach ($printer in $printers) { Write-Field ('Impressora: {0}' -f $printer.Name) $printer.Status }

Write-Section 'Servicos do Windows'
$runningServices = @($services | Where-Object State -eq 'Running')
$stoppedServices = @($services | Where-Object State -eq 'Stopped')
Write-Field 'Servicos em execucao' $runningServices.Count
Write-Field 'Servicos parados' $stoppedServices.Count
foreach ($service in ($runningServices | Select-Object -First 25)) { Write-Field $service.Name $service.DisplayName }

Write-Section 'Programas iniciados com o Windows'
if ($startupItems.Count -eq 0) { Write-Field 'Itens de inicializacao' 'Nenhum informado' }
foreach ($item in $startupItems) { Write-Field $item.Name $item.Command }

Write-Section 'Bateria e memoria virtual'
if ($battery) {
    Write-Field 'Estado da bateria' $battery.Status
    Write-Field 'Carga estimada (%)' $battery.EstimatedChargeRemaining
    Write-Field 'Tempo estimado (min)' $battery.EstimatedRunTime
} else { Write-Field 'Bateria' 'Nao detectada' }
foreach ($file in $pageFile) { Write-Field ('Arquivo de paginacao: {0}' -f $file.Name) ('{0} MB usados de {1} MB' -f $file.CurrentUsage, $file.AllocatedBaseSize) }

Write-Section 'Atualizacoes recentes'
foreach ($hotfix in ($hotfixes | Sort-Object InstalledOn -Descending | Select-Object -First 25)) {
    Write-Field $hotfix.HotFixID ('{0} - {1}' -f $hotfix.Description, $hotfix.InstalledOn)
}

Write-Host ''
Write-Host '  Fim das especificacoes.' -ForegroundColor Green
