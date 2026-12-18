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


Web Video Downloader

A Chromium browser extension (Chrome, Edge, Brave, Opera, Vivaldi) that detects videos on the page you visit and lets you download them.
The extension icon appears gray when the tab has no videos and turns colored when one is detected. A notification appears once a download finishes.

What's included depending on your setup


	Extension only	With native host (Windows)
Video detection (MP4, WebM, FLV, HLS, DASH)	Yes	Yes
Direct file downloads (MP4, WebM, FLV)	Yes, via the browser	Yes
HLS downloads	Yes, up to a 150 MiB limit and without MP4 conversion	No size limit and converted to MP4
Thumbnail and animated hover preview	Basic	Generated with FFmpeg
Choose any destination folder	No (only a subfolder inside Downloads)	Yes

The native host uses yt-dlp and FFmpeg. If you don't install it, the extension works with the limited features in the left column. [1] (https://github.com/yt-dlp/yt-dlp)

Installing the extension

1. Download the repository as a ZIP from GitHub and extract the folder.
2. Open your browser's extensions page:
	• Chrome: chrome://extensions
	• Edge: edge://extensions
	• Brave: brave://extensions
	• Opera: opera://extensions
3. Enable Developer mode.
4. Click Load unpacked and select the folder containing manifest.json.

Installing the native host (Windows only)

Requires Windows 10 or 11. If Python, yt-dlp, or FFmpeg are missing, the installer will download them using winget.
1. Load the extension as explained above and copy its ID from the extensions page. This ID is unique on each computer.
2. Double-click INSTALADOR.bat and paste the ID when prompted.
3. Reload the extension on the extensions page.
4. Open the extension popup: the top right should say "yt-dlp listo" (Note: keep this exact text if your UI is in Spanish, or update it if you translate the UI).
If you don't use Chrome, Opera, or Vivaldi (which work with the default option), specify your browser from PowerShell:
powershell
powershell -ExecutionPolicy Bypass -File .\native-host\install-host.ps1 -ExtensionId "YOUR_ID" -Browser Edge
Usa el código con precaución.
-Browser options: Chrome (default, also for Opera and Vivaldi), Edge, Brave, or Todos.

Updating or uninstalling

• If you update the files inside native-host, run the installer again: it copies the host to another folder and won't pick up changes automatically.
• To update yt-dlp: winget upgrade yt-dlp.yt-dlp.
• To remove the native host: powershell -ExecutionPolicy Bypass -File .\native-host\install-host.ps1 -Uninstall. This does not uninstall Python, yt-dlp, or FFmpeg.

Troubleshooting

• If the popup says "Modo navegador", hover over the text to see the reason. Usually, it means yt-dlp or FFmpeg is missing, or the host isn't registered for your browser.
• If a video fails to download, open the extensions page, click on service worker inside this extension, and check the console.

Settings

On the options page (gear icon in the popup) you can choose:
• A subfolder inside Downloads.
• Any folder on your computer (requires the native host).

Blocked sites

The extension does not detect or download videos from a list of paid or protected platforms (such as YouTube, Netflix, Disney+, Prime Video, Max, Crunchyroll, Twitch, and Spotify), nor from URLs mentioning DRM systems like Widevine, PlayReady, or FairPlay. For now, this filter lives in the extension; it is planned to be enforced in the native host as well.

Project status

Under active development. Functional for daily use; tested on Opera GX. It should work on other Chromium browsers, though it hasn't been tested on all of them.
Pending: quality selection, pre-download renaming, download cancellation, and site filtering in the native host.

Legal notice

• Personal and educational use: this software is published for educational purposes and personal use. Each user is responsible for respecting copyrights and the terms of service of each website.
• Built-in restrictions: the extension blocks a list of well-known platforms and URLs mentioning DRM systems. It does not attempt to bypass any protection.
• Regarding modifications: the project uses the MIT license. Please do not remove the built-in restrictions from the official version.
• No affiliation: this project is not affiliated with any video platform or other similar extensions.

License

MIT
