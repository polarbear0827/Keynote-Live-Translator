import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { GEMINI, buildGeminiTokenRequest, parseGeminiToken, validateGeminiKeyFormat } from "../server/gemini.mjs";
import { LOCAL_ORIGIN } from "./local.js";

const manifest = JSON.parse(readFileSync(new URL("manifest.json", import.meta.url), "utf8"));
const digest = createHash("sha256").update(Buffer.from(manifest.key, "base64")).digest("hex").slice(0, 32);
export const EXTENSION_ORIGIN = `chrome-extension://${digest.replace(/./g, (digit) => String.fromCharCode(97 + Number.parseInt(digit, 16)))}`;
const tokenConfig = { gemini: { tokenTtlSeconds: 1800, newSessionSeconds: 60 } };
const setup = {
  model: "models/gemini-4-live-translate",
  generationConfig: {
    responseModalities: ["AUDIO"],
    translationConfig: { targetLanguageCode: "zh-Hant", echoTargetLanguage: true },
  },
  outputAudioTranscription: {},
};

export function createLocalServer({ apiKey = "", fetchImpl = fetch } = {}) {
  let key = apiKey ? validateGeminiKeyFormat(apiKey) : "";
  return createServer({ requestTimeout: 15_000 }, async (req, res) => {
    const send = (status, data) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      res.end(JSON.stringify(data));
    };
    const host = `127.0.0.1:${req.socket.localPort}`;
    if (req.headers.host !== host) return send(403, { error: "只接受本機連線。" });
    if (req.method === "GET" && req.url === "/health") return send(200, { service: "chrome-translate" });
    if (req.headers.origin !== EXTENSION_ORIGIN) return send(403, { error: "只接受本機翻譯擴充功能的請求。" });
    res.setHeader("Access-Control-Allow-Origin", EXTENSION_ORIGIN);
    res.setHeader("Vary", "Origin");
    if (req.method === "OPTIONS") {
      res.writeHead(204, { "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type" });
      return res.end();
    }
    if (req.method !== "POST" || req.headers["content-type"] !== "application/json") {
      return send(415, { error: "請使用 JSON POST。" });
    }
    let body;
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 4096) {
          send(413, { error: "請求太大。" });
          return;
        }
        chunks.push(chunk);
      }
      body = JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      return send(400, { error: "無法讀取請求。" });
    }
    if (req.url === "/status") return send(200, { hasKey: Boolean(key) });
    if (req.url === "/key") {
      try {
        key = body?.key === "" ? "" : validateGeminiKeyFormat(body?.key);
        return send(200, { hasKey: Boolean(key) });
      } catch (error) {
        return send(400, { error: error.message });
      }
    }
    if (req.url !== "/token") return send(404, { error: "找不到這個端點。" });
    if (!key) return send(401, { error: "請先在側邊欄設定 Gemini API 金鑰。" });
    try {
      const response = await fetchImpl(`${GEMINI}/auth_tokens`, {
        method: "POST",
        headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify(buildGeminiTokenRequest(setup, tokenConfig, Date.now())),
        signal: AbortSignal.timeout(10_000),
        redirect: "error",
      });
      if (!response.ok) {
        const code = response.status;
        const detail = code === 401 || code === 403 ? "請確認金鑰與模型使用權限。"
          : code === 429 ? "請檢查 Gemini API 配額。" : "請確認 Gemini API 專案能使用 Gemini 4 Live Translate。";
        return send(502, { error: `Gemini 無法核發短效權杖（HTTP ${code}）。${detail}` });
      }
      return send(200, { token: parseGeminiToken(await response.json()), setup });
    } catch (error) {
      return send(502, { error: error.name === "TimeoutError" ? "Gemini 權杖請求逾時。" : "無法取得 Gemini 短效權杖。" });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createLocalServer({ apiKey: process.env.GEMINI_API_KEY }).listen(Number(new URL(LOCAL_ORIGIN).port), "127.0.0.1", () => {
    console.log(`Chrome 即時翻譯本機服務：${LOCAL_ORIGIN}`);
  });
}
