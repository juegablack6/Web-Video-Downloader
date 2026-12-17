@echo off
chcp 65001 >nul
echo Instalador de Web Video Downloader
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0native-host\install-host.ps1" %*
echo.
pause