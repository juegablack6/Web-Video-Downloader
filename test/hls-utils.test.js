const test = require("node:test");
const assert = require("node:assert/strict");
const { Parser } = require("m3u8-parser");
const { parsePlaylist } = require("../hls-utils.js");

test("selects the lowest-bandwidth variant and resolves its URL", () => {
  const playlist = [
    "#EXTM3U",
    "#EXT-X-STREAM-INF:BANDWIDTH=2000000",
    "high/index.m3u8",
    "#EXT-X-STREAM-INF:BANDWIDTH=300000",
    "low/index.m3u8"
  ].join("\n");

  const result = parsePlaylist(playlist, "https://example.test/master.m3u8", Parser);

  assert.equal(result.playlistUrl, "https://example.test/low/index.m3u8");
  assert.equal(result.resources, null);
});

test("returns media segment URLs and initialization maps", () => {
  const playlist = [
    "#EXTM3U",
    "#EXT-X-MAP:URI=\"init.mp4\"",
    "#EXTINF:4,",
    "part-1.m4s",
    "#EXTINF:4,",
    "part-2.m4s",
    "#EXT-X-ENDLIST"
  ].join("\n");

  const result = parsePlaylist(playlist, "https://example.test/path/list.m3u8", Parser);

  assert.equal(result.extension, "mp4");
  assert.deepEqual(result.resources, [
    { url: "https://example.test/path/init.mp4", isMap: true },
    { url: "https://example.test/path/part-1.m4s", isMap: false },
    { url: "https://example.test/path/part-2.m4s", isMap: false }
  ]);
});

test("rejects live and encrypted playlists for browser fallback", () => {
  const livePlaylist = "#EXTM3U\n#EXTINF:4,\npart.ts";
  assert.throws(
    () => parsePlaylist(livePlaylist, "https://example.test/live.m3u8", Parser),
    /en vivo/
  );

  const encryptedPlaylist = [
    "#EXTM3U",
    '#EXT-X-KEY:METHOD=AES-128,URI="key.bin"',
    "#EXTINF:4,",
    "part.ts",
    "#EXT-X-ENDLIST"
  ].join("\n");
  assert.throws(
    () => parsePlaylist(encryptedPlaylist, "https://example.test/enc.m3u8", Parser),
    /cifradas o protegidas/
  );
});
