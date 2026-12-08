"use strict";

const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const { app } = require("electron");
const { startLocalWebServer } = require("../src/local-web-server.cjs");

function get(url) {
  return new Promise((resolve, reject) => {
    const request = http.get(url, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => { body += chunk; });
      response.on("end", () => resolve({ statusCode: response.statusCode, headers: response.headers, body }));
    });
    request.once("error", reject);
    request.setTimeout(10000, () => request.destroy(new Error("Timed out requesting the local web app.")));
  });
}

(async () => {
  let server;
  try {
    await app.whenReady();
    const bundleDirectory = path.resolve(__dirname, "../build/web");
    server = await startLocalWebServer({ bundleDirectory, timeoutMs: 45000 });
    const response = await get(server.origin);
    assert.ok(response.statusCode >= 200 && response.statusCode < 400, `Unexpected web app status: ${response.statusCode}`);
    assert.match(response.headers["content-type"] || "", /text\/html/i);
    assert.match(response.body, /POCKETDENTAL PRO/i);
    console.log("Electron launched the staged POCKETDENTAL PRO Next.js application on loopback.");
  } catch (error) {
    console.error(error);
    app.exit(1);
    return;
  } finally {
    if (server) server.stop();
  }
  app.exit(0);
})();
