const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { app } = require("electron");
const { openEncryptedDatabase } = require("../src/local-database.cjs");

assert.ok(process.versions.electron, "must run inside Electron");
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-electron-db-"));
let exitCode = 0;
let db;
try {
  db = openEncryptedDatabase(path.join(folder, "smoke.db"), randomBytes(32));
  db.exec("CREATE TABLE smoke (value TEXT NOT NULL)");
  db.prepare("INSERT INTO smoke(value) VALUES (?)").run("electron-native-addon-loaded");
  assert.equal(db.prepare("SELECT value FROM smoke").get().value, "electron-native-addon-loaded");
  process.stdout.write("Electron SQLite native addon smoke test passed on Electron " + process.versions.electron + "\\n");
} catch (error) {
  console.error(error);
  exitCode = 1;
} finally {
  try {
    if (db) db.close();
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
    // Electron remains alive after a synchronous smoke test unless explicitly exited.
    // Without this, CI waits until the job timeout despite the database test passing.
    app.exit(exitCode);
  }
}
