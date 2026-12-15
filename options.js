const folderInput = document.getElementById("download-subfolder");
const preview = document.getElementById("destination-preview");
const status = document.getElementById("status");

function updatePreview() {
  try {
    const folder = downloadUtils.normalizeSubfolder(folderInput.value);
    preview.textContent = `Destino: Downloads${folder ? `/${folder}` : ""}`;
    preview.style.color = "#a6adc8";
  } catch (error) {
    preview.textContent = error.message;
    preview.style.color = "#f38ba8";
  }
}

folderInput.addEventListener("input", updatePreview);

chrome.storage.local.get("downloadSubfolder", (stored) => {
  const error = chrome.runtime.lastError;
  if (error) {
    status.textContent = error.message;
    return;
  }
  folderInput.value = stored.downloadSubfolder || "";
  updatePreview();
});

document.getElementById("save-settings").addEventListener("click", () => {
  let downloadSubfolder;
  try {
    downloadSubfolder = downloadUtils.normalizeSubfolder(folderInput.value);
  } catch (error) {
    status.textContent = error.message;
    return;
  }

  chrome.storage.local.set({ downloadSubfolder }, () => {
    const error = chrome.runtime.lastError;
    status.textContent = error ? error.message : "Ajustes guardados.";
  });
});

const customFolder = document.getElementById("custom-folder");
const showFolder = (folder) => {
  customFolder.textContent = folder || "Sin carpeta personalizada";
};
const saveFolder = (downloadFolder) => {
  chrome.storage.local.set({ downloadFolder }, () => {
    showFolder(downloadFolder);
    status.textContent = "Ajustes guardados.";
  });
};

chrome.storage.local.get("downloadFolder", (stored) => showFolder(stored.downloadFolder));

document.getElementById("choose-folder").addEventListener("click", () => {
  status.textContent = "Elige la carpeta en la ventana que se abrió…";
  chrome.runtime.sendNativeMessage("com.wvd.ytdlp", { action: "choose_folder" }, (response) => {
    const error = chrome.runtime.lastError;
    if (error || !response?.ok) {
      status.textContent = error?.message || response?.error || "No se pudo abrir el selector.";
    } else if (response.folder) {
      saveFolder(response.folder);
    } else {
      status.textContent = "No se eligió ninguna carpeta.";
    }
  });
});

document.getElementById("clear-folder").addEventListener("click", () => saveFolder(""));
