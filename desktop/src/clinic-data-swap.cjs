const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

function swapClinicDataDirectory(currentDirectory, stagingDirectory) {
  const current = path.resolve(currentDirectory);
  const staging = path.resolve(stagingDirectory);
  if (!fs.existsSync(current) || !fs.statSync(current).isDirectory()) {
    throw new Error("Current clinic data directory is missing; restore was not started.");
  }
  if (!fs.existsSync(staging) || !fs.statSync(staging).isDirectory()) {
    throw new Error("Verified restore staging directory is missing; current clinic data was not changed.");
  }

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
