param(
    [Parameter(Mandatory = $true)]
    [string]$ExtensionId,
    [ValidateSet("Chrome", "Edge")]
    [string]$Browser = "Chrome"
)

$ErrorActionPreference = "Stop"

if ($ExtensionId -notmatch "^[a-p]{32}$") {
    throw "El ID debe tener 32 letras entre a y p, como aparece en la página de extensiones."
}

$python = Get-Command python.exe -ErrorAction SilentlyContinue
if (-not $python) {
    throw "No se encontró python.exe. Instala Python y vuelve a intentarlo."
}

$installDirectory = Join-Path $env:LOCALAPPDATA "WVD\NativeHost"
New-Item -ItemType Directory -Path $installDirectory -Force | Out-Null
$hostScript = Join-Path $installDirectory "yt_dlp_host.py"
Copy-Item -LiteralPath (Join-Path $PSScriptRoot "yt_dlp_host.py") -Destination $hostScript -Force

# El navegador no admite "args" en el manifiesto: se usa un .bat que lanza Python.
$launcher = Join-Path $installDirectory "yt_dlp_host.bat"
$launcherText = "@echo off`r`n`"$($python.Source)`" -u `"%~dp0yt_dlp_host.py`" %*`r`n"
Set-Content -LiteralPath $launcher -Value $launcherText -Encoding Oem -NoNewline

$manifest = @{
    name = "com.wvd.ytdlp"
    description = "Auxiliar local para yt-dlp de Web Video Downloader"
    path = $launcher
    type = "stdio"
    allowed_origins = @("chrome-extension://$ExtensionId/")
}
$manifestPath = Join-Path $installDirectory "com.wvd.ytdlp.json"
$utf8WithoutBom = New-Object System.Text.UTF8Encoding $false
[System.IO.File]::WriteAllText($manifestPath, ($manifest | ConvertTo-Json -Depth 4), $utf8WithoutBom)

$browserKey = if ($Browser -eq "Edge") {
    "HKCU:\Software\Microsoft\Edge\NativeMessagingHosts\com.wvd.ytdlp"
} else {
    "HKCU:\Software\Google\Chrome\NativeMessagingHosts\com.wvd.ytdlp"
}
New-Item -Path $browserKey -Force | Out-Null
Set-Item -Path $browserKey -Value $manifestPath

Write-Output "Auxiliar instalado para $Browser. yt-dlp y FFmpeg deben estar disponibles en PATH."