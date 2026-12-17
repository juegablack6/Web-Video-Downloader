importScripts("download-utils.js", "video-utils.js");

const videoPattern = /\.(mp4|m3u8|mpd|webm|flv)$/i;
const downloadHost = "com.wvd.ytdlp";
const storageWrites = new Map();
const trackedDownloads = new Map();
const progressWrites = new Map();
let offscreenCreation;

function notifyDownloadComplete(title) {
  chrome.notifications.create({
    type: "basic",
    iconUrl: chrome.runtime.getURL("notification.png"),
    title: "Video descargado correctamente",
    message: title || "La descarga finalizó correctamente."
  });
}

async function startOffscreenDownload(message) {
  try {
    const downloadId = await startBrowserDownload(message.objectUrl, message.filename);
    trackDownload(downloadId, {
      requestId: message.requestId,
      title: message.title,
      totalBytes: message.totalBytes,
      objectUrl: message.objectUrl
    });
  } catch (error) {
    revokeOffscreenUrl(message.objectUrl);
    sendDownloadProgress(message.requestId, { state: "error", error: error.message });
  }
}

function sendDownloadProgress(requestId, progress) {
  updateDownloadJob(requestId, progress).catch((error) => {
    console.error("No se pudo guardar el progreso de descarga.", error);
  });
  chrome.runtime.sendMessage(
    { type: "DOWNLOAD_PROGRESS", requestId, ...progress },
    () => void chrome.runtime.lastError
  );
}

function getSessionValue(key) {
  return new Promise((resolve, reject) => {
    chrome.storage.session.get(key, (stored) => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve(key === null ? stored : stored[key]);
    });
  });
}

function setSessionValue(key, value) {
  return new Promise((resolve, reject) => {
    chrome.storage.session.set({ [key]: value }, () => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve();
    });
  });
}

function setTabBadge(job, progress) {
  if (!Number.isInteger(job.tabId) || job.tabId < 0) return;
  const text = progress.state === "error"
    ? "!"
    : progress.state === "complete"
      ? "✓"
      : Number.isFinite(progress.percent)
        ? `${progress.percent}%`
        : "↓";
  chrome.action.setBadgeText({ tabId: job.tabId, text }, () => {
    if (chrome.runtime.lastError) console.error("No se pudo actualizar el indicador de descarga.");
  });
  if (text) {
    chrome.action.setBadgeBackgroundColor({
      tabId: job.tabId,
      color: progress.state === "error" ? "#f38ba8" : "#a6e3a1"
    });
  }
}

async function saveNewDownloadJob(message) {
  const job = {
    requestId: message.requestId,
    url: message.url,
    title: message.title,
    type: message.type,
    tabId: message.tabId,
    state: "starting",
    percent: 0,
    updatedAt: Date.now()
  };
  await setSessionValue(`download-job-${job.requestId}`, job);
  setTabBadge(job, job);

  const allValues = await getSessionValue(null);
  const jobs = Object.entries(allValues)
    .filter(([key, value]) => key.startsWith("download-job-") && value?.updatedAt)
    .sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  const staleKeys = jobs.slice(50).map(([key]) => key);
  if (staleKeys.length) {
    await new Promise((resolve, reject) => {
      chrome.storage.session.remove(staleKeys, () => {
        const error = chrome.runtime.lastError;
        if (error) reject(new Error(error.message));
        else resolve();
      });
    });
  }
}

function updateDownloadJob(requestId, progress) {
  const previous = progressWrites.get(requestId) || Promise.resolve();
  const pending = previous.catch(() => {}).then(async () => {
    const key = `download-job-${requestId}`;
    const current = await getSessionValue(key);
    if (!current) return;
    const job = { ...current, ...progress, updatedAt: Date.now() };
    await setSessionValue(key, job);
    setTabBadge(job, progress);
  });
  progressWrites.set(requestId, pending);
  pending.catch(() => {}).finally(() => {
    if (progressWrites.get(requestId) === pending) progressWrites.delete(requestId);
  });
  return pending;
}

function getDownloadJobs(tabId, sendResponse) {
  getSessionValue(null).then((values) => {
    const jobs = Object.entries(values)
      .filter(([key, job]) => key.startsWith("download-job-") && job?.tabId === tabId)
      .map(([, job]) => job)
      .sort((a, b) => b.updatedAt - a.updatedAt);
    sendResponse({ ok: true, jobs });
  }, (error) => sendResponse({ ok: false, error: error.message }));
}

function persistTrackedDownload(downloadId, tracked) {
  chrome.storage.session.set({ [`download-${downloadId}`]: tracked }, () => {
    if (chrome.runtime.lastError) {
      console.error("No se pudo persistir el seguimiento de la descarga.", chrome.runtime.lastError.message);
    }
  });
}

function forgetTrackedDownload(downloadId) {
  const tracked = trackedDownloads.get(downloadId);
  trackedDownloads.delete(downloadId);
  chrome.storage.session.remove(`download-${downloadId}`, () => {
    if (chrome.runtime.lastError) {
      console.error("No se pudo limpiar el seguimiento de la descarga.", chrome.runtime.lastError.message);
    }
  });
  if (tracked?.objectUrl) revokeOffscreenUrl(tracked.objectUrl);
}

function trackDownload(downloadId, details) {
  const tracked = {
    requestId: details.requestId,
    title: details.title,
    totalBytes: details.totalBytes || 0,
    objectUrl: details.objectUrl
  };
  trackedDownloads.set(downloadId, tracked);
  persistTrackedDownload(downloadId, tracked);
  chrome.downloads.search({ id: downloadId }, (downloads) => {
    if (chrome.runtime.lastError || trackedDownloads.get(downloadId) !== tracked) return;
    const download = downloads[0];
    if (download?.state === "complete") {
      forgetTrackedDownload(downloadId);
      sendDownloadProgress(tracked.requestId, { percent: 100, state: "complete" });
      notifyDownloadComplete(tracked.title);
    } else if (download?.state === "interrupted") {
      forgetTrackedDownload(downloadId);
      sendDownloadProgress(tracked.requestId, {
        state: "error",
        error: download.error || "La descarga fue interrumpida."
      });
    } else if (download?.totalBytes > 0) {
      tracked.totalBytes = download.totalBytes;
    }
  });
}

function revokeOffscreenUrl(objectUrl) {
  chrome.runtime.sendMessage(
    { type: "OFFSCREEN_REVOKE_URL", objectUrl },
    () => void chrome.runtime.lastError
  );
}

function handleDownloadChange(delta, tracked) {
  if (delta.totalBytes?.current > 0) {
    tracked.totalBytes = delta.totalBytes.current;
    persistTrackedDownload(delta.id, tracked);
  }
  if (delta.bytesReceived?.current !== undefined && tracked.totalBytes > 0) {
    const percent = Math.min(100, Math.round(delta.bytesReceived.current * 100 / tracked.totalBytes));
    sendDownloadProgress(tracked.requestId, { percent, state: "downloading" });
  }
  if (delta.state?.current === "complete") {
    forgetTrackedDownload(delta.id);
    sendDownloadProgress(tracked.requestId, { percent: 100, state: "complete" });
    notifyDownloadComplete(tracked.title);
  } else if (delta.state?.current === "interrupted") {
    forgetTrackedDownload(delta.id);
    sendDownloadProgress(tracked.requestId, {
      state: "error",
      error: delta.error?.current || "La descarga fue interrumpida."
    });
  }
}

function getDownloadSettings() {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get(["downloadSubfolder", "downloadFolder"], (stored) => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve({
        downloadFolder: stored.downloadFolder || "",
        downloadSubfolder: downloadUtils.normalizeSubfolder(stored.downloadSubfolder || "")
      });
    });
  });
}

function startBrowserDownload(url, filename) {
  return new Promise((resolve, reject) => {
    chrome.downloads.download({ url, filename, saveAs: false }, (downloadId) => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve(downloadId);
    });
  });
}

async function hasOffscreenDocument(documentUrl) {
  if (chrome.runtime.getContexts) {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ["OFFSCREEN_DOCUMENT"],
      documentUrls: [documentUrl]
    });
    return contexts.length > 0;
  }
  const clients = await self.clients.matchAll();
  return clients.some((client) => client.url === documentUrl);
}

async function ensureOffscreenDocument() {
  const documentUrl = chrome.runtime.getURL("offscreen.html");
  if (await hasOffscreenDocument(documentUrl)) return;
  if (!offscreenCreation) {
    offscreenCreation = chrome.offscreen.createDocument({
      url: "offscreen.html",
      reasons: ["BLOBS"],
      justification: "Mantener la descarga y composición HLS activa aunque se cierre el popup."
    }).catch(async (error) => {
      if (await hasOffscreenDocument(documentUrl)) return;
      throw error;
    }).finally(() => {
      offscreenCreation = null;
    });
  }
  await offscreenCreation;
}

async function startDownload(message, onAccepted) {
  const { url, title, type, requestId } = message;
  try {
    if (isRestrictedUrl(url) || isRestrictedUrl(message.pageUrl)) {
      throw new Error("Sitio o formato protegido no soportado por la extensión.");
    }
    await saveNewDownloadJob(message);
    const settings = await getDownloadSettings();
    const safeTitle = videoUtils.sanitizeFilename(title);
    const pathname = new URL(url).pathname;
    const extension = pathname.match(/\.(mp4|webm|flv)$/i)?.[1]?.toLowerCase();

    if (type === "Video directo" && extension === "mp4" && !settings.downloadFolder) {
      const filename = downloadUtils.makeDownloadPath(settings.downloadSubfolder, `${safeTitle}.mp4`);
      const downloadId = await startBrowserDownload(url, filename);
      trackDownload(downloadId, { ...message, totalBytes: 0 });
      onAccepted();
      return;
    }

    let nativeResult;
    try {
      nativeResult = await callNativeHost({
        action: "download",
        url,
        pageUrl: message.pageUrl,
        userAgent: message.userAgent,
        title,
        downloadSubfolder: settings.downloadSubfolder,
        downloadFolder: settings.downloadFolder
      }, (progress) => sendDownloadProgress(requestId, {
        percent: progress,
        state: "downloading"
      }), onAccepted);
    } catch (error) {
      nativeResult = { ok: false, error: error.message };
    }

    if (nativeResult.ok) {
      sendDownloadProgress(requestId, { percent: 100, state: "complete" });
      notifyDownloadComplete(title);
      return;
    }

    console.warn("Falló yt-dlp:", nativeResult.error);

    if (type === "HLS") {
      await ensureOffscreenDocument();
      const result = await chrome.runtime.sendMessage({
        type: "OFFSCREEN_DOWNLOAD_HLS",
        url,
        title,
        requestId,
        downloadSubfolder: settings.downloadSubfolder
      });
      if (!result?.ok) throw new Error(result?.error || "No se pudo iniciar el fallback HLS.");
      onAccepted();
      return;
    }

    if (type === "Video directo" && extension) {
      const filename = downloadUtils.makeDownloadPath(
        settings.downloadSubfolder,
        `${safeTitle}.${extension}`
      );
      const downloadId = await startBrowserDownload(url, filename);
      trackDownload(downloadId, { ...message, totalBytes: 0 });
      onAccepted();
      return;
    }

    throw new Error(nativeResult.error || "No se pudo iniciar la descarga con yt-dlp.");
  } catch (error) {
    sendDownloadProgress(requestId, { state: "error", error: error.message });
    throw error;
  }
}

chrome.downloads.onChanged.addListener((delta) => {
  const tracked = trackedDownloads.get(delta.id);
  if (tracked) {
    handleDownloadChange(delta, tracked);
    return;
  }
  chrome.storage.session.get(`download-${delta.id}`, (stored) => {
    const error = chrome.runtime.lastError;
    const persistent = stored[`download-${delta.id}`];
    if (error || !persistent) return;
    trackedDownloads.set(delta.id, persistent);
    handleDownloadChange(delta, persistent);
  });
});

function enqueueStorageWrite(key, update) {
  const previous = storageWrites.get(key) || Promise.resolve();
  const pending = previous.catch(() => {}).then(update);
  storageWrites.set(key, pending);
  pending
    .catch((error) => console.error("No se pudieron guardar los videos detectados.", error))
    .finally(() => {
      if (storageWrites.get(key) === pending) storageWrites.delete(key);
    });
}

function getStoredUrls(key) {
  return new Promise((resolve, reject) => {
    chrome.storage.session.get(key, (stored) => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve(stored[key] || []);
    });
  });
}

function setStoredUrls(key, urls) {
  return new Promise((resolve, reject) => {
    chrome.storage.session.set({ [key]: urls }, () => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve();
    });
  });
}

function removeStoredUrls(key) {
  return new Promise((resolve, reject) => {
    chrome.storage.session.remove(key, () => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve();
    });
  });
}

const BLOCKED_DOMAINS = [
  "youtube.com",
  "youtu.be",
  "googlevideo.com",
  "netflix.com",
  "nflxvideo.net",
  "primevideo.com",
  "amazon.com",
  "disneyplus.com",
  "bamgrid.com",
  "max.com",
  "hbomax.com",
  "crunchyroll.com",
  "vrv.co",
  "twitch.tv",
  "spotify.com"
];

const DRM_PATTERN = /(widevine|playready|fairplay|[\/._-]drm[\/._-])/i;

function isRestrictedUrl(urlString) {
  if (!urlString) return false;
  try {
    const hostname = new URL(urlString).hostname.toLowerCase();
    const isBlocked = BLOCKED_DOMAINS.some(
      (domain) => hostname === domain || hostname.endsWith(`.${domain}`)
    );
    return isBlocked || DRM_PATTERN.test(urlString);
  } catch {
    return true;
  }
}

const sinHash = (url) => url.split("#")[0];
const clavesDeTab = (key) => [key, `titles-${key}`, `page-${key}`];

async function reiniciarTab(key, pageUrl) {
  await removeStoredUrls(clavesDeTab(key));
  await setSessionValue(`page-${key}`, sinHash(pageUrl));
  await actualizarIcono(Number(key));
}

chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    if (details.tabId < 0) return;
    const key = String(details.tabId);

    if (details.type === "main_frame") {
      enqueueStorageWrite(key, () => reiniciarTab(key, details.url));
    }

    // Sitios o formatos protegidos: no se detectan
    if (isRestrictedUrl(details.url) || isRestrictedUrl(details.initiator || details.documentUrl)) {
      return;
    }

    let pathname;
    try {
      pathname = new URL(details.url).pathname;
    } catch {
      return;
    }
    if (!videoPattern.test(pathname)) return;

    enqueueStorageWrite(key, async () => {
      const tab = await chrome.tabs?.get?.(details.tabId);
      if (isRestrictedUrl(tab?.url)) return;

      const urls = new Set(await getStoredUrls(key));
      if (urls.has(details.url)) return;

      const titles = (await getSessionValue(`titles-${key}`)) || {};
      titles[details.url] = tab?.title || "";
      await setSessionValue(`titles-${key}`, titles);

      urls.add(details.url);
      await setStoredUrls(key, Array.from(urls).slice(-100));
      await actualizarIcono(details.tabId);
      if (urls.size <= 6) {
        getPreview(details.url, tab?.url, "image").catch(() => {});
        getPreview(details.url, tab?.url, "gif").catch(() => {});
      }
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

function callNativeHost(message, onProgress, onStarted) {
  return new Promise((resolve, reject) => {
    let port;
    try {
      port = chrome.runtime.connectNative(downloadHost);
    } catch (error) {
      reject(error);
      return;
    }

    let settled = false;
    port.onMessage.addListener((response) => {
      if (response.progress !== undefined) {
        onProgress?.(response.progress);
        return;
      }
      settled = true;
      port.disconnect();
      resolve(response);
    });
    port.onDisconnect.addListener(() => {
      if (settled) return;
      const error = chrome.runtime.lastError;
      reject(new Error(error ? error.message : "El auxiliar de yt-dlp se desconectó."));
    });
    port.postMessage(message);
    onStarted?.();
  });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "DOWNLOAD_PROGRESS") {
    const { type, requestId, ...progress } = message;
    updateDownloadJob(requestId, progress).catch(console.error);
    return;
  }

  if (message?.type === "DOWNLOAD_PROGRESS") {
    const { type, requestId, ...progress } = message;
    updateDownloadJob(requestId, progress).catch(console.error);
    return;
  }
  if (message?.type === "GET_DOWNLOAD_JOBS") {
    getDownloadJobs(message.tabId, sendResponse);
    return true;
  }

  if (message?.type === "CHECK_YTDLP") {
    callNativeHost({ action: "check" }).then(
      (result) => sendResponse(result),
      (error) => sendResponse({ ok: false, error: error.message })
    );
    return true;
  }

  if (message?.type === "START_DOWNLOAD") {
    let responseSent = false;
    const accept = () => {
      if (responseSent) return;
      responseSent = true;
      sendDownloadProgress(message.requestId, { percent: 0, state: "downloading" });
      sendResponse({ ok: true, started: true });
    };
    startDownload({
      ...message,
      type: message.videoType
    }, accept).then(
      accept,
      (error) => {
        if (!responseSent) sendResponse({ ok: false, error: error.message });
      }
    );
    return true;
  }

  if (message?.type === "OFFSCREEN_HLS_READY") {
    startOffscreenDownload(message);
    sendResponse({ ok: true });
    return;
  }

  if (message?.type === "TRACK_DOWNLOAD") {
    trackDownload(message.downloadId, message);
    sendResponse({ ok: true });
  }
});

const previewsPendientes = new Map();

function getPreview(url, pageUrl, want) {
  const key = `preview-${want}-${url}`;
  if (!previewsPendientes.has(key)) {
    const tarea = (async () => {
      const guardada = await getSessionValue(key);
      if (guardada) return guardada;
      const respuesta = await enviarPreview({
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

const limites = { image: 3, gif: 2 };
const activos = { image: 0, gif: 0 };
const esperando = { image: [], gif: [] };

async function enviarPreview(mensaje) {
  const tipo = mensaje.want;
  if (activos[tipo] >= limites[tipo]) await new Promise((r) => esperando[tipo].push(r));
  activos[tipo] += 1;
  try {
    return await chrome.runtime.sendNativeMessage(downloadHost, mensaje);
  } finally {
    activos[tipo] -= 1;
    esperando[tipo].shift()?.();
  }
}

// ---- Icono: gris sin videos, a color con videos ----
const iconosListos = {};

function obtenerIcono(modo) {
  if (!iconosListos[modo]) {
    iconosListos[modo] = (async () => {
      const resultado = {};
      for (const lado of [16, 32, 48]) {
        const archivo = await fetch(chrome.runtime.getURL(`icon-${lado}.png`));
        const imagen = await createImageBitmap(await archivo.blob());
        const lienzo = new OffscreenCanvas(lado, lado);
        const ctx = lienzo.getContext("2d");
        ctx.drawImage(imagen, 0, 0, lado, lado);
        const datos = ctx.getImageData(0, 0, lado, lado);
        if (modo === "gris") {
          const px = datos.data;
          for (let i = 0; i < px.length; i += 4) {
            const gris = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
            px[i] = px[i + 1] = px[i + 2] = gris;
          }
        }
        resultado[lado] = datos;
      }
      return resultado;
    })();
  }
  return iconosListos[modo];
}

async function actualizarIcono(tabId) {
  try {
    const urls = await getStoredUrls(String(tabId));
    await chrome.action.setIcon({
      tabId,
      imageData: await obtenerIcono(urls.length ? "color" : "gris")
    });
  } catch (error) {
    // La pestaña pudo cerrarse mientras tanto.
  }
}

obtenerIcono("gris")
  .then((imageData) => chrome.action.setIcon({ imageData }))
  .catch(console.error);

chrome.tabs.onUpdated?.addListener((tabId, info) => {
  if (info.status === "complete") actualizarIcono(tabId);
});
