(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.hlsUtils = api;
  }
})(globalThis, function () {
  "use strict";

  function resolveHttpUrl(uri, baseUrl) {
    const url = new URL(uri, baseUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new Error("La lista HLS contiene una URL no compatible.");
    }
    return url.href;
  }

  function parsePlaylist(text, playlistUrl, Parser) {
    const parser = new Parser({ uri: playlistUrl });
    parser.push(text);
    parser.end();
    const manifest = parser.manifest;

    if (manifest.playlists?.length) {
      const variants = manifest.playlists
        .filter((variant) => variant.uri)
        .sort((a, b) => (a.attributes?.BANDWIDTH || Infinity) - (b.attributes?.BANDWIDTH || Infinity));
      const selected = variants[0];
      if (!selected) throw new Error("La lista maestra no contiene variantes descargables.");
      if (selected.attributes?.AUDIO) {
        throw new Error("Esta variante usa una pista de audio separada y requiere yt-dlp.");
      }
      return {
        playlistUrl: resolveHttpUrl(selected.uri, playlistUrl),
        resources: null,
        extension: null
      };
    }

    if (manifest.endList !== true) {
      throw new Error("Las listas HLS en vivo o incompletas requieren yt-dlp.");
    }
    if (!manifest.segments?.length) {
      throw new Error("La lista HLS no contiene segmentos descargables.");
    }

    const resources = [];
    let currentMapUrl = null;
    for (const segment of manifest.segments) {
      if (segment.key && segment.key.method !== "NONE") {
        throw new Error("No se descargan listas HLS cifradas o protegidas.");
      }
      if (segment.byterange || segment.map?.byterange) {
        throw new Error("Esta lista usa rangos de bytes y requiere yt-dlp.");
      }

      if (segment.map?.uri) {
        const mapUrl = resolveHttpUrl(segment.map.uri, playlistUrl);
        if (mapUrl !== currentMapUrl) {
          resources.push({ url: mapUrl, isMap: true });
          currentMapUrl = mapUrl;
        }
      }
      if (segment.uri) {
        resources.push({
          url: resolveHttpUrl(segment.uri, playlistUrl),
          isMap: false
        });
      }
    }

    if (!resources.length) throw new Error("La lista HLS no contiene segmentos descargables.");
    return {
      playlistUrl,
      resources,
      extension: manifest.segments.some((segment) => segment.map?.uri) ? "mp4" : "ts"
    };
  }

  return { parsePlaylist };
});
