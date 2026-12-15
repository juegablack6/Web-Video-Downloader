# Web-Downloader-Video

Extensión de Chromium para detectar videos en páginas y descargarlos. Incluye
descarga HLS en el navegador; la integración con `yt-dlp` es opcional.

## Instalar la extensión

1. Descarga el repositorio como ZIP desde GitHub y extrae la carpeta.
2. Abre `chrome://extensions` en Chrome o `edge://extensions` en Edge.
3. Activa el **Modo de desarrollador**.
4. Selecciona **Cargar descomprimida** y elige la carpeta que contiene
   `manifest.json`.

## Integración opcional con yt-dlp en Windows

La integración nativa requiere Python, `yt-dlp` y FFmpeg instalados y
disponibles en `PATH`.

1. Carga la extensión siguiendo los pasos anteriores y copia su ID desde la
   página de extensiones.
2. Abre PowerShell en la carpeta del repositorio y ejecuta:

   ```powershell
   .\native-host\install-host.ps1 -ExtensionId "ID_DE_LA_EXTENSION" -Browser Chrome
   ```

   Para Edge, cambia `Chrome` por `Edge`.
3. Reinicia el navegador. La descarga básica de HLS no requiere este host.
