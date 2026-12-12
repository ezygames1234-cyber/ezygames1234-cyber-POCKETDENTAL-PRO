const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { getOrCreateDatabaseKey, storeDatabaseKey } = require("../src/local-key-manager.cjs");

function mockStorage() {
  return {
    async isAsyncEncryptionAvailable() { return true; },
    async encryptStringAsync(value) { return Buffer.from("protected:" + value, "utf8"); },
    async decryptStringAsync(buffer) {
      const value = buffer.toString("utf8");
      if (!value.startsWith("protected:")) throw new Error("invalid protected payload");
      return { result: value.slice("protected:".length), shouldReEncrypt: false };
    }
  };
}

test("local DB key is generated once and recovered through the OS storage adapter", async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-key-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const storage = mockStorage();
  const first = await getOrCreateDatabaseKey(folder, storage);
  const second = await getOrCreateDatabaseKey(folder, storage);
  assert.equal(first.length, 32);
  assert.deepEqual(second, first);
  const record = JSON.parse(fs.readFileSync(path.join(folder, "database-key.v1.json"), "utf8"));
  assert.equal(record.encryptedKeyBase64.includes(first.toString("base64")), false);
});

test("missing OS-backed encryption fails closed", async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-key-no-os-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const storage = { async isAsyncEncryptionAvailable() { return false; } };
  await assert.rejects(() => getOrCreateDatabaseKey(folder, storage), /will not be opened/);
  assert.equal(fs.existsSync(path.join(folder, "database-key.v1.json")), false);
});

test("damaged protected key is not replaced with a new key", async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-key-damaged-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const filename = path.join(folder, "database-key.v1.json");
  fs.writeFileSync(filename, "{not-json");
  await assert.rejects(() => getOrCreateDatabaseKey(folder, mockStorage()), /damaged/);
  assert.equal(fs.readFileSync(filename, "utf8"), "{not-json");
});

test("restored database key can be wrapped for the current Windows profile", async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-key-restore-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const storage = mockStorage();
  const restoredKey = require("node:crypto").randomBytes(32);
  await storeDatabaseKey(folder, restoredKey, storage);
  const loaded = await getOrCreateDatabaseKey(folder, storage);
  assert.deepEqual(loaded, restoredKey);
  await assert.rejects(() => storeDatabaseKey(folder, restoredKey, storage), /already exists/);
});
