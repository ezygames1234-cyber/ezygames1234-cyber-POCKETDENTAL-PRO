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

function assertNoSymlinkComponents(filename, label) {
  const resolved = path.resolve(filename);
  const parsed = path.parse(resolved);
  let current = parsed.root;
  for (const segment of resolved.slice(parsed.root.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    let stat;
    try { stat = fs.lstatSync(current); }
    catch (error) { if (error && error.code === "ENOENT") return resolved; throw error; }
    if (stat.isSymbolicLink()) {
      throw new Error(label + " path must not contain symbolic links.");
    }
  }
  return resolved;
}

function requireRealDirectory(directory, label) {
  const resolved = assertNoSymlinkComponents(directory, label);
  let stat;
  try { stat = fs.lstatSync(resolved); }
  catch { throw new Error(label + " directory is missing."); }
  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error(label + " path must be a real directory, not a symbolic link.");
  }
  return resolved;
}

function requireRegularFile(filename, label) {
  const resolved = assertNoSymlinkComponents(filename, label);
  let stat;
  try { stat = fs.lstatSync(resolved); }
  catch { throw new Error(label + " file is missing."); }
  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error(label + " path must be a regular file, not a symbolic link or special file.");
  }
  return stat;
}

function lstatIfPresent(filename) {
  try { return fs.lstatSync(filename); }
  catch (error) { if (error && error.code === "ENOENT") return null; throw error; }
}

function syncFile(filename) {
  const fd = fs.openSync(filename, "r+");
  try { fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
}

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
  const sourceDatabase = path.resolve(databasePath);
  requireRealDirectory(path.dirname(sourceDatabase), "Clinic database parent");
  requireRegularFile(sourceDatabase, "Encrypted clinic database");
  const backupDestination = path.resolve(destinationDirectory);
  assertNoSymlinkComponents(backupDestination, "Backup destination");
  fs.mkdirSync(backupDestination, { recursive: true });
  requireRealDirectory(backupDestination, "Backup destination");
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(backupDestination, "POCKETDENTAL_BACKUP_" + stamp + "_" + randomBytes(3).toString("hex"));
  // Build outside the published backup name. A process interruption can leave
  // only a .partial directory, never a folder that looks like a completed backup.
  const stagingPath = backupPath + ".partial";
  fs.mkdirSync(stagingPath, { recursive: false });

  try {
    const checkpointRows = db.pragma("wal_checkpoint(TRUNCATE)");
    const checkpoint = Array.isArray(checkpointRows) ? checkpointRows[0] : checkpointRows;
    if (checkpoint && Number(checkpoint.busy) > 0) {
      throw new Error("Database is busy; backup was not created. Close other clinic windows and retry.");
    }

    const backupDatabasePath = path.join(stagingPath, DATABASE_FILE);
    fs.copyFileSync(sourceDatabase, backupDatabasePath, fs.constants.COPYFILE_EXCL);
    syncFile(backupDatabasePath);
    const recoveryPath = path.join(stagingPath, KEY_FILE);
    fs.writeFileSync(recoveryPath, JSON.stringify(encryptRecoveryKey(databaseKey, passphrase), null, 2), { flag: "wx", mode: 0o600 });
    syncFile(recoveryPath);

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
    const manifestPath = path.join(stagingPath, MANIFEST_FILE);
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), { flag: "wx", mode: 0o600 });
    syncFile(manifestPath);
    // Same-volume rename publishes the complete backup atomically.
    fs.renameSync(stagingPath, backupPath);
    return { backupPath, createdAt: manifest.createdAt, schemaVersion, fileCount: 2 };
  } catch (error) {
    fs.rmSync(stagingPath, { recursive: true, force: true });
    throw error;
  }
}

function assertRegularBackupFile(filename, label) {
  let stat;
  try {
    stat = fs.lstatSync(filename);
  } catch {
    throw new Error("Backup file is missing: " + label + ".");
  }
  // lstat is intentional: stat would follow a symlink outside the selected
  // backup folder and silently treat an external file as part of the backup.
  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error("Backup file must be a regular file: " + label + ".");
  }
  return stat;
}

function verifyBackup(backupPath, passphrase) {
  validatePassphrase(passphrase);
  const directory = requireRealDirectory(path.resolve(backupPath), "Backup location");
  const manifestPath = path.join(directory, MANIFEST_FILE);
  let manifest;
  try {
    const manifestStat = assertRegularBackupFile(manifestPath, MANIFEST_FILE);
    if (manifestStat.size < 2 || manifestStat.size > 64 * 1024) {
      throw new Error("manifest size is invalid");
    }
    manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch {
    throw new Error("Backup manifest is missing, oversized or damaged.");
  }
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest) ||
      manifest.formatVersion !== 1 || manifest.product !== "POCKETDENTAL PRO" ||
      typeof manifest.createdAt !== "string" || Number.isNaN(Date.parse(manifest.createdAt)) ||
      typeof manifest.appVersion !== "string" || manifest.appVersion.length > 64 ||
      !manifest.files || typeof manifest.files !== "object" || Array.isArray(manifest.files) ||
      Object.keys(manifest.files).sort().join(",") !== [DATABASE_FILE, KEY_FILE].sort().join(",")) {
    throw new Error("Backup format or file list is unsupported.");
  }

  for (const filename of [DATABASE_FILE, KEY_FILE]) {
    const fullPath = path.join(directory, filename);
    const fileStat = assertRegularBackupFile(fullPath, filename);
    const fileInfo = manifest.files[filename];
    if (!fileInfo || typeof fileInfo !== "object" || Array.isArray(fileInfo) ||
        !Number.isSafeInteger(fileInfo.bytes) || fileInfo.bytes < 1 ||
        typeof fileInfo.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(fileInfo.sha256)) {
      throw new Error("Backup manifest metadata is invalid for " + filename + ".");
    }
    if (fileStat.size !== fileInfo.bytes || sha256(fullPath) !== fileInfo.sha256) {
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
  const destination = path.resolve(destinationDirectory);
  requireRealDirectory(path.dirname(destination), "Restore destination parent");
  if (lstatIfPresent(destination)) {
    throw new Error("Restore destination already exists or is a special path. Choose a new empty folder; existing files will not be overwritten.");
  }
  const verification = verifyBackup(backupPath, passphrase);
  // Restore into a sibling staging directory and publish only after the copied
  // database has opened and passed SQLite integrity_check.
  const staging = destination + ".partial-" + randomBytes(4).toString("hex");
  fs.mkdirSync(staging, { recursive: false });
  requireRealDirectory(staging, "Restore staging");
  let db;
  try {
    const envelope = JSON.parse(fs.readFileSync(path.join(path.resolve(backupPath), KEY_FILE), "utf8"));
    const databaseKey = decryptRecoveryKey(envelope, passphrase);
    const stagedDatabasePath = path.join(staging, DATABASE_FILE);
    fs.copyFileSync(path.join(path.resolve(backupPath), DATABASE_FILE), stagedDatabasePath, fs.constants.COPYFILE_EXCL);
    db = openEncryptedDatabase(stagedDatabasePath, databaseKey);
    const integrity = db.pragma("integrity_check", { simple: true });
    if (integrity !== "ok") throw new Error("Restored database integrity check failed.");
    const schemaVersion = db.prepare("SELECT max(version) AS version FROM schema_migrations").get().version;
    db.close();
    db = null;
    // Keep the final destination absent until the complete restore is verified.
    fs.renameSync(staging, destination);
    return {
      restoreDirectory: destination,
      databasePath: path.join(destination, DATABASE_FILE),
      databaseKey,
      schemaVersion,
      integrity,
      sourceCreatedAt: verification.createdAt
    };
  } catch (error) {
    if (db && db.open) db.close();
    fs.rmSync(staging, { recursive: true, force: true });
    throw error;
  } finally {
    if (db && db.open) db.close();
  }
}

module.exports = { createBackup, verifyBackup, restoreBackupToDirectory, encryptRecoveryKey, decryptRecoveryKey };
