import assert from "node:assert/strict";
import { once } from "node:events";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { createLocalServer, EXTENSION_ORIGIN } from "../chrome-translate/server.mjs";

const require = createRequire(new URL("../build/browser-smoke/package.json", import.meta.url));
const { launch } = require("puppeteer-core");
const scratch = await mkdtemp(join(tmpdir(), "Chrome 字幕 "));
const extensionPath = join(scratch, "extension");
let tokenRequested = false;
let releaseToken;
const tokenGate = new Promise((resolve) => { releaseToken = resolve; });
const broker = createLocalServer({ fetchImpl: async () => {
  tokenRequested = true;
  await tokenGate;
  return Response.json({ name: "auth_tokens/local-smoke" });
} });
const fixture = createServer((_, res) => {
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><title>Audio fixture</title><video width="640" height="360"></video><button id="play">Play</button>
    <script>document.querySelector('#play').onclick = () => {
      const audio = new AudioContext();
      const oscillator = audio.createOscillator();
      const volume = audio.createGain();
      volume.gain.value = 0.02;
      oscillator.connect(volume).connect(audio.destination);
      oscillator.start();
    };</script>`);
});

async function waitFor(check, label) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const value = await check();
    if (value) return value;
    await delay(100);
  }
  throw new Error(`Timed out while waiting for ${label}`);
}

async function openPopup(browser, page, extension) {
  await page.triggerExtensionAction(extension);
  const target = await browser.waitForTarget((candidate) => candidate.url() === `${EXTENSION_ORIGIN}/panel.html`, { timeout: 10_000 });
  return target.asPage();
}

let browser;
try {
  const ready = [once(broker, "listening"), once(fixture, "listening")];
  broker.listen(0, "127.0.0.1");
  fixture.listen(0, "127.0.0.1");
  await Promise.all(ready);
  await cp(new URL("../build/chrome-translate/", import.meta.url), extensionPath, { recursive: true });
  // The isolated browser test must not read or replace the user's local token service.
  for (const name of ["manifest.json", "local.js"]) {
    const path = join(extensionPath, name);
    const content = await readFile(path, "utf8");
    await writeFile(path, content.replaceAll(":8790", `:${broker.address().port}`));
  }
  browser = await launch({
    channel: "chrome", pipe: true, enableExtensions: true, headless: false, defaultViewport: null,
    args: ["--no-first-run", "--disable-background-networking", "--window-size=1000,800"],
  });
  const extension = await browser.installExtension(extensionPath);
  assert.equal(`chrome-extension://${extension.id}`, EXTENSION_ORIGIN);
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${fixture.address().port}/`);
  await page.bringToFront();
  await page.click("#play");
  const videoWidth = await page.$eval("video", (video) => video.clientWidth);

  const popup = await openPopup(browser, page, extension);
  popup.setDefaultTimeout(10_000);
  await popup.waitForSelector("#key", { visible: true });
  assert.equal(await popup.evaluate(() => innerWidth), 300);
  await popup.type("#key", `AQ.${"test".repeat(8)}`);
  await popup.click("#save");
  await popup.waitForSelector("#toggle:enabled");
  await popup.click("#toggle");

  await waitFor(() => tokenRequested, "tab capture and a token request");
  const offscreen = await browser.waitForTarget((target) => target.url() === `${EXTENSION_ORIGIN}/offscreen.html`, { timeout: 10_000 });
  const cdp = await offscreen.createCDPSession();
  const result = await cdp.send("Runtime.evaluate", { expression: `
    globalThis.capturedAudio = false;
    globalThis.WebSocket = class {
      bufferedAmount = 0;
      readyState = 0;
      constructor() { setTimeout(() => { this.readyState = 1; this.onopen(); }, 0); }
      receive(message) { this.onmessage({ data: JSON.stringify(message) }); }
      send(data) {
        const message = JSON.parse(data);
        if (message.setup) {
          if (message.setup.model !== 'models/gemini-4-live-translate') throw Error('Unexpected model');
          setTimeout(() => this.receive({ setupComplete: {} }), 0);
        }
        const audio = message.realtimeInput?.audio;
        if (!audio || capturedAudio || audio.mimeType !== 'audio/pcm;rate=16000') return;
        const bytes = Uint8Array.from(atob(audio.data), (char) => char.charCodeAt(0));
        if (bytes.length !== 3200 || !new Int16Array(bytes.buffer).some((value) => Math.abs(value) > 20)) return;
        capturedAudio = true;
        this.receive({ serverContent: { outputTranscription: { text: '这里有即时翻译。' } } });
      }
      close() { this.readyState = 3; this.onclose?.({}); }
    };
  ` });
  assert.equal(result.exceptionDetails, undefined);
  releaseToken();

  const workerTarget = await browser.waitForTarget((target) => target.url() === `${EXTENSION_ORIGIN}/background.js`, { timeout: 10_000 });
  const worker = await workerTarget.worker();
  const sourceUrl = page.url();
  await waitFor(() => worker.evaluate(async (sourceUrl) => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.url !== sourceUrl) return false;
    const [result] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => {
      const host = document.querySelector("[data-klt-caption-overlay]");
      const subtitle = host && chrome.dom.openOrClosedShadowRoot(host).querySelector(".text");
      return subtitle?.textContent;
    } });
    return result.result === "這裡有即時翻譯。";
  }, sourceUrl), "Traditional Chinese captions from captured audio");
  assert.equal(await page.$eval("video", (video) => video.clientWidth), videoWidth);
  console.log(`${process.platform}: tab audio captured as 16 kHz PCM; floating Traditional Chinese captions rendered without resizing the video.`);

  const stopPopup = await openPopup(browser, page, extension);
  stopPopup.setDefaultTimeout(10_000);
  await stopPopup.waitForFunction(() => document.querySelector("#toggle")?.textContent === "停止字幕");
  await stopPopup.click("#toggle");
  await waitFor(() => worker.evaluate(async () => (await chrome.tabCapture.getCapturedTabs())
    .every(({ status }) => status !== "active" && status !== "pending")), "tab capture to stop");
  console.log(`${process.platform}: stop released the tab capture.`);
} finally {
  releaseToken();
  try {
    await browser?.close();
  } finally {
    for (const server of [broker, fixture]) {
      server.closeAllConnections();
      server.close();
    }
    await rm(scratch, { recursive: true, force: true, maxRetries: 4 });
  }
}
