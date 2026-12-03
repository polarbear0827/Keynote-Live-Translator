import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmod, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildExtension } from "./build.mjs";

const NODE_VERSION = "v24.23.0";
// From https://nodejs.org/dist/v24.23.0/SHASUMS256.txt. Pin the bytes independently of each download.
const targets = {
  "darwin-arm64": ["macos-arm64", "darwin-arm64", "tar.gz", "fceeebf57c1f4f18aa6aa92114e60e3a55fa8a31210fffac52a2886b24a957c6"],
  "darwin-x64": ["macos-x64", "darwin-x64", "tar.gz", "fea7684ed898b204119a840a8283e7062eb61c5a185c1965996d2ebfc36ef666"],
  "win32-x64": ["windows-x64", "win-x64", "zip", "7f8cb5585b380e593928948c25f94dedea987f5f5a8d51fbbf3b2a1511cc8772"],
};

const target = targets[`${process.platform}-${process.arch}`];
assert.ok(target, "Use a supported native Windows or macOS runner to package the extension.");
const [label, nodeTarget, extension, expectedHash] = target;
const { version } = JSON.parse(await readFile(new URL("manifest.json", import.meta.url), "utf8"));
if (process.env.GITHUB_REF_TYPE === "tag") assert.equal(process.env.GITHUB_REF_NAME, `chrome-v${version}`);

const scratch = await mkdtemp(join(tmpdir(), "chrome-captions-package-"));
const name = `ChromeLiveCaptions-v${version}-${label}`;
const root = join(scratch, name);
const releaseDir = fileURLToPath(new URL("../build/chrome-release/", import.meta.url));
const zip = join(releaseDir, `${name}.zip`);
const windows = process.platform === "win32";
const tar = windows ? join(process.env.SystemRoot, "System32", "tar.exe") : "/usr/bin/tar";
const runtime = windows ? "node.exe" : "node";
const launcher = windows ? "Start-Captions.cmd" : "Start-Captions.command";

try {
  await Promise.all(["runtime", "chrome-translate", "server"].map((dir) => mkdir(join(root, dir), { recursive: true })));
  await buildExtension(pathToFileURL(`${join(root, "extension")}${sep}`));
  for (const file of ["chrome-translate/manifest.json", "chrome-translate/server.mjs", "chrome-translate/local.js", "server/gemini.mjs", "server/realtime.mjs"]) {
    await copyFile(new URL(`../${file}`, import.meta.url), join(root, file));
  }
  await writeFile(join(root, "package.json"), '{"type":"module","private":true}\n');
  await copyFile(new URL("portable/START-HERE.txt", import.meta.url), join(root, "START-HERE.txt"));
  const script = await readFile(new URL(`portable/${launcher}`, import.meta.url), "utf8");
  await writeFile(join(root, launcher), windows ? script.replace(/\r?\n/g, "\r\n") : script);

  const nodeDir = `node-${NODE_VERSION}-${nodeTarget}`;
  const filename = `${nodeDir}.${extension}`;
  const response = await fetch(`https://nodejs.org/dist/${NODE_VERSION}/${filename}`, { signal: AbortSignal.timeout(120_000), redirect: "error" });
  assert.ok(response.ok, `Node.js official download failed: HTTP ${response.status}`);
  const archive = Buffer.from(await response.arrayBuffer());
  assert.equal(createHash("sha256").update(archive).digest("hex"), expectedHash, "Node.js archive SHA-256 mismatch");
  const upstreamZip = join(scratch, filename);
  await writeFile(upstreamZip, archive);
  const runtimeMember = windows ? `${nodeDir}/node.exe` : `${nodeDir}/bin/node`;
  execFileSync(tar, ["-xf", upstreamZip, "-C", scratch, runtimeMember, `${nodeDir}/LICENSE`], { stdio: "inherit" });
  await copyFile(join(scratch, runtimeMember), join(root, "runtime", runtime));
  await copyFile(join(scratch, nodeDir, "LICENSE"), join(root, "runtime", "LICENSE.txt"));
  if (!windows) {
    await chmod(join(root, launcher), 0o755);
    await chmod(join(root, "runtime", runtime), 0o755);
  }
  await mkdir(releaseDir, { recursive: true });
  execFileSync(tar, ["-a", "-cf", zip, "-C", scratch, name], { stdio: "inherit" });
  console.log(zip);
} finally {
  await rm(scratch, { recursive: true, force: true, maxRetries: 4 });
}
