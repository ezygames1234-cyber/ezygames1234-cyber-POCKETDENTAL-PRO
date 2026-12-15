const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { app, safeStorage } = require("electron");
const { getOrCreateDatabaseKey, storeDatabaseKey } = require("../src/local-key-manager.cjs");
const { openEncryptedDatabase } = require("../src/local-database.cjs");

app.whenReady().then(async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-dpapi-"));
  try {
    assert.equal(await safeStorage.isAsyncEncryptionAvailable(), true);
    const firstKey = await getOrCreateDatabaseKey(folder, safeStorage);
    const secondKey = await getOrCreateDatabaseKey(folder, safeStorage);
    assert.deepEqual(secondKey, firstKey);

    const restoredFolder = path.join(folder, "restored-clinic");
    fs.mkdirSync(restoredFolder);
    await storeDatabaseKey(restoredFolder, firstKey, safeStorage);
    const restoredKey = await getOrCreateDatabaseKey(restoredFolder, safeStorage);
    assert.deepEqual(restoredKey, firstKey, "restored database key must be rewrapped for this Windows profile");

    const db = openEncryptedDatabase(path.join(folder, "clinic.sqlite"), firstKey);
    db.exec("CREATE TABLE dpapi_smoke (value TEXT NOT NULL)");
    db.prepare("INSERT INTO dpapi_smoke(value) VALUES (?)").run("synthetic-dpapi-check");
    assert.equal(db.prepare("SELECT value FROM dpapi_smoke").get().value, "synthetic-dpapi-check");
    db.close();

    process.stdout.write("Electron safeStorage + encrypted SQLite smoke test passed on " + process.platform + "\n");
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
    app.quit();
  }
});
