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
    server = await startLocalWebServer({
      bundleDirectory,
      timeoutMs: 45000,
      // The desktop pilot is local-first. Supply non-secret, deliberately
      // unreachable Supabase test settings so shared server modules that
      // initialize Supabase do not crash the standalone server at startup.
      // The /desktop workspace itself must remain usable without cloud auth.
      env: {
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:1",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_desktop_smoke_test_key",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: ""
      }
    });
    // Test the actual local-first workspace route loaded by Electron, not just the site's root page.
    const workspaceUrl = new URL("/desktop", server.origin).toString();
    const response = await get(workspaceUrl);
    assert.ok(response.statusCode >= 200 && response.statusCode < 400, `Unexpected desktop workspace status: ${response.statusCode}`);
    assert.ok((response.headers["content-type"] || "").includes("text/html"), "Desktop workspace did not return HTML.");
    assert.match(response.body, /POCKETDENTAL PRO/i);
    console.log("Electron launched the staged POCKETDENTAL PRO /desktop workspace on loopback.");
  } catch (error) {
    console.error(error);
    app.exit(1);
    return;
  } finally {
    if (server) server.stop();
  }
  app.exit(0);
})();
