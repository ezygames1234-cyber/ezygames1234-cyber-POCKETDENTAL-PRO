"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const main = fs.readFileSync(path.resolve(__dirname, "../src/main.cjs"), "utf8");
const page = fs.readFileSync(path.resolve(__dirname, "../../web/src/app/desktop/page.tsx"), "utf8");

test("native dialogs use the active desktop window as parent", () => {
  assert.ok(main.includes("let mainWindow = null;"));
  assert.ok(main.includes("mainWindow = window;"));
  assert.ok(main.includes("if (mainWindow === window) mainWindow = null;"));
  for (const method of ["showMessageBox", "showOpenDialog", "showSaveDialog"]) {
    assert.ok(main.includes("dialog." + method + "(mainWindow, {"), method + " must use the active window as parent");
    assert.equal(main.split("dialog." + method + "(").length - 1, main.split("dialog." + method + "(mainWindow, {").length - 1, method + " must not have unparented dialog calls");
  }
});

test("clinical actions require explicit IPC success before showing completion", () => {
  assert.ok(page.includes("if (!desktopApi?.signChartSession) throw new Error"));
  assert.ok(page.includes("if (!result) throw new Error(\"The examination-signing action did not return a result"));
  assert.ok(page.includes("result.status !== \"SIGNED\" || result.id !== sessionId"));
  assert.ok(page.includes("if (!desktopApi?.importRadiograph) throw new Error"));
  assert.ok(page.includes("if (!result) throw new Error(\"The Windows dental-image import did not return a result"));
  assert.ok(page.includes("if (!result.id || !result.sha256) throw new Error"));
  assert.ok(page.includes("Signing cancelled. The examination remains open and editable."));
  assert.ok(page.includes("Dental image import cancelled. No image was saved."));
});
