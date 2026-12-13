const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..", "..");
const main = fs.readFileSync(path.join(root, "desktop/src/main.cjs"), "utf8");
const preload = fs.readFileSync(path.join(root, "desktop/src/preload.cjs"), "utf8");
const page = fs.readFileSync(path.join(root, "web/src/app/desktop/page.tsx"), "utf8");

test("licence IPC is renderer-origin protected and uses the signed-token store", () => {
  assert.match(main, /pocketdental:get-license-status/);
  assert.match(main, /pocketdental:activate-license/);
  assert.match(main, /assertTrustedRenderer\(event\)/);
  assert.match(main, /licenseStore\.activate\(token\)/);
  assert.match(main, /POCKETDENTAL_LICENSE_PUBLIC_KEY/);
});

test("preload exposes only narrow licence status and activation methods", () => {
  assert.match(preload, /getLicenseStatus: \(\) => ipcRenderer\.invoke\("pocketdental:get-license-status"\)/);
  assert.match(preload, /activateLicense: \(token\) => ipcRenderer\.invoke\("pocketdental:activate-license", token\)/);
});

test("workspace presents activation status without pretending feature enforcement exists", () => {
  assert.match(page, /Signed licence token/);
  assert.match(page, /Activate licence/);
  assert.match(main, /requireDesktopFeature\("billing"\)/);
  assert.match(main, /Existing clinic data is retained; reading, export and backup remain available/);
  assert.match(main, /pocketdental:create-backup/);
  assert.match(main, /pocketdental:restore-backup/);
});
