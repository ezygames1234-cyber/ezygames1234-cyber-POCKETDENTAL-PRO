const fs = require("node:fs");
const path = require("node:path");
const { createHash, randomBytes } = require("node:crypto");

const IDENTITY_FILE = "installation-identity.v1.json";

function lstatIfPresent(filename) {
  try { return fs.lstatSync(filename); }
  catch (error) { if (error && error.code === "ENOENT") return null; throw error; }
}
function requireRealDirectory(directory) {
  const stat = lstatIfPresent(directory);
  if (!stat || !stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error("Protected installation-identity storage must be a real directory, not a symbolic link.");
  }
}
function requireRegularStateFile(filename) {
  const stat = lstatIfPresent(filename);
  if (stat && (!stat.isFile() || stat.isSymbolicLink())) {
    throw new Error("Protected installation-identity state must be a regular file, not a symbolic link or special file.");
  }
}

function atomicWrite(filename, contents) {
  const temp = filename + "." + randomBytes(8).toString("hex") + ".tmp";
  try {
    const fd = fs.openSync(temp, "wx", 0o600);
    try {
      fs.writeFileSync(fd, contents);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    requireRealDirectory(path.dirname(filename));
    requireRegularStateFile(filename);
    fs.renameSync(temp, filename);
  } finally {
    if (fs.existsSync(temp)) fs.rmSync(temp, { force: true });
  }
}

function deriveDeviceId(secret) {
  return "pd1_" + createHash("sha256").update("POCKETDENTAL-PRO-INSTALLATION-V1\0").update(secret).digest("hex");
}

async function getOrCreateInstallationIdentity(userDataPath, storage) {
  const safeStorage = storage || require("electron").safeStorage;
  if (!safeStorage || typeof safeStorage.isAsyncEncryptionAvailable !== "function" ||
      !(await safeStorage.isAsyncEncryptionAvailable())) {
    throw new Error("Windows OS-backed encryption is unavailable. Device identity cannot be protected; startup stopped.");
  }

  const directory = path.resolve(userDataPath);
  fs.mkdirSync(directory, { recursive: true });
  requireRealDirectory(directory);
  const filename = path.join(directory, IDENTITY_FILE);
  requireRegularStateFile(filename);
  if (lstatIfPresent(filename)) {
    let record;
    try {
      record = JSON.parse(fs.readFileSync(filename, "utf8"));
    } catch {
      throw new Error("The protected installation-identity record is damaged. Do not delete it or create a replacement identity.");
    }
    if (record.version !== 1 || typeof record.encryptedSecretBase64 !== "string" ||
        !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(record.encryptedSecretBase64)) {
      throw new Error("The protected installation-identity record has an unsupported format.");
    }
    let decrypted;
    try {
      decrypted = await safeStorage.decryptStringAsync(Buffer.from(record.encryptedSecretBase64, "base64"));
    } catch {
      throw new Error("The installation identity cannot be unlocked for this Windows account. Existing clinic data has been left untouched.");
    }
    const secret = Buffer.from(decrypted.result, "base64");
    if (secret.length !== 32 || secret.toString("base64") !== decrypted.result) {
      throw new Error("The protected installation identity failed integrity validation.");
    }
    if (decrypted.shouldReEncrypt) {
      const upgraded = await safeStorage.encryptStringAsync(decrypted.result);
      atomicWrite(filename, JSON.stringify({ version: 1, encryptedSecretBase64: upgraded.toString("base64") }));
    }
    return Object.freeze({ deviceId: deriveDeviceId(secret), identityType: "installation" });
  }

  const secret = randomBytes(32);
  const encrypted = await safeStorage.encryptStringAsync(secret.toString("base64"));
  atomicWrite(filename, JSON.stringify({ version: 1, encryptedSecretBase64: encrypted.toString("base64") }));
  return Object.freeze({ deviceId: deriveDeviceId(secret), identityType: "installation" });
}

module.exports = { getOrCreateInstallationIdentity };
