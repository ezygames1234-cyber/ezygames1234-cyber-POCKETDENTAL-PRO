const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { verifySignedLicense } = require("./license-token-verifier.cjs");

const LICENSE_FILE = "license-token.v1.json";

function lstatIfPresent(filename) {
  try { return fs.lstatSync(filename); }
  catch (error) { if (error && error.code === "ENOENT") return null; throw error; }
}
function requireRealDirectory(directory) {
  const stat = lstatIfPresent(directory);
  if (!stat || !stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error("Protected licence storage must be a real directory, not a symbolic link.");
  }
}
function requireRegularStateFile(filename) {
  const stat = lstatIfPresent(filename);
  if (stat && (!stat.isFile() || stat.isSymbolicLink())) {
    throw new Error("Protected licence state must be a regular file, not a symbolic link or special file.");
  }
}

function atomicWrite(filename, contents) {
  const temporary = filename + "." + randomBytes(8).toString("hex") + ".tmp";
  try {
    const fd = fs.openSync(temporary, "wx", 0o600);
    try { fs.writeFileSync(fd, contents); fs.fsyncSync(fd); }
    finally { fs.closeSync(fd); }
    requireRegularStateFile(filename);
    fs.renameSync(temporary, filename);
  } finally {
    if (fs.existsSync(temporary)) fs.rmSync(temporary, { force: true });
  }
}

/**
 * Stores only the issuer-signed token, encrypted by Windows OS-backed storage.
 * Every read re-verifies signature, device binding and expiry. This service
 * deliberately does not enforce feature gates or claim to defeat admin rollback.
 */
function createLicenseStore(userDataPath, options = {}) {
  const safeStorage = options.safeStorage || require("electron").safeStorage;
  const publicKey = options.publicKey;
  const deviceId = options.deviceId;
  const now = options.now || (() => Date.now());
  if (!safeStorage || typeof safeStorage.isAsyncEncryptionAvailable !== "function" ||
      typeof safeStorage.encryptStringAsync !== "function" ||
      typeof safeStorage.decryptStringAsync !== "function") {
    throw new Error("Windows OS-backed encryption is required for licence storage.");
  }
  if (typeof publicKey !== "string" || !publicKey.includes("PUBLIC KEY")) {
    throw new Error("A configured issuer public key is required for licence storage.");
  }
  if (typeof deviceId !== "string" || !/^pd1_[a-f0-9]{64}$/.test(deviceId)) {
    throw new Error("A valid protected installation device ID is required.");
  }
  const directory = path.resolve(userDataPath);
  const filename = path.join(directory, LICENSE_FILE);

  async function assertEncryptionAvailable() {
    if (!(await safeStorage.isAsyncEncryptionAvailable())) {
      throw new Error("Windows OS-backed encryption is unavailable. Licence storage is locked.");
    }
  }

  async function getStatus() {
    await assertEncryptionAvailable();
    fs.mkdirSync(directory, { recursive: true });
    requireRealDirectory(directory);
    requireRegularStateFile(filename);
    if (!lstatIfPresent(filename)) return Object.freeze({ status: "not-activated" });
    let record;
    try { record = JSON.parse(fs.readFileSync(filename, "utf8")); }
    catch { throw new Error("The protected licence record is damaged; it will not be replaced automatically."); }
    if (!record || record.version !== 1 || typeof record.encryptedTokenBase64 !== "string" ||
        !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(record.encryptedTokenBase64)) {
      throw new Error("The protected licence record has an unsupported format.");
    }
    let decrypted;
    try {
      decrypted = await safeStorage.decryptStringAsync(Buffer.from(record.encryptedTokenBase64, "base64"));
    } catch {
      throw new Error("The protected licence cannot be unlocked for this Windows account. Existing clinic data is untouched.");
    }
    if (!decrypted || typeof decrypted.result !== "string") {
      throw new Error("The protected licence payload could not be decrypted.");
    }
    return Object.freeze(verifySignedLicense(decrypted.result, publicKey, { deviceId, now: now() }));
  }

  async function activate(token) {
    await assertEncryptionAvailable();
    const verified = verifySignedLicense(token, publicKey, { deviceId, now: now() });
    if (verified.status !== "valid") {
      throw new Error("This licence cannot be activated: " + verified.status + ".");
    }
    fs.mkdirSync(directory, { recursive: true });
    requireRealDirectory(directory);
    requireRegularStateFile(filename);
    const encrypted = await safeStorage.encryptStringAsync(token);
    if (!Buffer.isBuffer(encrypted) || encrypted.length === 0) {
      throw new Error("Windows OS-backed encryption did not return a valid encrypted licence.");
    }
    atomicWrite(filename, JSON.stringify({
      version: 1,
      encryptedTokenBase64: encrypted.toString("base64")
    }));
    return Object.freeze(verified);
  }

  return Object.freeze({ activate, getStatus });
}

module.exports = { createLicenseStore };
