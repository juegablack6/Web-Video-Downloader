(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.videoUtils = api;
  }
})(globalThis, function () {
  "use strict";

  function getType(url) {
    const pathname = new URL(url).pathname;
    if (/\.m3u8$/i.test(pathname)) return "HLS";
    if (/\.mpd$/i.test(pathname)) return "DASH";
    return "Video directo";
  }

  function groupDetectedUrls(urls) {
    const groups = new Map();
    for (const url of urls) {
      let parsed;
      try {
        parsed = new URL(url);
      } catch {
        continue;
      }

      const type = getType(url);
      const path = parsed.pathname;
      const key = type === "HLS"
        ? `HLS:${parsed.origin}${path.slice(0, path.lastIndexOf("/") + 1)}`
        : `${type}:${parsed.origin}${path}`;
      const candidate = { url, type, priority: /(?:^|\/)(?:master|playlist)\.m3u8$/i.test(path) ? 0 : 1 };
      const existing = groups.get(key);
      if (!existing || candidate.priority < existing.priority) groups.set(key, candidate);
    }

    return Array.from(groups.values(), ({ url, type }) => ({ url, type }));
  }

  function sanitizeFilename(value) {
    return String(value || "")
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")
      .replace(/\s+/g, " ")
      .replace(/[. ]+$/g, "")
      .trim()
      .slice(0, 180) || "video";
  }

  return { getType, groupDetectedUrls, sanitizeFilename };
});
