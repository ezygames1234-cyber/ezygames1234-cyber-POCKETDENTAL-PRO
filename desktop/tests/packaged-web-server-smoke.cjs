"use strict";

const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const { startLocalWebServer } = require("../src/local-web-server.cjs");

function request(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { body += chunk; });
      res.on("end", () => resolve({ status: res.statusCode || 0, type: res.headers["content-type"] || "", body }));
    });
    req.setTimeout(10000, () => req.destroy(new Error("Timed out requesting packaged /desktop route.")));
    req.once("error", reject);
  });
}

(async () => {
  let server;
  try {
    const bundleDirectory = path.resolve(__dirname, "../release/win-unpacked/resources/web");
    server = await startLocalWebServer({
      bundleDirectory,
      executable: process.execPath,
      timeoutMs: 45000,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:1",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_packaged_server_smoke_test_key",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: ""
      }
    });
    const response = await request(new URL("/desktop", server.origin).toString());
    assert.ok(response.status >= 200 && response.status < 400, `Packaged /desktop returned HTTP ${response.status}`);
    assert.ok(response.type.includes("text/html"), "Packaged /desktop did not return HTML.");
    assert.match(response.body, /POCKETDENTAL PRO/i);
    console.log(`PASS packaged Windows local server: GET /desktop -> HTTP ${response.status}`);
  } catch (error) {
    console.error("FAIL packaged Windows local-server startup/HTTP test");
    console.error(error.stack || error);
    process.exitCode = 1;
  } finally {
    if (server) await server.stop();
  }
})();
