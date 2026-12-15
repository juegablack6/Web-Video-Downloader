const test = require("node:test");
const assert = require("node:assert/strict");
const { groupDetectedUrls, sanitizeFilename } = require("../video-utils.js");

test("groups HLS variants from the same directory and prefers the master playlist", () => {
  const grouped = groupDetectedUrls([
    "https://cdn.example/video/index-v1-a1.m3u8?token=one",
    "https://cdn.example/video/master.m3u8?token=two",
    "https://cdn.example/video/index-v1-a2.m3u8?token=three"
  ]);

  assert.deepEqual(grouped, [{
    url: "https://cdn.example/video/master.m3u8?token=two",
    type: "HLS"
  }]);
});

test("sanitizes page titles for download filenames", () => {
  assert.equal(sanitizeFilename('Cómo hacer: "trompo"/pastor?'), "Cómo hacer trompo pastor");
});
