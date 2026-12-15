const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

function requireRealDirectory(directory, label) {
  let stat;
  try { stat = fs.lstatSync(directory); }
  catch { throw new Error(label + " directory is missing; restore was not started."); }
  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error(label + " path must be a real directory, not a symbolic link.");
  }
}

function swapClinicDataDirectory(currentDirectory, stagingDirectory) {
  const current = path.resolve(currentDirectory);
  const staging = path.resolve(stagingDirectory);
  if (current === staging) {
    throw new Error("Restore staging directory must be different from the current clinic data directory.");
  }
  // Directory renames must stay on the same volume. Requiring sibling folders
  // also prevents a caller from moving an unrelated path into the live data slot.
  if (path.dirname(current) !== path.dirname(staging)) {
    throw new Error("Restore staging directory must be a sibling of the current clinic data directory.");
  }
  requireRealDirectory(current, "Current clinic data");
  requireRealDirectory(staging, "Verified restore staging");

  const previous = current + ".pre-restore-" + new Date().toISOString().replace(/[:.]/g, "-") + "-" + randomUUID().slice(0, 8);
  fs.renameSync(current, previous);
  try {
    fs.renameSync(staging, current);
  } catch (error) {
    try {
      fs.renameSync(previous, current);
    } catch (rollbackError) {
      error.previousDirectory = previous;
      error.rollbackError = rollbackError;
    }
    throw error;
  }
  return previous;
}

module.exports = { swapClinicDataDirectory };
