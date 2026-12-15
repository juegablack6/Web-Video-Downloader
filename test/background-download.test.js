const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function createBackgroundContext() {
  const listeners = {};
  const sessionData = {};
  const nativePort = {
    onMessage: { addListener(callback) { this.callback = callback; } },
    onDisconnect: { addListener(callback) { this.callback = callback; } },
    postMessage() {},
    disconnect() {}
  };
  const chrome = {
    runtime: {
      onMessage: { addListener(callback) { listeners.message = callback; } },
      connectNative() { return nativePort; },
      getURL: (file) => `chrome-extension://test/${file}`,
      sendMessage(_message, callback) { callback?.(); }
    },
    storage: {
      local: { get(_key, callback) { callback({}); } },
      session: {
        get(key, callback) {
          if (key === null) {
            callback({ ...sessionData });
          } else {
            callback({ [key]: sessionData[key] });
          }
        },
        set(value, callback) {
          Object.assign(sessionData, value);
          callback();
        },
        remove(keys, callback) {
          for (const key of Array.isArray(keys) ? keys : [keys]) delete sessionData[key];
          callback();
        }
      }
    },
    webRequest: { onBeforeRequest: { addListener() {} } },
    tabs: { onRemoved: { addListener() {} } },
    downloads: {
      onChanged: { addListener() {} },
      search(_query, callback) { callback([]); }
    },
    notifications: { create() {} },
    action: {
      setBadgeText() {},
      setBadgeBackgroundColor() {}
    },
    offscreen: { createDocument: async () => {} }
  };
  const context = {
    chrome,
    console,
    setTimeout,
    URL,
    importScripts(...files) {
      for (const file of files) {
        const source = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
        vm.runInContext(source, context);
      }
    }
  };
  vm.createContext(context);
  const background = fs.readFileSync(path.join(__dirname, "..", "background.js"), "utf8");
  vm.runInContext(background, context);
  return { listener: listeners.message, nativePort };
}

test("acknowledges a native download when it starts, not when it finishes", async () => {
  const { listener, nativePort } = createBackgroundContext();
  let response;
  const keepChannelOpen = listener({
    type: "START_DOWNLOAD",
    url: "https://example.test/master.m3u8",
    videoType: "HLS",
    title: "Test video",
    requestId: "test-request",
    tabId: 11,
    pageUrl: "https://example.test/watch"
  }, {}, (value) => {
    response = value;
  });

  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(keepChannelOpen, true);
  assert.equal(response?.ok, true);
  assert.equal(response?.started, true);

  nativePort.onMessage.callback({ progress: 42 });
  await new Promise((resolve) => setTimeout(resolve, 10));
  let jobsResponse;
  const keepsQueryOpen = listener({
    type: "GET_DOWNLOAD_JOBS",
    tabId: 11
  }, {}, (value) => {
    jobsResponse = value;
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(keepsQueryOpen, true);
  assert.equal(jobsResponse?.jobs[0]?.requestId, "test-request");
  assert.equal(jobsResponse?.jobs[0]?.percent, 42);
  assert.equal(jobsResponse?.jobs[0]?.state, "downloading");

  nativePort.onMessage.callback({ ok: true, message: "done" });
});
