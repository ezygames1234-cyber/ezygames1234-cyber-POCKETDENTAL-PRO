"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const {
  resolveWebBundleDirectory,
  reserveLoopbackPort,
  startLocalWebServer
} = require("../src/local-web-server.cjs");

test("development builds resolve the staged web bundle inside desktop/build", () => {
  assert.equal(
    resolveWebBundleDirectory({ isPackaged: false, desktopDirectory: "C:/repo/desktop" }),
    path.join("C:/repo/desktop", "build", "web")
  );
});

test("packaged builds resolve web resources beside the installed executable", () => {
  assert.equal(
    resolveWebBundleDirectory({ isPackaged: true, resourcesPath: "C:/Program Files/POCKETDENTAL/resources", desktopDirectory: "ignored" }),
    path.join("C:/Program Files/POCKETDENTAL/resources", "web")
  );
});

test("web bundle resolution rejects missing required paths", () => {
  assert.throws(() => resolveWebBundleDirectory({ isPackaged: true, desktopDirectory: "desktop" }), /resourcesPath/);
});

test("loopback port reservation returns an available TCP port", async () => {
  const port = await reserveLoopbackPort();
  assert.ok(Number.isInteger(port));
  assert.ok(port > 0 && port <= 65535);
});

test("local web server refuses to start without a built standalone bundle", async () => {
  await assert.rejects(
    startLocalWebServer({ bundleDirectory: path.join(__dirname, "missing-web-bundle") }),
    /standalone POCKETDENTAL PRO web bundle is missing/
  );
});


test("local web server launches a staged Node web bundle and serves over loopback", async () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const http = require("node:http");
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-web-shell-"));
  const bundleDirectory = path.join(temporaryRoot, "web");
  fs.mkdirSync(bundleDirectory, { recursive: true });
  fs.writeFileSync(path.join(bundleDirectory, "server.js"), [
    "const http = require('node:http');",
    "const server = http.createServer((request, response) => {",
    "  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });",
    "  response.end('<!doctype html><title>POCKETDENTAL PRO test shell</title>');",
    "});",
    "server.listen(Number(process.env.PORT), '127.0.0.1');"
  ].join("\n"));

  let running;
  try {
    running = await startLocalWebServer({ bundleDirectory, timeoutMs: 10000 });
    const response = await new Promise((resolve, reject) => {
      const request = http.get(new URL("/", running.origin), (result) => {
        let body = "";
        result.setEncoding("utf8");
        result.on("data", (chunk) => { body += chunk; });
        result.on("end", () => resolve({ statusCode: result.statusCode, body }));
      });
      request.once("error", reject);
      request.setTimeout(5000, () => request.destroy(new Error("Loopback test request timed out.")));
    });
    assert.equal(response.statusCode, 200);
    assert.match(response.body, /POCKETDENTAL PRO test shell/);
  } finally {
    if (running) {
      const exited = new Promise((resolve) => {
        if (running.child.exitCode !== null || running.child.signalCode !== null) resolve();
        else running.child.once("exit", resolve);
      });
      running.stop();
      await exited;
    }
    fs.rmSync(temporaryRoot, { recursive: true, force: true });
  }
});

test("local web server reports process spawn errors without an unhandled child error", async () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const { EventEmitter } = require("node:events");
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-web-spawn-error-"));
  fs.writeFileSync(path.join(temporaryRoot, "server.js"), "/* test bundle */");
  const child = new EventEmitter();
  child.killed = false;
  child.kill = () => { child.killed = true; };
  try {
    const start = startLocalWebServer({
      bundleDirectory: temporaryRoot,
      spawn: () => {
        process.nextTick(() => child.emit("error", new Error("simulated spawn failure")));
        return child;
      },
      timeoutMs: 1000
    });
    await assert.rejects(start, /Could not start the local POCKETDENTAL PRO web server: simulated spawn failure/);
    assert.equal(child.killed, true);
  } finally {
    fs.rmSync(temporaryRoot, { recursive: true, force: true });
  }
});
