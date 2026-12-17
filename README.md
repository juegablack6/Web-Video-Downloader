# Web Video Downloader

Extensión de Chromium para detectar videos en páginas y descargarlos. Incluye descarga HLS en el navegador; la integración con yt-dlp es opcional.

## Instalar la extensión

1. Descarga el repositorio como ZIP desde GitHub y extrae la carpeta.
2. Abre `chrome://extensions` en Chrome o `edge://extensions` en Edge.
3. Activa el **Modo de desarrollador**.
4. Selecciona **Cargar descomprimida** y elige la carpeta que contiene `manifest.json`.

## Integración opcional con yt-dlp en Windows

La integración nativa utiliza Python, yt-dlp y FFmpeg (el instalador los descarga automáticamente mediante `winget` si no los tienes).

1. Carga la extensión siguiendo los pasos anteriores y copia su ID desde la página de extensiones.
2. Haz doble clic en `INSTALADOR.bat` y pega el ID cuando te lo pida *(o ejecútalo en PowerShell pasando `-ExtensionId "TU_ID" -Browser Edge` si no usas Chrome)*.
3. Recarga la extensión en la página de extensiones del navegador. La descarga básica de HLS no requiere este host.

## Estado del proyecto

En desarrollo activo. Funcional para uso diario, aunque algunas funciones (selección de calidad, renombrado previo y cancelación de descargas) aún están en progreso.

## Aviso Legal y Condiciones de Uso

* **Uso personal y educativo:** Este software se publica únicamente con fines educativos y de uso personal. El usuario es el único responsable de respetar los derechos de autor y los Términos de Servicio de cada sitio web.
* **Restricciones incluidas:** La extensión bloquea intencionalmente sitios con protección DRM y plataformas con políticas estrictas.
* **Modificaciones por terceros:** Por favor, no modifiques el código para eliminar estas restricciones. Si decides alterar la extensión por tu cuenta, hazlo estrictamente para uso privado, no redistribuyas la versión modificada y ten en cuenta que el autor original queda completamente exento de cualquier responsabilidad legal o técnica derivada de dichas modificaciones.
