const fs = require("node:fs");
const path = require("node:path");

function lstatIfPresent(filename) {
  try { return fs.lstatSync(filename); }
  catch (error) {
    if (error && error.code === "ENOENT") return null;
    throw error;
  }
}

function requireRealDirectory(directory, label) {
  const stat = lstatIfPresent(directory);
  if (!stat) throw new Error(label + " directory is missing; startup stopped to protect existing data.");
  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error(label + " path must be a real directory, not a symbolic link.");
  }
}

function requireRegularFile(filename, label) {
  const stat = lstatIfPresent(filename);
  if (!stat) return false;
  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error(label + " must be a regular file, not a symbolic link or special file. Startup stopped to protect existing data.");
  }
  return true;
}

function resolveClinicDataDirectory(userDataPath) {
  const root = path.resolve(userDataPath);
  fs.mkdirSync(root, { recursive: true });
  requireRealDirectory(root, "Clinic data root");

  const current = path.join(root, "clinic-data");
  const currentStat = lstatIfPresent(current);
  if (currentStat) {
    requireRealDirectory(current, "Current clinic data");
    return current;
  }

  // Never choose arbitrarily between multiple interrupted-restore snapshots.
  // Preserve every candidate and stop for explicit recovery instead.
  const recoveryNames = fs.readdirSync(root)
    .filter((name) => name.startsWith("clinic-data.pre-restore-"))
    .sort();
  if (recoveryNames.length > 1) {
    throw new Error("Multiple previous clinic data folders were found. Startup stopped without changing them so the correct recovery can be selected safely.");
  }
  if (recoveryNames.length === 1) {
    const previous = path.join(root, recoveryNames[0]);
    requireRealDirectory(previous, "Previous clinic data");
    fs.renameSync(previous, current);
    return current;
  }

  const legacyDatabase = path.join(root, "clinic.sqlite");
  const legacyKey = path.join(root, "database-key.v1.json");
  const hasLegacyDatabase = requireRegularFile(legacyDatabase, "Previous clinic database");
  const hasLegacyKey = requireRegularFile(legacyKey, "Previous database key");
  if (hasLegacyDatabase || hasLegacyKey) {
    if (!hasLegacyDatabase || !hasLegacyKey) {
      throw new Error("Previous local clinic files are incomplete. Startup stopped to protect existing data.");
    }

    const legacyWal = path.join(root, "clinic.sqlite-wal");
    const legacyShm = path.join(root, "clinic.sqlite-shm");
    requireRegularFile(legacyWal, "Previous clinic database WAL");
    requireRegularFile(legacyShm, "Previous clinic database shared-memory file");

    fs.mkdirSync(current, { recursive: false });
    const moved = [];
    try {
      for (const filename of ["clinic.sqlite", "database-key.v1.json", "clinic.sqlite-wal", "clinic.sqlite-shm"]) {
        const source = path.join(root, filename);
        if (lstatIfPresent(source)) {
          const target = path.join(current, filename);
          fs.renameSync(source, target);
          moved.push([target, source]);
        }
      }
    } catch (error) {
      let rollbackError = null;
      for (const [target, original] of moved.reverse()) {
        try {
          if (lstatIfPresent(target) && !lstatIfPresent(original)) fs.renameSync(target, original);
        } catch (restoreError) {
          rollbackError = rollbackError || restoreError;
        }
      }
      try { fs.rmdirSync(current); } catch (cleanupError) {
        // Leave a non-empty directory untouched; never recursively delete clinic data.
        rollbackError = rollbackError || cleanupError;
      }
      if (rollbackError) {
        throw new Error("Legacy clinic migration failed and automatic rollback was incomplete. Existing files were preserved where possible. Original error: " + error.message + "; rollback error: " + rollbackError.message);
      }
      throw error;
    }
    return current;
  }

  fs.mkdirSync(current, { recursive: false });
  return current;
}

module.exports = { resolveClinicDataDirectory };
