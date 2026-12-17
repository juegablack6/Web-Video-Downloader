<#
Instalador del auxiliar nativo de Web Video Downloader.
Instala Python, yt-dlp y FFmpeg si faltan (con winget) y registra el auxiliar en el navegador.

Uso:  .\install-host.ps1                 (pide el ID de la extensión)
      .\install-host.ps1 -ExtensionId abcdefghijklmnopabcdefghijklmnop
      .\install-host.ps1 -Browser Edge   (Chrome, Edge, Brave o Todos; Opera y Vivaldi usan Chrome)
      .\install-host.ps1 -Uninstall      (quita el auxiliar; no desinstala Python, yt-dlp ni FFmpeg)
#>
param(
    [string]$ExtensionId,
    [ValidateSet("Chrome", "Edge", "Brave", "Todos")]
    [string]$Browser = "Chrome",
    [switch]$Uninstall,
    [switch]$SkipDependencies
)

$ErrorActionPreference = "Stop"
$hostName = "com.wvd.ytdlp"
$installDirectory = Join-Path $env:LOCALAPPDATA "WVD\NativeHost"
$browserKeys = [ordered]@{
    Chrome = "HKCU:\Software\Google\Chrome\NativeMessagingHosts\$hostName"
    Edge   = "HKCU:\Software\Microsoft\Edge\NativeMessagingHosts\$hostName"
    Brave  = "HKCU:\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\$hostName"
}
$selected = if ($Browser -eq "Todos") { @($browserKeys.Keys) } else { @($Browser) }

if ($Uninstall) {
    foreach ($name in $browserKeys.Keys) {
        Remove-Item -Path $browserKeys[$name] -ErrorAction SilentlyContinue
    }
    Remove-Item -LiteralPath $installDirectory -Recurse -Force -ErrorAction SilentlyContinue
    Write-Output "Auxiliar desinstalado."
    return
}

function Update-SessionPath {
    $machine = [Environment]::GetEnvironmentVariable("Path", "Machine")
    $user = [Environment]::GetEnvironmentVariable("Path", "User")
    $env:Path = "$machine;$user"
}

function Find-Python {
    foreach ($command in @(Get-Command python.exe -All -ErrorAction SilentlyContinue)) {
        try {
            $version = & $command.Source --version 2>&1
            if ($LASTEXITCODE -eq 0 -and "$version" -match "Python 3") { return $command.Source }
        } catch { }
    }
    return $null
}

function Install-WithWinget($id, $label) {
    if (-not (Get-Command winget.exe -ErrorAction SilentlyContinue)) {
        throw "Falta $label y no se encontró winget. Instálalo manualmente y vuelve a ejecutar este instalador."
    }
    Write-Output "Instalando $label..."
    winget install --id $id -e --silent --accept-package-agreements --accept-source-agreements
    Update-SessionPath
}

if (-not $SkipDependencies) {
    if (-not (Find-Python)) { Install-WithWinget "Python.Python.3.12" "Python" }
    if (-not (Get-Command yt-dlp.exe -ErrorAction SilentlyContinue)) { Install-WithWinget "yt-dlp.yt-dlp" "yt-dlp" }
    if (-not (Get-Command ffmpeg.exe -ErrorAction SilentlyContinue)) { Install-WithWinget "Gyan.FFmpeg" "FFmpeg" }
}

$pythonPath = Find-Python
if (-not $pythonPath) { throw "No se pudo encontrar Python 3. Instálalo desde python.org y vuelve a intentarlo." }
foreach ($required in @("yt-dlp.exe", "ffmpeg.exe")) {
    if (-not (Get-Command $required -ErrorAction SilentlyContinue)) {
        throw "No se encontró $required. Instálalo manualmente y vuelve a ejecutar este instalador."
    }
}

if (-not $ExtensionId) {
    $ExtensionId = (Read-Host "Pega el ID de la extensión (32 letras, se ve en la página de extensiones)").Trim()
}
if ($ExtensionId -notmatch "^[a-p]{32}$") {
    throw "El ID debe tener 32 letras entre a y p, como aparece en la página de extensiones."
}

New-Item -ItemType Directory -Path $installDirectory -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $PSScriptRoot "yt_dlp_host.py") -Destination (Join-Path $installDirectory "yt_dlp_host.py") -Force

# El navegador no admite argumentos en el manifiesto, así que se usa un .bat.
# Además fija la ruta de yt-dlp y FFmpeg, para que funcione sin reiniciar el navegador.
$toolFolders = @("yt-dlp.exe", "ffmpeg.exe") | ForEach-Object { Split-Path (Get-Command $_).Source } | Select-Object -Unique
$extraPath = ($toolFolders -join ";").Replace("%", "%%")
$launcherText = "@echo off`r`nset `"PATH=$extraPath;%PATH%`"`r`n`"$($pythonPath.Replace('%', '%%'))`" -u `"%~dp0yt_dlp_host.py`" %*`r`n"
$launcher = Join-Path $installDirectory "yt_dlp_host.bat"
Set-Content -LiteralPath $launcher -Value $launcherText -Encoding Oem -NoNewline

$manifest = @{
    name = $hostName
    description = "Auxiliar local para yt-dlp de Web Video Downloader"
    path = $launcher
    type = "stdio"
    allowed_origins = @("chrome-extension://$ExtensionId/")
}
$manifestPath = Join-Path $installDirectory "$hostName.json"
$utf8WithoutBom = New-Object System.Text.UTF8Encoding $false
[System.IO.File]::WriteAllText($manifestPath, ($manifest | ConvertTo-Json -Depth 4), $utf8WithoutBom)

foreach ($name in $selected) {
    New-Item -Path $browserKeys[$name] -Force | Out-Null
    Set-Item -Path $browserKeys[$name] -Value $manifestPath
}

Write-Output ""
Write-Output "Listo. Auxiliar instalado para: $($selected -join ', ')."
Write-Output "Recarga la extensión en la página de extensiones del navegador."