const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");

const KEY_FILE = "database-key.v1.json";

function lstatIfPresent(filename) {
  try { return fs.lstatSync(filename); }
  catch (error) {
    if (error && error.code === "ENOENT") return null;
    throw error;
  }
}

function requireRealDirectory(directory) {
  const stat = lstatIfPresent(directory);
  if (!stat || !stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error("The protected database-key folder must be a real directory. Existing clinic data was not changed.");
  }
}

function requireRegularKeyFile(filename) {
  const stat = lstatIfPresent(filename);
  if (!stat) return false;
  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error("The protected database-key record must be a regular file, not a symbolic link or special file. Existing clinic data was not changed.");
  }
  return true;
}

function atomicWrite(filename, contents) {
  const temp = filename + "." + randomBytes(8).toString("hex") + ".tmp";
  let fd = null;
  try {
    fd = fs.openSync(temp, "wx", 0o600);
    fs.writeFileSync(fd, contents);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(temp, filename);
  } catch (error) {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch {}
    }
    try { fs.unlinkSync(temp); } catch {}
    throw error;
  }
}

async function getOrCreateDatabaseKey(userDataPath, storage) {
  const safeStorage = storage || require("electron").safeStorage;
  if (!safeStorage || typeof safeStorage.isAsyncEncryptionAvailable !== "function") {
    throw new Error("Windows protected key storage is unavailable.");
  }
  if (!(await safeStorage.isAsyncEncryptionAvailable())) {
    throw new Error("OS-backed encryption is unavailable. The clinic database will not be opened without protected key storage.");
  }

  const directory = path.resolve(userDataPath);
  fs.mkdirSync(directory, { recursive: true });
  requireRealDirectory(directory);
  const filename = path.join(directory, KEY_FILE);

  if (requireRegularKeyFile(filename)) {
    let record;
    try {
      record = JSON.parse(fs.readFileSync(filename, "utf8"));
    } catch {
      throw new Error("The protected database-key record is damaged. Do not delete it or create a replacement key.");
    }
    if (record.version !== 1 || typeof record.encryptedKeyBase64 !== "string") {
      throw new Error("The protected database-key record has an unsupported format.");
    }

    let decrypted;
    try {
      decrypted = await safeStorage.decryptStringAsync(Buffer.from(record.encryptedKeyBase64, "base64"));
    } catch {
      throw new Error("The clinic database key cannot be unlocked for this Windows account. Existing clinic data has been left untouched.");
    }
    const key = Buffer.from(decrypted.result, "base64");
    if (key.length !== 32 || key.toString("base64") !== decrypted.result) {
      throw new Error("The protected database-key record failed integrity validation.");
    }

    if (decrypted.shouldReEncrypt) {
      const upgraded = await safeStorage.encryptStringAsync(decrypted.result);
      // Re-check immediately before replacing the existing record.
      requireRegularKeyFile(filename);
      atomicWrite(filename, JSON.stringify({ version: 1, encryptedKeyBase64: upgraded.toString("base64") }));
    }
    return key;
  }

  const key = randomBytes(32);
  const encrypted = await safeStorage.encryptStringAsync(key.toString("base64"));
  // Exclusive temp creation and a final existence check prevent replacing a
  // key record created by another startup process.
  if (lstatIfPresent(filename)) {
    throw new Error("A protected database-key record appeared during initialization. Startup stopped without replacing it.");
  }
  atomicWrite(filename, JSON.stringify({ version: 1, encryptedKeyBase64: encrypted.toString("base64") }));
  return key;
}

async function storeDatabaseKey(userDataPath, key, storage) {
  if (!Buffer.isBuffer(key) || key.length !== 32) throw new TypeError("Database key must be exactly 32 bytes.");
  const safeStorage = storage || require("electron").safeStorage;
  if (!safeStorage || typeof safeStorage.isAsyncEncryptionAvailable !== "function" ||
      !(await safeStorage.isAsyncEncryptionAvailable())) {
    throw new Error("OS-backed encryption is unavailable; restored database key was not written.");
  }
  const directory = path.resolve(userDataPath);
  fs.mkdirSync(directory, { recursive: true });
  requireRealDirectory(directory);
  const filename = path.join(directory, KEY_FILE);
  if (lstatIfPresent(filename)) throw new Error("A protected database-key record already exists in the restore staging folder.");
  const encrypted = await safeStorage.encryptStringAsync(key.toString("base64"));
  if (lstatIfPresent(filename)) throw new Error("A protected database-key record appeared during restore. It was not replaced.");
  atomicWrite(filename, JSON.stringify({ version: 1, encryptedKeyBase64: encrypted.toString("base64") }));
  return filename;
}

module.exports = { getOrCreateDatabaseKey, storeDatabaseKey };
