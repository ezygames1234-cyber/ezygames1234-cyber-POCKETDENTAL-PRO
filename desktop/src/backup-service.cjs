const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync
} = require("node:crypto");
const { openEncryptedDatabase } = require("./local-database.cjs");

const DATABASE_FILE = "clinic.sqlite";
const KEY_FILE = "key.recovery.json";
const MANIFEST_FILE = "manifest.json";
const KDF_OPTIONS = { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };

function validatePassphrase(passphrase) {
  if (typeof passphrase !== "string" || passphrase.length < 12 || passphrase.length > 256) {
    throw new Error("Backup recovery passphrase must be 12–256 characters.");
  }
}

function sha256(filename) {
  const hash = createHash("sha256");
  const fd = fs.openSync(filename, "r");
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  try {
    let bytesRead;
    do {
      bytesRead = fs.readSync(fd, buffer, 0, buffer.length, null);
      if (bytesRead > 0) hash.update(buffer.subarray(0, bytesRead));
    } while (bytesRead > 0);
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest("hex");
}

function encryptRecoveryKey(databaseKey, passphrase) {
  validatePassphrase(passphrase);
  if (!Buffer.isBuffer(databaseKey) || databaseKey.length !== 32) {
    throw new TypeError("Database key must be exactly 32 bytes.");
  }
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const wrappingKey = scryptSync(passphrase, salt, 32, KDF_OPTIONS);
  const cipher = createCipheriv("aes-256-gcm", wrappingKey, iv);
  const ciphertext = Buffer.concat([cipher.update(databaseKey), cipher.final()]);
  return {
    version: 1,
    algorithm: "aes-256-gcm",
    kdf: "scrypt",
    kdfOptions: { N: KDF_OPTIONS.N, r: KDF_OPTIONS.r, p: KDF_OPTIONS.p },
    salt: salt.toString("base64"),
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64")
  };
}

function decryptRecoveryKey(envelope, passphrase) {
  validatePassphrase(passphrase);
  if (!envelope || envelope.version !== 1 || envelope.algorithm !== "aes-256-gcm" ||
      envelope.kdf !== "scrypt" || !envelope.kdfOptions ||
      envelope.kdfOptions.N !== KDF_OPTIONS.N || envelope.kdfOptions.r !== KDF_OPTIONS.r ||
      envelope.kdfOptions.p !== KDF_OPTIONS.p) {
    throw new Error("Backup recovery-key format is unsupported.");
  }
  try {
    const salt = Buffer.from(envelope.salt, "base64");
    const iv = Buffer.from(envelope.iv, "base64");
    const tag = Buffer.from(envelope.tag, "base64");
    const ciphertext = Buffer.from(envelope.ciphertext, "base64");
    if (salt.length !== 16 || iv.length !== 12 || tag.length !== 16 || ciphertext.length !== 32) {
      throw new Error("invalid recovery envelope lengths");
    }
    const wrappingKey = scryptSync(passphrase, salt, 32, KDF_OPTIONS);
    const decipher = createDecipheriv("aes-256-gcm", wrappingKey, iv);
    decipher.setAuthTag(tag);
    const key = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    if (key.length !== 32) throw new Error("invalid database key length");
    return key;
  } catch {
    throw new Error("Backup recovery passphrase is incorrect or the recovery-key file is damaged.");
  }
}

function createBackup(db, databasePath, databaseKey, destinationDirectory, passphrase, appVersion = "0.1.0") {
  validatePassphrase(passphrase);
  if (!fs.existsSync(databasePath) || !fs.statSync(databasePath).isFile()) {
    throw new Error("The encrypted clinic database file is missing.");
  }
  fs.mkdirSync(destinationDirectory, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(destinationDirectory, "POCKETDENTAL_BACKUP_" + stamp + "_" + randomBytes(3).toString("hex"));
  fs.mkdirSync(backupPath, { recursive: false });

  try {
    const checkpointRows = db.pragma("wal_checkpoint(TRUNCATE)");
    const checkpoint = Array.isArray(checkpointRows) ? checkpointRows[0] : checkpointRows;
    if (checkpoint && Number(checkpoint.busy) > 0) {
      throw new Error("Database is busy; backup was not created. Close other clinic windows and retry.");
    }

    const backupDatabasePath = path.join(backupPath, DATABASE_FILE);
    fs.copyFileSync(databasePath, backupDatabasePath, fs.constants.COPYFILE_EXCL);
    const recoveryPath = path.join(backupPath, KEY_FILE);
    fs.writeFileSync(recoveryPath, JSON.stringify(encryptRecoveryKey(databaseKey, passphrase), null, 2), { flag: "wx", mode: 0o600 });

    let schemaVersion = null;
    try {
      schemaVersion = db.prepare("SELECT max(version) AS version FROM schema_migrations").get().version;
    } catch {}

    const manifest = {
      formatVersion: 1,
      product: "POCKETDENTAL PRO",
      appVersion,
      createdAt: new Date().toISOString(),
      schemaVersion,
      files: {
        [DATABASE_FILE]: { sha256: sha256(backupDatabasePath), bytes: fs.statSync(backupDatabasePath).size },
        [KEY_FILE]: { sha256: sha256(recoveryPath), bytes: fs.statSync(recoveryPath).size }
      }
    };
    fs.writeFileSync(path.join(backupPath, MANIFEST_FILE), JSON.stringify(manifest, null, 2), { flag: "wx", mode: 0o600 });
    return { backupPath, createdAt: manifest.createdAt, schemaVersion, fileCount: 2 };
  } catch (error) {
    fs.rmSync(backupPath, { recursive: true, force: true });
    throw error;
  }
}

function verifyBackup(backupPath, passphrase) {
  validatePassphrase(passphrase);
  const directory = path.resolve(backupPath);
  const manifestPath = path.join(directory, MANIFEST_FILE);
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch {
    throw new Error("Backup manifest is missing or damaged.");
  }
  if (manifest.formatVersion !== 1 || manifest.product !== "POCKETDENTAL PRO" ||
      !manifest.files || Object.keys(manifest.files).sort().join(",") !== [DATABASE_FILE, KEY_FILE].sort().join(",")) {
    throw new Error("Backup format or file list is unsupported.");
  }

  for (const filename of [DATABASE_FILE, KEY_FILE]) {
    const fullPath = path.join(directory, filename);
    if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) throw new Error("Backup file is missing: " + filename);
    const fileInfo = manifest.files[filename];
    if (fs.statSync(fullPath).size !== fileInfo.bytes || sha256(fullPath) !== fileInfo.sha256) {
      throw new Error("Backup integrity check failed for " + filename + ".");
    }
  }

  const envelope = JSON.parse(fs.readFileSync(path.join(directory, KEY_FILE), "utf8"));
  const databaseKey = decryptRecoveryKey(envelope, passphrase);
  const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-backup-verify-"));
  const tempDatabasePath = path.join(tempDirectory, DATABASE_FILE);
  let db;
  try {
    fs.copyFileSync(path.join(directory, DATABASE_FILE), tempDatabasePath, fs.constants.COPYFILE_EXCL);
    db = openEncryptedDatabase(tempDatabasePath, databaseKey);
    const integrity = db.pragma("integrity_check", { simple: true });
    if (integrity !== "ok") throw new Error("Restored database integrity check failed.");
    const schemaVersion = db.prepare("SELECT max(version) AS version FROM schema_migrations").get().version;
    return {
      valid: true,
      createdAt: manifest.createdAt,
      appVersion: manifest.appVersion,
      schemaVersion,
      integrity,
      fileCount: 2
    };
  } catch (error) {
    throw error;
  } finally {
    if (db && db.open) db.close();
    fs.rmSync(tempDirectory, { recursive: true, force: true });
  }
}


function restoreBackupToDirectory(backupPath, passphrase, destinationDirectory) {
  const verification = verifyBackup(backupPath, passphrase);
  const destination = path.resolve(destinationDirectory);
  if (fs.existsSync(destination)) {
    throw new Error("Restore destination already exists. Choose a new empty folder; existing files will not be overwritten.");
  }
  fs.mkdirSync(destination, { recursive: false });
  let db;
  try {
    const envelope = JSON.parse(fs.readFileSync(path.join(path.resolve(backupPath), KEY_FILE), "utf8"));
    const databaseKey = decryptRecoveryKey(envelope, passphrase);
    const databasePath = path.join(destination, DATABASE_FILE);
    fs.copyFileSync(path.join(path.resolve(backupPath), DATABASE_FILE), databasePath, fs.constants.COPYFILE_EXCL);
    db = openEncryptedDatabase(databasePath, databaseKey);
    const integrity = db.pragma("integrity_check", { simple: true });
    if (integrity !== "ok") throw new Error("Restored database integrity check failed.");
    const schemaVersion = db.prepare("SELECT max(version) AS version FROM schema_migrations").get().version;
    return { restoreDirectory: destination, databasePath, databaseKey, schemaVersion, integrity, sourceCreatedAt: verification.createdAt };
  } catch (error) {
    if (db && db.open) db.close();
    fs.rmSync(destination, { recursive: true, force: true });
    throw error;
  } finally {
    if (db && db.open) db.close();
  }
}

module.exports = { createBackup, verifyBackup, restoreBackupToDirectory, encryptRecoveryKey, decryptRecoveryKey };
