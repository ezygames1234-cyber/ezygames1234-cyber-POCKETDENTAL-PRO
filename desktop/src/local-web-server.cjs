"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const net = require("node:net");
const { spawn } = require("node:child_process");

const SAFE_PARENT_ENV_KEYS = new Set([
  "PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "TMPDIR",
  "USERPROFILE", "HOME", "APPDATA", "LOCALAPPDATA", "HOMEDRIVE", "HOMEPATH",
  "COMSPEC", "PATHEXT", "PROCESSOR_ARCHITECTURE", "PROCESSOR_IDENTIFIER",
  "NUMBER_OF_PROCESSORS", "OS", "LANG", "LC_ALL", "LC_CTYPE", "TZ", "USER",
  "LOGNAME", "XDG_RUNTIME_DIR"
]);
const SAFE_OVERRIDE_ENV_KEYS = new Set([
  "POCKETDENTAL_DESKTOP_MODE",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY"
]);

function buildChildEnvironment(parentEnvironment, overrides, port) {
  const environment = {};
  for (const [key, value] of Object.entries(parentEnvironment || {})) {
    if (SAFE_PARENT_ENV_KEYS.has(key.toUpperCase()) && typeof value === "string") environment[key] = value;
  }
  for (const [key, value] of Object.entries(overrides || {})) {
    if (SAFE_OVERRIDE_ENV_KEYS.has(key.toUpperCase()) && typeof value === "string") environment[key] = value;
  }
  Object.assign(environment, {
    ELECTRON_RUN_AS_NODE: "1", NODE_ENV: "production", HOSTNAME: "127.0.0.1",
    PORT: String(port), NEXT_TELEMETRY_DISABLED: "1"
  });
  return environment;
}

function resolveWebBundleDirectory(options) {
  if (!options || typeof options.desktopDirectory !== "string") {
    throw new TypeError("desktopDirectory is required.");
  }
  if (options.isPackaged) {
    if (typeof options.resourcesPath !== "string") throw new TypeError("resourcesPath is required for packaged builds.");
    return path.join(options.resourcesPath, "web");
  }
  return path.join(options.desktopDirectory, "build", "web");
}

function reserveLoopbackPort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = address && typeof address === "object" ? address.port : null;
      server.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

function waitForHttpServer(url, child, timeoutMs) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    let settled = false;
    let timer;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.removeListener("exit", onExit);
      child.removeListener("error", onError);
      error ? reject(error) : resolve();
    };
    const onExit = (code, signal) => finish(new Error(`Local POCKETDENTAL web server exited before becoming ready (code ${code}, signal ${signal || "none"}).`));
    const onError = (error) => finish(new Error(`Could not start the local POCKETDENTAL PRO web server: ${error.message}`));
    child.once("exit", onExit);
    child.once("error", onError);

    const poll = () => {
      if (settled) return;
      if (Date.now() - startedAt >= timeoutMs) {
        finish(new Error("Timed out waiting for the local POCKETDENTAL PRO web server."));
        return;
      }
      const request = http.get(url, (response) => {
        const statusCode = response.statusCode || 0;
        response.resume();
        if (statusCode >= 500) {
          timer = setTimeout(poll, 250);
          return;
        }
        if (statusCode >= 400) {
          finish(new Error(`The local POCKETDENTAL PRO workspace route returned HTTP ${statusCode}.`));
          return;
        }
        finish();
      });
      request.setTimeout(1200, () => request.destroy());
      request.once("error", () => {
        if (!settled) timer = setTimeout(poll, 250);
      });
    };
    poll();
  });
}

function terminateChildAndWait(child, timeoutMs = 5000) {
  if (!child || child.exitCode != null || child.signalCode != null) return Promise.resolve();
  // Test doubles do not have an operating-system process to wait for.
  if (typeof child.pid !== "number") {
    if (!child.killed) {
      try { child.kill(); } catch (_) { /* Preserve the startup error. */ }
    }
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    let timer;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.removeListener("exit", finish);
      resolve();
    };
    child.once("exit", finish);
    timer = setTimeout(finish, timeoutMs);
    if (!child.killed) {
      try {
        child.kill();
      } catch (_) {
        // The original startup error is more useful; the bounded wait still applies.
      }
    }
    if (child.exitCode != null || child.signalCode != null) finish();
  });
}

async function startLocalWebServer(options = {}) {
  const bundleDirectory = options.bundleDirectory;
  if (typeof bundleDirectory !== "string" || !fs.existsSync(path.join(bundleDirectory, "server.js"))) {
    throw new Error("The standalone POCKETDENTAL PRO web bundle is missing. Run npm run build:web from desktop before launching the integrated desktop app.");
  }

  const port = await reserveLoopbackPort();
  const origin = `http://127.0.0.1:${port}`;
  const executable = options.executable || process.env.npm_node_execpath || process.execPath;
  const spawnProcess = options.spawn || spawn;
  const child = spawnProcess(executable, [path.join(bundleDirectory, "server.js")], {
    cwd: bundleDirectory,
    env: buildChildEnvironment(process.env, options.env, port),
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true
  });

  let stopped = false;
  let childOutput = "";
  const appendChildOutput = (stream, chunk) => {
    childOutput = (childOutput + `[${stream}] ${String(chunk)}`).slice(-8000);
  };
  if (child.stdout) child.stdout.on("data", (chunk) => appendChildOutput("stdout", chunk));
  if (child.stderr) child.stderr.on("data", (chunk) => appendChildOutput("stderr", chunk));
  const reportRuntimeError = (error) => {
    if (typeof options.onError === "function") options.onError(error);
  };
  try {
    // The root route is the cloud/Supabase app and intentionally fails in desktop mode.
    // Probe the local-first workspace route actually loaded by the Electron window.
    await waitForHttpServer(new URL("/desktop", origin).toString(), child, options.timeoutMs || 30000);
  } catch (error) {
    // On Windows, kill() is asynchronous. Wait for the child to exit before
    // allowing callers to remove its bundle/temp directory or retry startup.
    await terminateChildAndWait(child, options.stopTimeoutMs || 5000);
    if (childOutput) error.message += `\nLocal web-server output:\n${childOutput}`;
    throw error;
  }

  child.on("error", reportRuntimeError);

  return {
    origin,
    child,
    stop() {
      if (stopped) return Promise.resolve();
      stopped = true;
      return terminateChildAndWait(child, options.stopTimeoutMs || 5000);
    }
  };
}

module.exports = {
  resolveWebBundleDirectory,
  buildChildEnvironment,
  reserveLoopbackPort,
  startLocalWebServer
};
