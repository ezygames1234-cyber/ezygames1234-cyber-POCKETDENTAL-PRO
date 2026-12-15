const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");

const TRIAL_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
const CLOCK_ROLLBACK_TOLERANCE_MS = 5 * 60 * 1000;
const STATE_FILE = "trial-state.v1.json";

function lstatIfPresent(filename) {
  try { return fs.lstatSync(filename); }
  catch (error) { if (error && error.code === "ENOENT") return null; throw error; }
}
function requireRealDirectory(directory) {
  const stat = lstatIfPresent(directory);
  if (!stat || !stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error("Protected trial storage must be a real directory, not a symbolic link.");
  }
}
function requireRegularStateFile(filename) {
  const stat = lstatIfPresent(filename);
  if (stat && (!stat.isFile() || stat.isSymbolicLink())) {
    throw new Error("Protected trial state must be a regular file, not a symbolic link or special file.");
  }
}

function isoTimestamp(value, field) {
  if (typeof value !== "string") throw new Error("Protected trial " + field + " is invalid.");
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString() !== value) {
    throw new Error("Protected trial " + field + " is not a canonical UTC timestamp.");
  }
  return parsed;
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
 * Starts a fixed 90-day trial on first launch and protects its state with the
 * current Windows OS profile. This detects ordinary clock rollback but cannot
 * defeat an administrator restoring an older protected file or OS snapshot.
 * It never modifies, locks, or deletes clinic data.
 */
async function getTrialStatus(userDataPath, storage, options = {}) {
  const safeStorage = storage || require("electron").safeStorage;
  if (!safeStorage || typeof safeStorage.isAsyncEncryptionAvailable !== "function" ||
      !(await safeStorage.isAsyncEncryptionAvailable())) {
    throw new Error("Windows OS-backed encryption is unavailable. Trial state cannot be protected; startup stopped.");
  }
  const now = options.now === undefined ? Date.now() : options.now;
  if (!Number.isFinite(now)) throw new TypeError("Trial clock must be a finite timestamp.");
  const directory = path.resolve(userDataPath);
  fs.mkdirSync(directory, { recursive: true });
  requireRealDirectory(directory);
  const filename = path.join(directory, STATE_FILE);
  requireRegularStateFile(filename);
  let state;
  if (lstatIfPresent(filename)) {
    let record;
    try { record = JSON.parse(fs.readFileSync(filename, "utf8")); }
    catch { throw new Error("The protected trial record is damaged. It will not be reset automatically."); }
    if (record.version !== 1 || typeof record.encryptedStateBase64 !== "string" ||
        !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(record.encryptedStateBase64)) {
      throw new Error("The protected trial record has an unsupported format.");
    }
    let decrypted;
    try { decrypted = await safeStorage.decryptStringAsync(Buffer.from(record.encryptedStateBase64, "base64")); }
    catch { throw new Error("The protected trial record cannot be unlocked for this Windows account."); }
    try { state = JSON.parse(decrypted.result); }
    catch { throw new Error("The protected trial payload is damaged and cannot be reset automatically."); }
    if (!state || state.version !== 1) throw new Error("The protected trial payload has an unsupported format.");
    isoTimestamp(state.startedAt, "start time");
    isoTimestamp(state.lastSeenAt, "last-seen time");
  } else {
    const startedAt = new Date(now).toISOString();
    state = { version: 1, startedAt, lastSeenAt: startedAt };
  }

  const startedAtMs = isoTimestamp(state.startedAt, "start time");
  const lastSeenAtMs = isoTimestamp(state.lastSeenAt, "last-seen time");
  if (lastSeenAtMs < startedAtMs) throw new Error("Protected trial chronology is invalid.");
  if (now < lastSeenAtMs - CLOCK_ROLLBACK_TOLERANCE_MS) {
    return Object.freeze({
      status: "clock-rollback",
      trialDays: TRIAL_DAYS,
      startedAt: state.startedAt,
      expiresAt: new Date(startedAtMs + TRIAL_DAYS * DAY_MS).toISOString(),
      daysRemaining: null
    });
  }

  state.lastSeenAt = new Date(Math.max(now, lastSeenAtMs)).toISOString();
  const encrypted = await safeStorage.encryptStringAsync(JSON.stringify(state));
  atomicWrite(filename, JSON.stringify({ version: 1, encryptedStateBase64: encrypted.toString("base64") }));
  const expiresAtMs = startedAtMs + TRIAL_DAYS * DAY_MS;
  const remainingMs = expiresAtMs - now;
  return Object.freeze({
    status: remainingMs > 0 ? "trial" : "expired",
    trialDays: TRIAL_DAYS,
    startedAt: state.startedAt,
    expiresAt: new Date(expiresAtMs).toISOString(),
    daysRemaining: Math.max(0, Math.ceil(remainingMs / DAY_MS))
  });
}

module.exports = { getTrialStatus, TRIAL_DAYS };
