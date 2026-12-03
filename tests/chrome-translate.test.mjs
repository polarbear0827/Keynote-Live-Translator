import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { createLocalServer, EXTENSION_ORIGIN } from "../chrome-translate/server.mjs";

const fakeKey = `AQ.${"x".repeat(30)}`;

async function listen(t, options) {
  const server = createLocalServer(options).listen(0, "127.0.0.1");
  t.after(() => { server.close(); server.closeAllConnections(); });
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  return (path, body = {}, origin = EXTENSION_ORIGIN) => fetch(base + path, {
    method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json", Origin: origin },
  });
}

test("Chrome token service rejects other web origins and supports in-memory key setup", async (t) => {
  const post = await listen(t);
  const foreign = await post("/key", { key: fakeKey }, "https://example.com");
  assert.equal(foreign.status, 403);
  assert.equal(foreign.headers.get("Access-Control-Allow-Origin"), null);
  assert.equal((await post("/token")).status, 401);
  assert.equal((await post("/key", { key: "invalid" })).status, 400);
  assert.deepEqual(await (await post("/key", { key: fakeKey })).json(), { hasKey: true });
  assert.deepEqual(await (await post("/status")).json(), { hasKey: true });
  assert.deepEqual(await (await post("/key", { key: "" })).json(), { hasKey: false });
  assert.equal((await post("/token")).status, 401);
});

test("Chrome token is single-use and locked to Gemini 4 speech and zh-Hant captions", async (t) => {
  const post = await listen(t, { apiKey: fakeKey, fetchImpl: async (url, request) => {
    assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/auth_tokens");
    assert.equal(request.headers["x-goog-api-key"], fakeKey);
    const body = JSON.parse(request.body);
    assert.equal(body.uses, 1);
    assert.equal(body.bidiGenerateContentSetup.model, "models/gemini-4-live-translate");
    assert.deepEqual(body.bidiGenerateContentSetup.generationConfig, {
      responseModalities: ["AUDIO"], translationConfig: { targetLanguageCode: "zh-Hant", echoTargetLanguage: true },
    });
    assert.deepEqual(body.bidiGenerateContentSetup.outputAudioTranscription, {});
    assert.ok(Date.parse(body.newSessionExpireTime) > Date.now());
    return Response.json({ name: "auth_tokens/fake" });
  } });
  const response = await post("/token", { model: "other-model" });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  const data = await response.text();
  assert.equal(JSON.parse(data).token, "auth_tokens/fake");
  assert.equal(JSON.parse(data).setup.model, "models/gemini-4-live-translate");
  assert.ok(!data.includes(fakeKey));
});

test("Chrome token service reports upstream refusals without leaking upstream secrets", async (t) => {
  const post = await listen(t, { apiKey: fakeKey, fetchImpl: async () =>
    Response.json({ error: { message: fakeKey } }, { status: 403 }) });
  const response = await post("/token");
  assert.equal(response.status, 502);
  const data = await response.text();
  assert.match(data, /403/);
  assert.ok(!data.includes(fakeKey));
});
