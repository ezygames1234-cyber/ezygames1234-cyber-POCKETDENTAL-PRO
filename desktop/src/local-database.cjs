const fs = require("node:fs");
const path = require("node:path");
const Database = require("better-sqlite3-multiple-ciphers");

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
    throw new Error("The encrypted clinic database folder must be a real directory, not a symbolic link.");
  }
}

function requireRegularDatabaseFile(filename) {
  const stat = lstatIfPresent(filename);
  if (stat && (!stat.isFile() || stat.isSymbolicLink())) {
    throw new Error("The encrypted clinic database path must be a regular file, not a symbolic link or special file.");
  }
}

function openEncryptedDatabase(filename, key) {
  if (!Buffer.isBuffer(key) || key.length !== 32) {
    throw new TypeError("The local database key must be exactly 32 random bytes.");
  }
  const resolved = path.resolve(filename);
  const directory = path.dirname(resolved);
  fs.mkdirSync(directory, { recursive: true });
  requireRealDirectory(directory);

  // SQLite may create or recover WAL sidecars while opening the database.
  // Reject pre-existing links/special files rather than following them.
  requireRegularDatabaseFile(resolved);
  requireRegularDatabaseFile(resolved + "-wal");
  requireRegularDatabaseFile(resolved + "-shm");

  const db = new Database(resolved);
  try {
    // SQLite3 Multiple Ciphers recommends sqleet (ChaCha20-Poly1305).
    // The key is generated randomly and supplied as raw key material; it is
    // not a user password and must be protected by the Windows DPAPI wrapper.
    db.pragma("cipher = 'chacha20'");
    db.pragma('key = "x\'' + key.toString("hex") + '\'"');

    // A key pragma returns success before it verifies the key. Reading the
    // schema forces authenticated page verification before any writes.
    db.prepare("SELECT count(*) AS count FROM sqlite_master").get();

    db.pragma("temp_store = MEMORY");
    db.pragma("encrypt_temp_db = ON");
    db.pragma("foreign_keys = ON");
    db.pragma("busy_timeout = 5000");
    db.pragma("secure_delete = ON");
    db.pragma("journal_mode = WAL");
    return db;
  } catch (error) {
    try { db.close(); } catch {}
    throw error;
  }
}

module.exports = { openEncryptedDatabase };
