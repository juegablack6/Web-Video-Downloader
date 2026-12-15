"""Aplica las correcciones a Web Video Downloader.

Uso: copia este archivo junto a manifest.json y ejecuta:  python aplicar_cambios.py
Si algo no coincide, no modifica ningún archivo. Guarda respaldos .bak.
"""
import shutil
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
BG, POPUP, HOST = "background.js", "popup.js", "native-host/yt_dlp_host.py"
archivos = {}


def buscar(nombre, texto):
    if archivos[nombre].count(texto) != 1:
        sys.exit(f"No apliqué nada. En {nombre} no encontré una sola vez:\n{texto}")
    return archivos[nombre].index(texto)


def cambiar(nombre, viejo, nuevo):
    buscar(nombre, viejo)
    archivos[nombre] = archivos[nombre].replace(viejo, nuevo)


def antes(nombre, ancla, nuevo):
    cambiar(nombre, ancla, nuevo + ancla)


def despues(nombre, ancla, nuevo):
    cambiar(nombre, ancla, ancla + nuevo)


def cambiar_bloque(nombre, inicio, fin, nuevo):
    a, b = buscar(nombre, inicio), buscar(nombre, fin)
    texto = archivos[nombre]
    archivos[nombre] = texto[:a] + nuevo + texto[b:]


for n in (BG, POPUP, HOST):
    if not (RAIZ / n).exists():
        sys.exit(f"No existe {n}. Pon este script junto a manifest.json.")
    if (RAIZ / (n + ".bak")).exists():
        sys.exit(f"Ya existe {n}.bak: parece que ya ejecutaste el script.")
    archivos[n] = (RAIZ / n).read_text(encoding="utf-8-sig")

# ---------- background.js ----------
cambiar_bloque(BG, "chrome.webRequest.onBeforeRequest.addListener(", "function callNativeHost(", r'''const sinHash = (url) => url.split("#")[0];
const clavesDeTab = (key) => [key, `titles-${key}`, `page-${key}`];

async function reiniciarTab(key, pageUrl) {
  await removeStoredUrls(clavesDeTab(key));
  await setSessionValue(`page-${key}`, sinHash(pageUrl));
}

chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    if (details.tabId < 0) return;
    const key = String(details.tabId);

    if (details.type === "main_frame") {
      enqueueStorageWrite(key, () => reiniciarTab(key, details.url));
    }

    let pathname;
    try {
      pathname = new URL(details.url).pathname;
    } catch {
      return;
    }
    if (!videoPattern.test(pathname)) return;

    enqueueStorageWrite(key, async () => {
      const urls = new Set(await getStoredUrls(key));
      if (urls.has(details.url)) return;

      const titles = (await getSessionValue(`titles-${key}`)) || {};
      const tab = await chrome.tabs?.get?.(details.tabId);
      titles[details.url] = tab?.title || "";
      await setSessionValue(`titles-${key}`, titles);

      urls.add(details.url);
      await setStoredUrls(key, Array.from(urls).slice(-100));
    });
  },
  { urls: ["<all_urls>"] }
);

// Sitios que cambian de URL sin recargar
chrome.tabs.onUpdated?.addListener((tabId, { url }) => {
  if (!url) return;
  const key = String(tabId);
  enqueueStorageWrite(key, async () => {
    if ((await getSessionValue(`page-${key}`)) !== sinHash(url)) {
      await reiniciarTab(key, url);
    }
  });
});

chrome.tabs.onRemoved.addListener((tabId) => {
  const key = String(tabId);
  enqueueStorageWrite(key, () => removeStoredUrls(clavesDeTab(key)));
});

''')

antes(BG, '    if (type === "HLS") {', '    console.warn("Falló yt-dlp:", nativeResult.error);\n\n')

despues(BG, 'chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {\n', r'''  if (message?.type === "DOWNLOAD_PROGRESS") {
    const { type, requestId, ...progress } = message;
    updateDownloadJob(requestId, progress).catch(console.error);
    return;
  }

''')

# ---------- popup.js ----------
antes(POPUP, "function setProgress(", r'''let titulos = {};

async function capturarVideo(tabId) {
  const [{ result: r }] = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const video = [...document.querySelectorAll("video")].find((v) => {
        const b = v.getBoundingClientRect();
        return b.width > 50 && b.height > 50 && b.bottom > 0 && b.top < innerHeight;
      });
      if (!video) return null;
      const b = video.getBoundingClientRect();
      return { x: b.x, y: b.y, w: b.width, h: b.height, vw: innerWidth };
    }
  });
  if (!r) return "";

  const imagen = new Image();
  imagen.src = await chrome.tabs.captureVisibleTab({ format: "jpeg", quality: 80 });
  await imagen.decode();

  const escala = imagen.width / r.vw;
  const x = Math.max(0, r.x) * escala;
  const y = Math.max(0, r.y) * escala;
  const w = Math.min(imagen.width - x, (r.x + r.w) * escala - x);
  const h = Math.min(imagen.height - y, (r.y + r.h) * escala - y);
  if (w <= 0 || h <= 0) return "";

  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = Math.round(320 * h / w);
  canvas.getContext("2d").drawImage(imagen, x, y, w, h, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}

''')

antes(POPUP, '    const item = document.createElement("li");',
      '    const info = { ...pageInfo, title: titulos[video.url] || pageInfo.title };\n')
cambiar(POPUP, 'title.textContent = pageInfo.title || "Video";',
        'title.textContent = info.title || "Video";')
cambiar(POPUP, "createDownloadButton(video, pageInfo, progress, status, job)",
        "createDownloadButton(video, info, progress, status, job)")

cambiar_bloque(POPUP, "chrome.storage.session.get(String(tabId)", "getPageInfo(tabId).catch",
               r'''const k = String(tabId), t = `titles-${tabId}`;
      chrome.storage.session.get([k, t], (stored) => {
        const error = chrome.runtime.lastError;
        if (error) reject(new Error(error.message));
        else {
          titulos = stored[t] || {};
          resolve(stored[k] || []);
        }
      });
    }),
    ''')

cambiar(POPUP, "]).then(([urls, info, jobs]) => {", "]).then(async ([urls, info, jobs]) => {")
antes(POPUP, "renderVideos(videoUtils.groupDetectedUrls(urls), pageInfo, jobs);",
      r'''const captura = await capturarVideo(tabId).catch((e) => (console.warn(e), ""));
    if (captura) {
      pageInfo.thumbnail = captura;
      pageInfo.thumbnailIsFavicon = false;
    }
    ''')

# ---------- yt_dlp_host.py ----------
antes(HOST, '    return {"ok": True, "available": True, "message": "yt-dlp está listo."}',
      '    if not shutil.which("ffmpeg"):\n'
      '        return {"ok": True, "available": False, "message": "Falta FFmpeg en PATH."}\n')
cambiar(HOST, '"--recode-video",', '"--remux-video",')
despues(HOST, "            stdout=subprocess.PIPE,\n", "            stdin=subprocess.DEVNULL,\n")
antes(HOST, "        while True:\n            remaining", '        last_error = ""\n')
despues(HOST, "            if line is None:\n                break\n",
        '            if line.startswith("ERROR"):\n                last_error = line.strip()\n')
cambiar(HOST, 'raise RuntimeError(f"yt-dlp terminó con código {return_code}.")',
        'raise RuntimeError(last_error or f"yt-dlp terminó con código {return_code}.")')

# ---------- Guardar ----------
for nombre, texto in archivos.items():
    shutil.copy2(RAIZ / nombre, RAIZ / (nombre + ".bak"))
    (RAIZ / nombre).write_text(texto, encoding="utf-8")
    print("Actualizado:", nombre)
print("Listo. Recarga la extensión en chrome://extensions")