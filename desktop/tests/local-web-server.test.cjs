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
