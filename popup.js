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
      return { x: b.x, y: b.y, w: b.width, h: b.height, vw: innerWidth, vh: innerHeight };
    }
  });
  if (!r) return "";

  const foto = await chrome.tabs.captureVisibleTab({ format: "jpeg", quality: 80 });
  const imagen = await createImageBitmap(await (await fetch(foto)).blob())
    .catch(() => null);
  if (!imagen) return "";

  const escala = imagen.width / r.vw;
  const x = Math.max(0, r.x), y = Math.max(0, r.y);
  const w = Math.min(r.vw, r.x + r.w) - x;
  const h = Math.min(r.vh, r.y + r.h) - y;
  if (w <= 0 || h <= 0) return "";

  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = Math.round(320 * h / w);
  canvas.getContext("2d").drawImage(
    imagen, x * escala, y * escala, w * escala, h * escala,
    0, 0, canvas.width, canvas.height
  );
  return canvas.toDataURL("image/jpeg", 0.8);
}

function sendRuntimeMessage(message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response) => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve(response);
    });
  });
}

function checkYtDlp() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: "CHECK_YTDLP" }, (response) => {
      const error = chrome.runtime.lastError;
      resolve(error ? { ok: false, error: error.message } : response);
    });
  });
}

let titulos = {};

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

function setProgress(progressElement, status, percent, text) {
  if (Number.isFinite(percent)) {
    progressElement.value = Math.max(0, Math.min(100, percent));
    progressElement.hidden = false;
  }
  status.textContent = text;
}

function getPageInfo(tabId) {
  return chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const readMeta = (...selectors) => {
        for (const selector of selectors) {
          const value = document.querySelector(selector)?.content?.trim();
          if (value) return value;
        }
        return "";
      };
      const toHttpUrl = (value) => {
        try {
          const url = new URL(value, document.baseURI);
          return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
        } catch {
          return "";
        }
      };
      const video = Array.from(document.querySelectorAll("video"))
        .find((element) => element.getClientRects().length > 0);
      const preview = [
        video?.currentSrc,
        readMeta('meta[property="og:video"]', 'meta[name="twitter:image"]', 'meta[property="og:image"]')
      ].map(toHttpUrl).find(Boolean) || "";
      return {
        title: readMeta('meta[property="og:title"]', 'meta[name="twitter:title"]') || document.title,
        thumbnail: [
          video?.poster,
          readMeta('meta[property="og:image"]', 'meta[name="twitter:image"]')
        ].map(toHttpUrl).find(Boolean) || "",
        preview
      };
    }
  }).then((results) => results[0]?.result || {});
}

function registerProgressListener(requestId, progressElement, status, onDone) {
  let removeListener;
  const listener = (message) => {
    if (message?.type !== "DOWNLOAD_PROGRESS" || message.requestId !== requestId) return;
    if (message.state === "error") {
      status.textContent = message.error || "La descarga fue interrumpida.";
      removeListener();
      onDone();
      return;
    }
    const percent = message.percent;
    setProgress(
      progressElement,
      status,
      percent,
      message.state === "complete" ? "Video descargado correctamente." : `Descargando… ${percent}%`
    );
    if (message.state === "complete") {
      removeListener();
      onDone();
    }
  };
  chrome.runtime.onMessage.addListener(listener);
  removeListener = () => chrome.runtime.onMessage.removeListener(listener);
  return removeListener;
}

async function downloadIntelligent(video, pageInfo, progressElement, status, requestId, onDone) {
  const title = pageInfo.title || "video";
  const removeProgressListener = registerProgressListener(requestId, progressElement, status, onDone);
  progressElement.hidden = false;
  progressElement.value = 0;
  try {
    const result = await sendRuntimeMessage({
      type: "START_DOWNLOAD",
      url: video.url,
      videoType: video.type,
      title,
      requestId,
      pageUrl: pageInfo.pageUrl,
      userAgent: navigator.userAgent,
      tabId: pageInfo.tabId
    });
    if (!result?.ok) throw new Error(result?.error || "No se pudo iniciar la descarga.");
  } catch (error) {
    removeProgressListener();
    onDone();
    throw error;
  }
}

function restoreDownloadState(job, button, progressElement, status) {
  if (!job) return;
  if (job.state === "starting" || job.state === "downloading") {
    button.disabled = true;
    progressElement.hidden = false;
    progressElement.value = job.percent || 0;
    status.textContent = job.state === "starting"
      ? "Preparando descarga…"
      : `Descargando… ${job.percent || 0}%`;
    registerProgressListener(job.requestId, progressElement, status, () => {
      button.disabled = false;
    });
    return;
  }
  if (job.state === "complete") {
    progressElement.hidden = false;
    progressElement.value = 100;
    status.textContent = "Video descargado correctamente.";
  } else if (job.state === "error") {
    status.textContent = job.error || "La descarga fue interrumpida.";
  }
}

function createDownloadButton(video, pageInfo, progressElement, status, job) {
  const button = document.createElement("button");
  button.textContent = "Descargar";
  restoreDownloadState(job, button, progressElement, status);
  button.addEventListener("click", async () => {
    button.disabled = true;
    progressElement.hidden = false;
    const requestId = crypto.randomUUID();
    try {
      await downloadIntelligent(video, pageInfo, progressElement, status, requestId, () => {
        button.disabled = false;
      });
    } catch (error) {
      status.textContent = error.message;
      progressElement.hidden = true;
      button.disabled = false;
    }
  });
  return button;
}

function createPreview(pageInfo) {
  const preview = document.createElement("div");
  preview.className = "preview";
  const placeholder = document.createElement("span");
  placeholder.className = "preview-placeholder";
  placeholder.textContent = "▶";
  placeholder.hidden = Boolean(pageInfo.thumbnail);
  const thumbnail = document.createElement("img");
  thumbnail.className = pageInfo.thumbnailIsFavicon
    ? "thumbnail favicon-thumbnail"
    : "thumbnail";
  thumbnail.alt = pageInfo.thumbnailIsFavicon ? "Icono del sitio" : "Miniatura del video";
  if (pageInfo.thumbnail) thumbnail.src = pageInfo.thumbnail;
  thumbnail.hidden = !pageInfo.thumbnail;
  thumbnail.addEventListener("error", () => {
    thumbnail.hidden = true;
    placeholder.hidden = false;
  });
  preview.append(placeholder, thumbnail);

  if (pageInfo.preview && /\.(mp4|webm)(?:$|[?#])/i.test(pageInfo.preview)) {
    const video = document.createElement("video");
    video.className = "hover-preview";
    video.src = pageInfo.preview;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    preview.append(video);
    preview.addEventListener("mouseenter", () => video.play().catch(() => {}));
    preview.addEventListener("mouseleave", () => {
      video.pause();
      video.currentTime = 0;
    });
  } else if (pageInfo.preview && /\.gif(?:$|[?#])/i.test(pageInfo.preview)) {
    const gif = document.createElement("img");
    gif.className = "hover-preview";
    gif.alt = "Vista previa animada";
    gif.src = pageInfo.preview;
    preview.append(gif);
  }
  return preview;
}

function renderVideos(videos, pageInfo, jobs = []) {
  const list = document.getElementById("video-list");
  list.replaceChildren();

  if (!videos.length) {
    list.textContent = "No se detectaron videos en esta pestaña.";
    return;
  }

  videos.forEach((video) => {
    const info = { ...pageInfo, title: titulos[video.url] || pageInfo.title };
    const item = document.createElement("li");
    item.className = "video-card";
    item.dataset.url = video.url;
    const content = document.createElement("div");
    content.className = "video-content";
    const mainRow = document.createElement("div");
    mainRow.className = "video-main";
    const title = document.createElement("strong");
    const source = document.createElement("span");
    const options = document.createElement("div");
    const format = document.createElement("span");
    const status = document.createElement("span");
    const progress = document.createElement("progress");
    title.textContent = info.title || "Video";
    source.className = "source-domain";
    try {
      source.textContent = new URL(pageInfo.pageUrl).hostname.replace(/^www\./i, "");
    } catch {
      source.textContent = "";
    }
    options.className = "video-options";
    format.className = "format-option";
    format.textContent = `Formato: ${video.type}`;
    status.className = "status";
    progress.className = "download-progress";
    progress.max = 100;
    progress.value = 0;
    progress.hidden = true;
    progress.setAttribute("aria-label", "Progreso de descarga");
    const job = jobs.find((entry) => entry.url === video.url);
    mainRow.append(title, createDownloadButton(video, info, progress, status, job));
    options.append(source, format);
    content.append(mainRow, options, progress, status);
    item.append(createPreview(pageInfo), content);
    list.append(item);
  });
}

chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  const activeTab = tabs[0];
  const tabId = activeTab?.id;
  if (tabId === undefined) {
    renderVideos([]);
    return;
  }

  Promise.all([
    new Promise((resolve, reject) => {
      const k = String(tabId), t = `titles-${tabId}`;
      chrome.storage.session.get([k, t], (stored) => {
        const error = chrome.runtime.lastError;
        if (error) reject(new Error(error.message));
        else {
          titulos = stored[t] || {};
          resolve(stored[k] || []);
        }
      });
    }),
    getPageInfo(tabId).catch(() => ({ title: activeTab.title || "" })),
    sendRuntimeMessage({ type: "GET_DOWNLOAD_JOBS", tabId }).then((response) => {
      if (!response?.ok) throw new Error(response?.error || "No se pudo recuperar el progreso.");
      return response.jobs;
    })
  ]).then(async ([urls, info, jobs]) => {
    const pageInfo = { ...info, pageUrl: activeTab.url || "", tabId };
    const title = pageInfo.title || activeTab.title || "";
    pageInfo.title = title;
    if (!pageInfo.thumbnail && activeTab.favIconUrl) {
      try {
        const favicon = new URL(activeTab.favIconUrl);
        if (["http:", "https:", "data:"].includes(favicon.protocol)) {
          pageInfo.thumbnail = favicon.href;
          pageInfo.thumbnailIsFavicon = true;
        }
      } catch {
        // Ignore invalid favicon URLs and keep the generic preview placeholder.
      }
    }
    const captura = await capturarVideo(tabId).catch((e) => (console.warn(e), ""));
    if (captura) {
      pageInfo.thumbnail = captura;
      pageInfo.thumbnailIsFavicon = false;
    }
    renderVideos(videoUtils.groupDetectedUrls(urls), pageInfo, jobs);
    cargarMiniaturas(pageInfo);
  }).catch((error) => {
    document.getElementById("video-list").textContent = error.message;
  });
});

checkYtDlp().then((result) => {
  const status = document.getElementById("engine-status");
  if (result?.available) {
    status.classList.add("turbo");
    status.textContent = "yt-dlp listo";
    status.title = "Companion App conectada";
  } else {
    status.classList.remove("turbo");
    status.textContent = "Modo navegador";
    status.title = result?.message || result?.error || "Companion App no disponible";
  }
});

document.getElementById("open-settings").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

function cargarMiniaturas(pageInfo) {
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
