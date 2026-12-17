# Web Video Downloader

Extensión para navegadores Chromium (Chrome, Edge, Brave, Opera, Vivaldi) que detecta los videos de la página que visitas y te deja descargarlos.

El icono de la extensión se ve en gris cuando la pestaña no tiene videos y a color cuando detecta alguno. Al terminar una descarga aparece una notificación.

## Qué incluye según cómo la instales

| | Solo la extensión | Con el auxiliar nativo (Windows) |
|---|---|---|
| Detección de videos (MP4, WebM, FLV, HLS, DASH) | Sí | Sí |
| Descarga de archivos directos (MP4, WebM, FLV) | Sí, con el navegador | Sí |
| Descarga HLS | Sí, con un límite de 150 MiB y sin conversión a MP4 | Sin límite de tamaño y convertida a MP4 |
| Miniatura y vista previa animada al pasar el cursor | Básica | Generadas con FFmpeg |
| Elegir cualquier carpeta de destino | No (solo una subcarpeta dentro de Descargas) | Sí |

El auxiliar nativo usa [yt-dlp](https://github.com/yt-dlp/yt-dlp) y [FFmpeg](https://ffmpeg.org/). Si no lo instalas, la extensión funciona con las funciones limitadas de la columna izquierda.

## Instalar la extensión

1. Descarga el repositorio como ZIP desde GitHub y extrae la carpeta.
2. Abre la página de extensiones de tu navegador:
   * Chrome: `chrome://extensions`
   * Edge: `edge://extensions`
   * Brave: `brave://extensions`
   * Opera: `opera://extensions`
3. Activa el **Modo de desarrollador**.
4. Selecciona **Cargar descomprimida** y elige la carpeta que contiene `manifest.json`.

## Instalar el auxiliar nativo (solo Windows)

Requiere Windows 10 u 11. Si te falta Python, yt-dlp o FFmpeg, el instalador los descarga con `winget`.

1. Carga la extensión como se explica arriba y copia su **ID** desde la página de extensiones. Este ID es distinto en cada equipo.
2. Haz doble clic en `INSTALADOR.bat` y pega el ID cuando te lo pida.
3. Recarga la extensión en la página de extensiones.
4. Abre el popup de la extensión: arriba a la derecha debe decir **"yt-dlp listo"**.

Si no usas Chrome, Opera ni Vivaldi (que funcionan con la opción predeterminada), indica tu navegador desde PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File .\native-host\install-host.ps1 -ExtensionId "TU_ID" -Browser Edge
```

Opciones de `-Browser`: `Chrome` (predeterminada, también para Opera y Vivaldi), `Edge`, `Brave` o `Todos`.

### Actualizar o quitar

* **Si actualizas los archivos de `native-host`**, vuelve a ejecutar el instalador: copia el auxiliar a otra carpeta y no se entera de los cambios por sí solo.
* **Para actualizar yt-dlp**: `winget upgrade yt-dlp.yt-dlp`.
* **Para quitar el auxiliar**: `powershell -ExecutionPolicy Bypass -File .\native-host\install-host.ps1 -Uninstall`. No desinstala Python, yt-dlp ni FFmpeg.

### Si algo no funciona

* Si el popup dice **"Modo navegador"**, pasa el cursor sobre el texto para ver el motivo. Suele ser que falta yt-dlp o FFmpeg, o que el auxiliar no está registrado para tu navegador.
* Si un video no baja, abre la página de extensiones, entra a **service worker** en esta extensión y revisa la consola.

## Ajustes

En la página de opciones (icono de engranaje en el popup) puedes elegir:

* Una subcarpeta dentro de Descargas.
* Cualquier carpeta de tu equipo (requiere el auxiliar nativo).

## Sitios bloqueados

La extensión no detecta ni descarga videos de una lista de plataformas de paga o con protección (por ejemplo YouTube, Netflix, Disney+, Prime Video, Max, Crunchyroll, Twitch y Spotify), ni de URL que mencionen sistemas DRM como Widevine, PlayReady o FairPlay. Por ahora este filtro vive en la extensión; se planea aplicarlo también en el auxiliar nativo.

## Estado del proyecto

En desarrollo activo. Funcional para uso diario; probado en Opera GX. Debería funcionar en otros navegadores Chromium, pero no se ha probado en todos.

Pendiente: selección de calidad, renombrado previo, cancelación de descargas y filtro de sitios en el auxiliar nativo.

## Aviso legal

* **Uso personal y educativo:** este software se publica con fines educativos y de uso personal. Cada persona es responsable de respetar los derechos de autor y los términos de servicio de cada sitio.
* **Restricciones incluidas:** la extensión bloquea una lista de plataformas conocidas y las URL que mencionan sistemas DRM. No intenta saltar ninguna protección.
* **Sobre las modificaciones:** el proyecto usa licencia MIT. Se pide, por favor, no quitar las restricciones de la versión oficial.
* **Sin afiliación:** este proyecto no está afiliado a ninguna plataforma de video ni a otras extensiones similares.

## Licencia

[MIT](LICENSE)