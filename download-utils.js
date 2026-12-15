(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.downloadUtils = api;
  }
})(globalThis, function () {
  "use strict";

  function normalizeSubfolder(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    if (/^(?:[a-z]:|[\\/])|[\u0000-\u001f<>:"|?*]/i.test(raw)) {
      throw new Error("Indica una subcarpeta relativa dentro de Descargas.");
    }

    const parts = raw.replace(/\\/g, "/").split("/").filter(Boolean);
    if (!parts.length || parts.some((part) => part === "." || part === "..")) {
      throw new Error("La ruta no puede contener segmentos . o ..");
    }
    return parts.join("/");
  }

  function makeDownloadPath(subfolder, filename) {
    const folder = normalizeSubfolder(subfolder);
    return folder ? `${folder}/${filename}` : filename;
  }

  return { normalizeSubfolder, makeDownloadPath };
});
