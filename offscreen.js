const MAX_HLS_BYTES = 150 * 1024 * 1024;
const MAX_PLAYLIST_BYTES = 2 * 1024 * 1024;
const objectUrls = new Set();

function sendProgress(requestId, progress) {
  chrome.runtime.sendMessage(
    { type: "DOWNLOAD_PROGRESS", requestId, ...progress },
    () => void chrome.runtime.lastError
  );
}

async function fetchPlaylist(url) {
  const response = await fetch(url, { credentials: "include", cache: "no-store" });
  if (!response.ok) throw new Error(`No se pudo leer la lista HLS (HTTP ${response.status}).`);
  const text = await response.text();
  if (text.length > MAX_PLAYLIST_BYTES) throw new Error("La lista HLS supera el tamaño permitido.");
  return { text, url: response.url || url };
}

async function fetchResource(url, remainingBytes) {
  const response = await fetch(url, { credentials: "include", cache: "no-store" });
  if (!response.ok) throw new Error(`No se pudo descargar un segmento (HTTP ${response.status}).`);

  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > remainingBytes) {
    throw new Error("La descarga HLS supera el límite de 150 MiB.");
  }
  const reader = response.body?.getReader();
  if (!reader) {
    const data = await response.arrayBuffer();
    if (data.byteLength > remainingBytes) throw new Error("La descarga HLS supera el límite de 150 MiB.");
    return new Blob([data]);
  }

  const chunks = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > remainingBytes) {
      await reader.cancel();
      throw new Error("La descarga HLS supera el límite de 150 MiB.");
    }
    chunks.push(value);
  }
  return new Blob(chunks);
}

async function downloadHls(message) {
  let currentUrl = message.url;
  let plan;
  const visited = new Set();
  for (let depth = 0; depth < 4; depth += 1) {
    if (visited.has(currentUrl)) throw new Error("La lista HLS contiene una referencia circular.");
    visited.add(currentUrl);
    const playlist = await fetchPlaylist(currentUrl);
    plan = hlsUtils.parsePlaylist(playlist.text, playlist.url, m3u8Parser.Parser);
    if (plan.resources) break;
    currentUrl = plan.playlistUrl;
  }
  if (!plan?.resources) throw new Error("La lista maestra HLS tiene demasiados niveles.");

  const parts = [];
  let totalBytes = 0;
  for (let index = 0; index < plan.resources.length; index += 1) {
    sendProgress(message.requestId, {
      percent: Math.floor(index * 100 / plan.resources.length),
      state: "downloading"
    });
    const part = await fetchResource(plan.resources[index].url, MAX_HLS_BYTES - totalBytes);
    totalBytes += part.size;
    if (totalBytes > MAX_HLS_BYTES) throw new Error("La descarga HLS supera el límite de 150 MiB.");
    parts.push(part);
  }

  const extension = plan.extension;
  const mimeType = extension === "mp4" ? "video/mp4" : "video/mp2t";
  const filename = downloadUtils.makeDownloadPath(
    message.downloadSubfolder,
    `${videoUtils.sanitizeFilename(message.title)}.${extension}`
  );
  const objectUrl = URL.createObjectURL(new Blob(parts, { type: mimeType }));
  objectUrls.add(objectUrl);
  return { objectUrl, filename, totalBytes };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "OFFSCREEN_REVOKE_URL") {
    if (objectUrls.delete(message.objectUrl)) URL.revokeObjectURL(message.objectUrl);
    return;
  }
  if (message?.type !== "OFFSCREEN_DOWNLOAD_HLS") return;
  downloadHls(message).then(
    (result) => chrome.runtime.sendMessage({
      type: "OFFSCREEN_HLS_READY",
      ...result,
      requestId: message.requestId,
      title: message.title
    }, () => void chrome.runtime.lastError),
    (error) => sendProgress(message.requestId, { state: "error", error: error.message })
  );
  sendResponse({ ok: true, started: true });
});
