const fs = require("node:fs");
const path = require("node:path");

function resolveClinicDataDirectory(userDataPath) {
  const root = path.resolve(userDataPath);
  const current = path.join(root, "clinic-data");
  fs.mkdirSync(root, { recursive: true });
  if (fs.existsSync(current)) return current;

  const previous = fs.readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith("clinic-data.pre-restore-"))
    .map((entry) => path.join(root, entry.name))
    .sort()
    .reverse();
  if (previous.length) {
    fs.renameSync(previous[0], current);
    return current;
  }

  const legacyDatabase = path.join(root, "clinic.sqlite");
  const legacyKey = path.join(root, "database-key.v1.json");
  const hasLegacyDatabase = fs.existsSync(legacyDatabase);
  const hasLegacyKey = fs.existsSync(legacyKey);
  if (hasLegacyDatabase || hasLegacyKey) {
    if (!hasLegacyDatabase || !hasLegacyKey) {
      throw new Error("Previous local clinic files are incomplete. Startup stopped to protect existing data.");
    }
    fs.mkdirSync(current, { recursive: false });
    const moved = [];
    try {
      for (const filename of ["clinic.sqlite", "database-key.v1.json", "clinic.sqlite-wal", "clinic.sqlite-shm"]) {
        const source = path.join(root, filename);
        if (fs.existsSync(source)) {
          const target = path.join(current, filename);
          fs.renameSync(source, target);
          moved.push([target, source]);
        }
      }
    } catch (error) {
      for (const [target, source] of moved.reverse()) {
        if (fs.existsSync(target)) fs.renameSync(target, source);
      }
      fs.rmSync(current, { recursive: true, force: true });
      throw error;
    }
    return current;
  }

  fs.mkdirSync(current, { recursive: false });
  return current;
}

module.exports = { resolveClinicDataDirectory };
