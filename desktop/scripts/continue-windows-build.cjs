"use strict";

// Reliable, logged Windows build pipeline. Only transient network/download failures
// are retried; source, test, type, and packaging errors are never hidden or bypassed.
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const repoRoot = path.resolve(root, "..");
const logDir = path.join(root, "build-logs");
const logFile = path.join(logDir, "windows-build.log");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const transientFailure = /ECONNRESET|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|socket hang up|network timeout|HTTP (?:502|503|504)|status code 5(?:02|03|04)/i;

fs.mkdirSync(logDir, { recursive: true });
fs.writeFileSync(logFile, [
  "POCKETDENTAL PRO Windows build pipeline",
  `Started: ${new Date().toISOString()}`,
  `Node: ${process.version}`,
  `Platform: ${process.platform} ${process.arch}`,
  ""
].join(os.EOL));

function log(message) {
  const line = `[${new Date().toISOString()}] ${message}`;
  console.log(line);
  fs.appendFileSync(logFile, line + os.EOL);
}

function runStage(name, command, args, env = process.env) {
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    log(`START ${name} (attempt ${attempt}/2)`);
    const result = spawnSync(command, args, {
      cwd: root,
      env: { ...env, CSC_IDENTITY_AUTO_DISCOVERY: "false" },
      encoding: "utf8",
      maxBuffer: 20 * 1024 * 1024,
      // Bound every child process so a stuck Electron/packaging process cannot
      // consume an entire hosted Windows runner without a diagnostic failure.
      timeout: /Electron/.test(name) ? 180000 : /NSIS|packaging/i.test(name) ? 1200000 : 900000,
      killSignal: "SIGTERM",
      shell: process.platform === "win32"
    });
    const output = [result.stdout, result.stderr].filter(Boolean).join("");
    if (output) {
      process.stdout.write(output);
      fs.appendFileSync(logFile, output + (output.endsWith(os.EOL) ? "" : os.EOL));
    }
    if (result.error) {
      const reason = result.error.code === "ETIMEDOUT" ? `exceeded its bounded timeout (${/Electron/.test(name) ? "3" : /NSIS|packaging/i.test(name) ? "20" : "15"} minutes)` : result.error.message;
      log(`FAIL ${name}: ${reason}`);
      throw new Error(`${name} could not start. See ${logFile}`);
    }
    if (result.status === 0) {
      log(`PASS ${name}`);
      return;
    }
    const details = output || `Exit code: ${result.status}`;
    if (attempt === 1 && transientFailure.test(details)) {
      log(`TRANSIENT FAILURE in ${name}; waiting 5 seconds before one safe retry.`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000);
      continue;
    }
    log(`FAIL ${name}: exit ${result.status}. No unsafe auto-fix or skip was attempted.`);
    throw new Error(`${name} failed (exit ${result.status}). Review ${logFile}; later release steps were stopped.`);
  }
}

try {
  runStage("desktop source checks", npm, ["run", "check"]);
  runStage("automated desktop tests", npm, ["test"]);
  // Run the main-process IPC workflow before staging the Next.js bundle. Once
  // build/web/server.js exists, main.cjs intentionally launches the integrated
  // web shell; that renderer has a different hydration lifecycle from the
  // legacy fixture used by this IPC smoke test. The separate web-shell smoke
  // below validates the staged /desktop route after the bundle is built.
  runStage("Electron main-process clinic workflow smoke test", npx, ["electron", "tests/electron-app-smoke.cjs"]);
  runStage("Next.js standalone web build and staging", npm, ["run", "build:web"], {
    ...process.env,
    POCKETDENTAL_DESKTOP_BUILD: "1",
    NEXT_TELEMETRY_DISABLED: "1"
  });

  const server = path.join(root, "build", "web", "server.js");
  const staticAssets = path.join(root, "build", "web", ".next", "static");
  if (!fs.existsSync(server) || !fs.existsSync(staticAssets)) {
    throw new Error("Staged Next.js standalone server or static assets are missing.");
  }
  log("PASS staged real Next.js web application");

  // The legacy IPC fixture above must run before the web bundle is staged.
  // After staging, validate the actual /desktop route through Electron and the
  // local Next.js server; do not rerun the legacy-renderer fixture against the
  // new web-shell renderer.
  runStage("Electron staged Next.js /desktop web-shell smoke test", npx, ["electron", "tests/electron-web-shell-smoke.cjs"]);
  runStage("Electron native encrypted SQLite smoke test", npx, ["electron", "tests/electron-sqlite-smoke.cjs"]);
  runStage("Windows protected-key storage and encrypted database smoke test", npx, ["electron", "tests/electron-key-storage-smoke.cjs"]);
  runStage("x64 NSIS installer packaging", npx, ["electron-builder", "--win", "nsis", "--x64"]);
  runStage("Packaged Windows local web-server startup and /desktop HTTP smoke test", process.execPath, ["tests/packaged-web-server-smoke.cjs"]);

  const unpackedNextRuntime = path.join(root, "release", "win-unpacked", "resources", "web", "node_modules", "next", "package.json");
  if (!fs.existsSync(unpackedNextRuntime)) {
    throw new Error("Packaged Windows application is missing resources/web/node_modules/next/package.json; refusing to publish an installer that cannot start its local web server.");
  }
  log(`PASS packaged Next.js runtime ${JSON.parse(fs.readFileSync(unpackedNextRuntime, "utf8")).version}`);
  const unpackedStyledJsx = path.join(root, "release", "win-unpacked", "resources", "web", "node_modules", "styled-jsx", "package.json");
  if (!fs.existsSync(unpackedStyledJsx)) {
    throw new Error("Packaged Windows application is missing resources/web/node_modules/styled-jsx/package.json; refusing to publish an installer that cannot start its local web server.");
  }
  log(`PASS packaged styled-jsx runtime ${JSON.parse(fs.readFileSync(unpackedStyledJsx, "utf8")).version}`);
  const unpackedSwcHelpers = path.join(root, "release", "win-unpacked", "resources", "web", "node_modules", "@swc", "helpers", "package.json");
  if (!fs.existsSync(unpackedSwcHelpers)) {
    throw new Error("Packaged Windows application is missing resources/web/node_modules/@swc/helpers/package.json; refusing to publish an installer that cannot start its local web server.");
  }
  log(`PASS packaged @swc/helpers runtime ${JSON.parse(fs.readFileSync(unpackedSwcHelpers, "utf8")).version}`);

  const releaseDir = path.join(root, "release");
  const installers = fs.existsSync(releaseDir)
    ? fs.readdirSync(releaseDir).filter(name => name.toLowerCase().endsWith(".exe"))
    : [];
  if (installers.length === 0) throw new Error("Packaging finished without producing a Windows .exe.");
  for (const name of installers) {
    const file = path.join(releaseDir, name);
    const size = fs.statSync(file).size;
    if (size < 1024 * 1024) throw new Error(`Installer is unexpectedly small: ${name}`);
    log(`VERIFIED INSTALLER ${name} (${(size / 1024 / 1024).toFixed(1)} MB)`);
  }
  log("SUCCESS: Windows installer pipeline completed.");
  log(`Log file: ${logFile}`);
} catch (error) {
  log(`PIPELINE STOPPED: ${error.message}`);
  process.exitCode = 1;
}
