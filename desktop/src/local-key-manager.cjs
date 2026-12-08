const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");

const KEY_FILE = "database-key.v1.json";

function atomicWrite(filename, contents) {
  const temp = filename + "." + randomBytes(8).toString("hex") + ".tmp";
  const fd = fs.openSync(temp, "wx", 0o600);
  try {
    fs.writeFileSync(fd, contents);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(temp, filename);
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
  const filename = path.join(directory, KEY_FILE);

  if (fs.existsSync(filename)) {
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
      atomicWrite(filename, JSON.stringify({ version: 1, encryptedKeyBase64: upgraded.toString("base64") }));
    }
    return key;
  }

  const key = randomBytes(32);
  const encrypted = await safeStorage.encryptStringAsync(key.toString("base64"));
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
  const filename = path.join(directory, KEY_FILE);
  if (fs.existsSync(filename)) throw new Error("A protected database-key record already exists in the restore staging folder.");
  const encrypted = await safeStorage.encryptStringAsync(key.toString("base64"));
  atomicWrite(filename, JSON.stringify({ version: 1, encryptedKeyBase64: encrypted.toString("base64") }));
  return filename;
}

module.exports = { getOrCreateDatabaseKey, storeDatabaseKey };
