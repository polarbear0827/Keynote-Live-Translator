import { GeminiLiveClient } from "./js/gemini.js";
import { splitSentences } from "./js/text.js";
import { displayText, ensureZhConverter } from "./js/zh.js";
import { localRequest } from "./local.js";

let active;
let state = { phase: "idle" };
let captionTimer;
const zhReady = ensureZhConverter(chrome.runtime.getURL("vendor/opencc-cn2t.js"));

function send(message) {
  chrome.runtime.sendMessage(message).catch(() => {});
}

function publish() {
  clearTimeout(captionTimer);
  captionTimer = undefined;
  if (!active || state.phase !== "live") return;
  const sentence = splitSentences(displayText(active.caption, "zh")).at(-1) ?? "";
  const text = sentence.length > 90 ? `…${sentence.slice(-90)}` : sentence;
  if (text) send({ target: "overlay", tabId: state.tabId, phase: "live", text });
}

function setPhase(phase, note = "", tabId = state.tabId) {
  clearTimeout(captionTimer);
  captionTimer = undefined;
  state = { ...state, phase, note };
  send({ target: "badge", active: Boolean(active) });
  send({ target: "panel", state });
  if (Number.isInteger(tabId)) send({ target: "overlay", tabId, phase });
}

function stop(note = "", failed = false) {
  const run = active;
  const tabId = state.tabId;
  active = undefined;
  state = { ...state, tabId: undefined };
  if (run) {
    run.abort.abort();
    if (run.capture) run.capture.port.onmessage = null;
    run.stream?.getTracks().forEach((track) => track.stop());
    run.client?.close({ graceful: false }).catch(() => {});
    run.context?.close().catch(() => {});
  }
  setPhase(failed ? "error" : "idle", note, tabId);
}

function start({ streamId, tabId }) {
  if (active) throw new Error("請先停止目前的翻譯。");
  const run = { abort: new AbortController(), caption: "", captionAt: 0 };
  active = run;
  state = { ...state, tabId };
  setPhase("connecting");
  connect(run, streamId).catch((error) => {
    if (active === run) stop(error.message || "無法開始翻譯。", true);
  });
}

async function connect(run, streamId) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId } },
    video: false,
  }).catch(() => { throw new Error("Chrome 無法讀取此分頁的音訊。"); });
  if (active !== run) {
    stream.getTracks().forEach((track) => track.stop());
    return;
  }
  run.stream = stream;
  for (const track of stream.getAudioTracks()) {
    track.addEventListener("ended", () => {
      if (active === run) stop("分頁音訊已結束。");
    });
  }
  const context = run.context = new AudioContext({ latencyHint: "interactive" });
  const source = context.createMediaStreamSource(stream);
  source.connect(context.destination);

  const audioReady = async () => {
    let timer;
    try {
      await Promise.race([
        context.resume(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("Chrome 未允許音訊播放。請重新點擊工具列圖示後再試。")), 3000);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  };
  const [credentials] = await Promise.all([
    localRequest("token", { signal: run.abort.signal }),
    context.audioWorklet.addModule("js/pcm-worklet.js"),
    audioReady(), zhReady,
  ]);
  if (active !== run) return;

  const capture = run.capture = new AudioWorkletNode(context, "pcm-capture", {
    channelCount: 1, channelCountMode: "explicit", channelInterpretation: "speakers",
    numberOfInputs: 1, numberOfOutputs: 0,
  });
  // Live Translate returns speech and its transcript together; only consume the transcript.
  const client = run.client = new GeminiLiveClient({
    kind: "translate", playAudio: false,
    onEvent(event) {
      if (active !== run || event.type !== "output-delta") return;
      const now = performance.now();
      if (now - run.captionAt > 4500) run.caption = "";
      run.captionAt = now;
      run.caption = (run.caption + event.delta).slice(-360);
      captionTimer ??= setTimeout(publish, 100);
    },
    onState(phase) {
      if (active !== run) return;
      if (phase === "failed") stop("Gemini 連線已中斷。原聲已恢復，可以重新開始。", true);
      if (phase === "expiring") setPhase("live", "連線即將到期，屆時可重新開始。");
    },
  });
  try {
    await client.connect(credentials);
  } catch {
    throw new Error("無法建立 Gemini 即時翻譯連線。請檢查網路及模型使用權限。");
  }
  if (active !== run) return;
  capture.port.onmessage = ({ data }) => {
    if (active !== run || !client.isOpen) return;
    if (client.ws.bufferedAmount > 128 * 1024) {
      stop("網路太慢，已停止翻譯並恢復原聲。", true);
      return;
    }
    client.append(data.pcm);
  };
  source.connect(capture);
  setPhase("live");
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.target !== "audio" || sender.id !== chrome.runtime.id) return;
  try {
    if (message.type === "start") start(message);
    if (message.type === "stop") stop("已停止翻譯。");
    if (message.type === "stop-tab" && message.tabId === state.tabId) stop("來源分頁已關閉或重新載入。");
    respond(state);
  } catch (error) {
    respond({ error: error.message });
  }
});
