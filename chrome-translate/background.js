const offscreenUrl = chrome.runtime.getURL("offscreen.html");
const panelUrl = chrome.runtime.getURL("panel.html");
const idle = { phase: "idle" };
let creating;
let starting = false;

function offscreenContexts() {
  return chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"], documentUrls: [offscreenUrl] });
}

async function ensureOffscreen() {
  if ((await offscreenContexts()).length) return;
  creating ??= chrome.offscreen.createDocument({
    url: "offscreen.html",
    reasons: ["USER_MEDIA"],
    justification: "Translate audio from the selected tab into captions while preserving its original audio.",
  }).finally(() => { creating = undefined; });
  await creating;
}

function audio(type, data = {}) {
  return chrome.runtime.sendMessage({ target: "audio", type, ...data });
}

async function handlePanel(message) {
  if (message.type === "start") {
    if (starting) throw new Error("正在啟動翻譯。");
    starting = true;
    try {
      await ensureOffscreen();
      if ((await audio("state")).tabId != null) throw new Error("請先停止目前的翻譯。");
      let streamId;
      try {
        await chrome.scripting.executeScript({ target: { tabId: message.tabId }, files: ["overlay.js"] });
        streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: message.tabId });
      } catch {
        throw new Error("無法擷取這個分頁。請切回要翻譯的網頁，點一下工具列的擴充功能圖示再試。");
      }
      const result = await audio("start", { streamId, tabId: message.tabId });
      if (result.error) throw new Error(result.error);
      return result;
    } finally {
      starting = false;
    }
  }
  if ((await offscreenContexts()).length) return audio(message.type);
  return idle;
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.target === "controller" && sender.url === panelUrl) {
    handlePanel(message).then(respond, (error) => respond({ error: error.message }));
    return true;
  }
  if (message.target === "badge" && sender.url === offscreenUrl) {
    chrome.action.setBadgeBackgroundColor({ color: "#16765d" }).catch(() => {});
    chrome.action.setBadgeText({ text: message.active ? "ON" : "" }).catch(() => {});
  }
  if (message.target === "overlay" && sender.url === offscreenUrl && Number.isInteger(message.tabId)) {
    const { phase, text = "" } = message;
    chrome.tabs.sendMessage(message.tabId, { target: "captions", phase, text }, { frameId: 0 }).catch(() => {});
  }
});

async function stopTab(tabId) {
  if ((await offscreenContexts()).length) await audio("stop-tab", { tabId });
}

chrome.tabs.onRemoved.addListener((tabId) => stopTab(tabId).catch(() => {}));
chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === "loading") stopTab(tabId).catch(() => {});
});
