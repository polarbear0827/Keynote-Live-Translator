import { copyFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const out = new URL("../build/chrome-translate/", import.meta.url);
const publicDir = new URL("../public/", import.meta.url);
const extension = ["manifest.json", "background.js", "local.js", "offscreen.html", "offscreen.js", "overlay.js", "panel.html", "panel.js", "panel.css"];
const shared = [
  "js/gemini.js", "js/realtime.js", "js/pcm-processor.js", "js/pcm-worklet.js",
  "js/text.js", "js/zh.js", "vendor/opencc-cn2t.js", "icons/logo-64.png",
];

await mkdir(out, { recursive: true });
await Promise.all(["js/", "vendor/", "icons/"].map((dir) => mkdir(new URL(dir, out), { recursive: true })));
await Promise.all([
  ...extension.map((path) => copyFile(new URL(path, import.meta.url), new URL(path, out))),
  ...shared.map((path) => copyFile(new URL(path, publicDir), new URL(path, out))),
]);
console.log(`Chrome 擴充功能：${fileURLToPath(out)}`);
