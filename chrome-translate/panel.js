import { localRequest } from "./local.js";

const $ = (id) => document.getElementById(id);
const saved = { reachable: false, hasKey: false };
let state = { phase: "idle" };
let pending = false;
let editingKey = false;
const copy = { idle: "待機", connecting: "連線中", live: "翻譯中", error: "已中斷" };

async function command(type, fields) {
  const result = await chrome.runtime.sendMessage({ target: "controller", type, ...fields });
  if (result?.error) throw new Error(result.error);
  return result;
}

function say(id, text) {
  const element = $(id);
  element.textContent = text || "";
  element.hidden = !text;
}

function isActive() {
  return state.phase === "connecting" || state.phase === "live";
}

function render() {
  const active = isActive();
  const status = $("status");
  status.dataset.phase = state.phase;
  status.lastChild.nodeValue = copy[state.phase];
  const toggle = $("toggle");
  toggle.textContent = active ? "停止字幕" : "開啟字幕";
  toggle.classList.toggle("start", !active);
  toggle.disabled = pending || (!active && (editingKey || !saved.hasKey));
  $("save").disabled = editingKey || pending || active;
  $("forget").disabled = editingKey || pending || active || !saved.hasKey;
  $("key").disabled = active;
  $("connection").textContent = saved.hasKey ? "金鑰已設定" : saved.reachable ? "未設定金鑰" : "未連線";
  say("notice", state.note || (!saved.reachable ? "無法連上本機服務（127.0.0.1:8790）。" : ""));
}

async function refresh() {
  try {
    Object.assign(saved, await localRequest("status"), { reachable: true });
  } catch {
    Object.assign(saved, { reachable: false, hasKey: false });
  }
  render();
}

async function control(type) {
  pending = true;
  render();
  try {
    let fields;
    if (type === "start") {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!Number.isInteger(tab?.id)) throw new Error("找不到目前分頁。");
      fields = { tabId: tab.id };
    }
    state = await command(type, fields);
    if (state.phase !== "error") window.close();
  } catch (error) {
    state = { ...state, phase: "error", note: error.message };
  } finally {
    pending = false;
    render();
  }
}

async function saveKey(forget) {
  if (editingKey) return;
  const input = $("key");
  editingKey = true;
  say("key-feedback", "");
  render();
  try {
    Object.assign(saved, await localRequest("key", { body: { key: forget ? "" : input.value.trim() } }), { reachable: true });
    input.value = "";
    say("key-feedback", forget ? "已清除金鑰。" : "金鑰已套用，開始翻譯時會連線驗證。");
  } catch (error) {
    say("key-feedback", error.message);
  } finally {
    editingKey = false;
    render();
  }
}

$("toggle").addEventListener("click", () => control(isActive() ? "stop" : "start"));
$("key-form").addEventListener("submit", (event) => { event.preventDefault(); saveKey(false); });
$("forget").addEventListener("click", () => saveKey(true));
window.addEventListener("focus", refresh);
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.target === "panel" && sender.url === chrome.runtime.getURL("offscreen.html")) {
    state = message.state;
    render();
  }
});

Promise.all([refresh(), command("state").then((current) => { state = current; }).catch(() => {})]).then(() => {
  $("settings").open = !saved.hasKey;
  render();
});
