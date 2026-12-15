"""Miniaturas anticipadas y guardadas. Ejecutar después de miniaturas.py."""
import shutil
import sys
from pathlib import Path

raiz = Path(__file__).resolve().parent
BG, POPUP, HOST = "background.js", "popup.js", "native-host/yt_dlp_host.py"
a = {}
for n in (BG, POPUP, HOST):
    if not (raiz / n).exists():
        sys.exit(f"No existe {n}. Pon este script junto a manifest.json.")
    if (raiz / (n + ".antes-rapidas")).exists():
        sys.exit("Parece que ya ejecutaste este script.")
    a[n] = (raiz / n).read_text(encoding="utf-8-sig")


def cambiar(n, texto, nuevo):
    if a[n].count(texto) != 1:
        sys.exit(f"No apliqué nada. No coincide en {n}: {texto}")
    a[n] = a[n].replace(texto, nuevo)


# background.js: genera al detectar y guarda el resultado
ancla = "await setStoredUrls(key, Array.from(urls).slice(-100));"
cambiar(BG, ancla, ancla + '''
      if (urls.size <= 6) {
        getPreview(details.url, tab?.url, "image")
          .then(() => getPreview(details.url, tab?.url, "gif"))
          .catch(() => {});
      }''')

a[BG] += '''
const previewsPendientes = new Map();

function getPreview(url, pageUrl, want) {
  const key = `preview-${want}-${url}`;
  if (!previewsPendientes.has(key)) {
    const tarea = (async () => {
      const guardada = await getSessionValue(key);
      if (guardada) return guardada;
      const respuesta = await chrome.runtime.sendNativeMessage(downloadHost, {
        action: "preview", url, pageUrl, want, userAgent: navigator.userAgent
      });
      if (!respuesta?.ok) throw new Error(respuesta?.error || "Sin vista previa.");
      const viejas = Object.keys(await getSessionValue(null))
        .filter((k) => k.startsWith("preview-"));
      if (viejas.length >= 10) await chrome.storage.session.remove(viejas.slice(0, 2));
      await setSessionValue(key, respuesta.data).catch(console.warn);
      return respuesta.data;
    })().finally(() => previewsPendientes.delete(key));
    previewsPendientes.set(key, tarea);
  }
  return previewsPendientes.get(key);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "GET_PREVIEW") return;
  getPreview(message.url, message.pageUrl, message.want).then(
    (data) => sendResponse({ ok: true, data }),
    (error) => sendResponse({ ok: false, error: error.message })
  );
  return true;
});
'''

# popup.js: pide primero la imagen y después el GIF
inicio = a[POPUP].find("function cargarMiniaturas(pageInfo) {")
if inicio < 0:
    sys.exit("No apliqué nada: primero ejecuta miniaturas.py.")
a[POPUP] = a[POPUP][:inicio] + '''function cargarMiniaturas(pageInfo) {
  [...document.querySelectorAll("li.video-card")].slice(0, 6).forEach(async (item) => {
    const box = item.querySelector(".preview");
    const pedir = async (want, clase) => {
      const r = await sendRuntimeMessage({
        type: "GET_PREVIEW", url: item.dataset.url, pageUrl: pageInfo.pageUrl, want
      });
      if (!r?.ok) throw new Error(r?.error || "Sin vista previa.");
      const img = document.createElement("img");
      img.className = clase;
      img.src = r.data;
      return img;
    };
    const aviso = document.createElement("span");
    aviso.textContent = "Cargando…";
    aviso.style.cssText = "position:absolute;bottom:2px;left:4px;font-size:10px;background:#000a";
    box.append(aviso);
    try {
      box.replaceChildren(await pedir("image", "thumbnail"), aviso);
      box.append(await pedir("gif", "hover-preview"));
    } catch (error) {
      console.warn("Sin miniatura:", error.message);
    }
    aviso.remove();
  });
}
'''

# yt_dlp_host.py: una sola cosa por petición y menos análisis previo
PREVIEW = '''def make_preview(url, page_url, user_agent, want):
    import base64

    if not isinstance(url, str) or urlparse(url).scheme not in ("http", "https"):
        raise ValueError("Solo se aceptan URLs HTTP o HTTPS.")
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise FileNotFoundError("No se encontró FFmpeg en PATH.")

    options = ["-protocol_whitelist", "http,https,tcp,tls,crypto",
               "-probesize", "1000000", "-analyzeduration", "1000000"]
    if user_agent and not re.search(r"[\\r\\n]", user_agent):
        options += ["-user_agent", user_agent]
    if page_url and not re.search(r"[\\r\\n]", page_url):
        options += ["-headers", f"Referer: {page_url}\\r\\n"]

    if want == "gif":
        mime = "image/gif"
        output = ["-t", "2", "-an", "-vf", "fps=5,scale=160:-2", "-f", "gif"]
    else:
        mime = "image/jpeg"
        output = ["-frames:v", "1", "-vf", "scale=240:-2", "-f", "image2pipe", "-c:v", "mjpeg"]

    for start in ("1", "0"):
        command = [ffmpeg, "-v", "error", *options, "-ss", start, "-i", url, *output, "pipe:1"]
        try:
            data = subprocess.run(command, stdin=subprocess.DEVNULL, capture_output=True,
                                  timeout=20).stdout
        except subprocess.TimeoutExpired:
            break
        if 0 < len(data) < 600_000:
            encoded = base64.b64encode(data).decode("ascii")
            return {"ok": True, "data": f"data:{mime};base64,{encoded}"}
    raise RuntimeError("FFmpeg no pudo generar la vista previa.")


'''
i, f = a[HOST].find("def make_preview("), a[HOST].find("def main():")
if not 0 <= i < f:
    sys.exit("No apliqué nada: primero ejecuta miniaturas.py.")
a[HOST] = a[HOST][:i] + PREVIEW + a[HOST][f:]
cambiar(HOST, 'message.get("userAgent", ""))\n        elif message.get("action") == "download":',
        'message.get("userAgent", ""),\n                                    message.get("want", "image"))\n'
        '        elif message.get("action") == "download":')

for n, texto in a.items():
    shutil.copy2(raiz / n, raiz / (n + ".antes-rapidas"))
    (raiz / n).write_text(texto, encoding="utf-8")
    print("Actualizado:", n)
print("Ahora vuelve a ejecutar install-host.ps1 y recarga la extensión.")
