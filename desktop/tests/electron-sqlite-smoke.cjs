const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { openEncryptedDatabase } = require("../src/local-database.cjs");

assert.ok(process.versions.electron, "must run inside Electron");
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-electron-db-"));
try {
  const db = openEncryptedDatabase(path.join(folder, "smoke.db"), randomBytes(32));
  db.exec("CREATE TABLE smoke (value TEXT NOT NULL)");
  db.prepare("INSERT INTO smoke(value) VALUES (?)").run("electron-native-addon-loaded");
  assert.equal(db.prepare("SELECT value FROM smoke").get().value, "electron-native-addon-loaded");
  db.close();
  process.stdout.write("Electron SQLite native addon smoke test passed on Electron " + process.versions.electron + "\n");
} finally {
  fs.rmSync(folder, { recursive: true, force: true });
}
