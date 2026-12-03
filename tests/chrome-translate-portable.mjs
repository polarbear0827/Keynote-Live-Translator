import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { EXTENSION_ORIGIN } from "../chrome-translate/server.mjs";

const zip = resolve(process.argv[2] ?? "");
assert.ok(zip.endsWith(".zip"), "Pass the packaged ZIP path.");
const scratch = await mkdtemp(join(tmpdir(), "Chrome portable 字幕 "));
const root = join(scratch, basename(zip, ".zip"));
const windows = process.platform === "win32";
const host = "http://127.0.0.1:8790";
const getHealth = () => fetch(`${host}/health`, { signal: AbortSignal.timeout(1000) }).catch(() => null);
let service;
let output = "";

try {
  if (windows) {
    // Windows tar.exe can lose non-ASCII destination paths under the runner's code page.
    execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
      "$ErrorActionPreference = 'Stop'; Expand-Archive -LiteralPath $env:KLT_ZIP -DestinationPath $env:KLT_EXTRACT"], {
      env: { ...process.env, KLT_ZIP: zip, KLT_EXTRACT: scratch },
    });
  } else {
    execFileSync("ditto", ["-x", "-k", zip, scratch]);
  }
  const manifest = await readFile(join(root, "extension", "manifest.json"), "utf8");
  assert.equal(manifest, await readFile(join(root, "chrome-translate", "manifest.json"), "utf8"));
  for (const file of ["START-HERE.txt", "runtime/LICENSE.txt", "extension/js/gemini.js", "extension/js/pcm-worklet.js", "extension/vendor/opencc-cn2t.js"]) {
    await access(join(root, file));
  }
  const node = join(root, "runtime", windows ? "node.exe" : "node");
  const info = JSON.parse(execFileSync(node, ["-p", "JSON.stringify({platform:process.platform,arch:process.arch,version:process.version})"], { encoding: "utf8" }));
  assert.equal(info.platform, process.platform);
  assert.equal(info.arch, process.arch);

  // Never treat a pre-existing service as a successful launch, or stop it during teardown.
  assert.equal(await getHealth(), null, "Port 8790 must be free before the release smoke test.");
  const env = { ...process.env };
  delete env.GEMINI_API_KEY;
  const [command, args] = windows
    ? [process.env.ComSpec || "cmd.exe", ["/d", "/c", "Start-Captions.cmd"]]
    : [join(root, "Start-Captions.command"), []];
  service = spawn(command, args, { env, cwd: windows ? root : scratch, stdio: ["ignore", "pipe", "pipe"] });
  let spawnError;
  service.on("error", (error) => { spawnError = error; });
  for (const stream of [service.stdout, service.stderr]) {
    stream.setEncoding("utf8").on("data", (chunk) => { output += chunk; });
  }

  let health;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (spawnError) throw spawnError;
    if (service.exitCode != null) break;
    health = await getHealth();
    if (health?.ok) break;
    await delay(100);
  }
  assert.equal(health?.ok, true, `The extracted launcher did not start the service.\n${output}`);
  assert.deepEqual(await health.json(), { service: "chrome-translate" });
  const status = await fetch(`${host}/status`, {
    method: "POST", headers: { Origin: EXTENSION_ORIGIN, "Content-Type": "application/json" }, body: "{}",
    signal: AbortSignal.timeout(3000),
  });
  assert.equal(status.status, 200);
  assert.deepEqual(await status.json(), { hasKey: false });
  console.log(`${info.platform}/${info.arch}: extracted ZIP launcher started the service using bundled Node.js ${info.version}.`);
} finally {
  if (service?.pid && service.exitCode == null && service.signalCode == null) {
    const exited = once(service, "exit");
    if (windows) execFileSync("taskkill", ["/PID", String(service.pid), "/T", "/F"], { stdio: "ignore" });
    else service.kill();
    await exited;
  }
  await rm(scratch, { recursive: true, force: true, maxRetries: 4 });
}
