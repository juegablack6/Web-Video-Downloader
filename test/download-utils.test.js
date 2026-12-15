const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSubfolder, makeDownloadPath } = require("../download-utils.js");

test("normalizes a relative download subfolder", () => {
  assert.equal(normalizeSubfolder("Clips\\Anime"), "Clips/Anime");
  assert.equal(makeDownloadPath("Clips", "video.mp4"), "Clips/video.mp4");
  assert.equal(makeDownloadPath("", "video.mp4"), "video.mp4");
});

test("rejects absolute paths and traversal", () => {
  assert.throws(() => normalizeSubfolder("C:\\Videos"), /relativa/);
  assert.throws(() => normalizeSubfolder("../Videos"), /\.\./);
});
