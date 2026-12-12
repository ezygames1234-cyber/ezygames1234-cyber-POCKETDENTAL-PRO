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

test("symlinked protected key record is rejected and its target is preserved", async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-key-link-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const target = path.join(folder, "target.json");
  const filename = path.join(folder, "database-key.v1.json");
  fs.writeFileSync(target, "{\"version\":1,\"encryptedKeyBase64\":\"not-used\"}");
  try { fs.symlinkSync(target, filename, "file"); }
  catch (error) { t.skip("This Windows environment does not permit file symbolic links: " + error.message); return; }
  await assert.rejects(() => getOrCreateDatabaseKey(folder, mockStorage()), /regular file/);
  assert.equal(fs.readFileSync(target, "utf8").includes("not-used"), true);
});

test("symlinked key directory is rejected", async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-key-dir-link-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const target = path.join(root, "target");
  const linked = path.join(root, "linked");
  fs.mkdirSync(target);
  try { fs.symlinkSync(target, linked, "junction"); }
  catch (error) { t.skip("This Windows environment does not permit directory symbolic links: " + error.message); return; }
  await assert.rejects(() => getOrCreateDatabaseKey(linked, mockStorage()), /real directory/);
});

test("restored key creation does not replace an existing symlink", async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-key-store-link-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const target = path.join(folder, "target.json");
  fs.writeFileSync(target, "preserve");
  try { fs.symlinkSync(target, path.join(folder, "database-key.v1.json"), "file"); }
  catch (error) { t.skip("This Windows environment does not permit file symbolic links: " + error.message); return; }
  await assert.rejects(() => storeDatabaseKey(folder, require("node:crypto").randomBytes(32), mockStorage()), /already exists/);
  assert.equal(fs.readFileSync(target, "utf8"), "preserve");
});
