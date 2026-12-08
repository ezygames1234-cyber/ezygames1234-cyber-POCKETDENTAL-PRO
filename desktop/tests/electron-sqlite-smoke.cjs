const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { openEncryptedDatabase } = require("../src/local-database.cjs");

assert.ok(process.versions.electron, "must run inside Electron");
const key = randomBytes(32);
const db = openEncryptedDatabase(":memory:", key);
db.exec("CREATE TABLE smoke (value TEXT NOT NULL)");
db.prepare("INSERT INTO smoke(value) VALUES (?)").run("electron-native-addon-loaded");
assert.equal(db.prepare("SELECT value FROM smoke").get().value, "electron-native-addon-loaded");
db.close();
process.stdout.write("Electron SQLite native addon smoke test passed on Electron " + process.versions.electron + "
");
