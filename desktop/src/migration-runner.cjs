const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");

function lstatIfPresent(filename) {
  try { return fs.lstatSync(filename); }
  catch (error) {
    if (error && error.code === "ENOENT") return null;
    throw error;
  }
}

function collectMigrations(migrationsDirectory) {
  const directoryStat = lstatIfPresent(migrationsDirectory);
  if (!directoryStat || !directoryStat.isDirectory() || directoryStat.isSymbolicLink()) {
    throw new Error("The local migration directory must be a real directory, not a symbolic link.");
  }

  const filenames = fs.readdirSync(migrationsDirectory)
    .filter((name) => /^\d{4}_[a-z0-9_-]+\.sql$/i.test(name))
    .sort();
  const versions = new Set();

  // Validate the complete migration inventory before changing the database.
  // This prevents a malformed later file or duplicate version from leaving
  // an otherwise healthy clinic database on a partially upgraded schema.
  return filenames.map((filename) => {
    const version = filename.slice(0, 4);
    if (versions.has(version)) {
      throw new Error("Multiple local migration files use version " + version + ". Database startup was stopped safely.");
    }
    versions.add(version);

    const fullPath = path.join(migrationsDirectory, filename);
    const fileStat = lstatIfPresent(fullPath);
    if (!fileStat || !fileStat.isFile() || fileStat.isSymbolicLink()) {
      throw new Error("Local migration " + filename + " must be a regular file, not a symbolic link or special file.");
    }
    return { filename, version, fullPath };
  });
}

function runMigrations(db, migrationsDirectory) {
  const migrations = collectMigrations(migrationsDirectory);

  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      checksum TEXT NOT NULL,
      applied_at TEXT NOT NULL
    )
  `);

  for (const migration of migrations) {
    const { version, fullPath } = migration;
    const sql = fs.readFileSync(fullPath, "utf8");
    const checksum = createHash("sha256").update(sql).digest("hex");
    const existing = db.prepare("SELECT checksum FROM schema_migrations WHERE version = ?").get(version);

    if (existing) {
      if (existing.checksum !== checksum) {
        throw new Error("Applied local migration " + version + " has changed. Database startup was stopped safely.");
      }
      continue;
    }

    const apply = db.transaction(() => {
      db.exec(sql);
      db.prepare("INSERT INTO schema_migrations(version, checksum, applied_at) VALUES (?, ?, ?)")
        .run(version, checksum, new Date().toISOString());
    });
    apply();
  }

  return db.prepare("SELECT version, checksum, applied_at FROM schema_migrations ORDER BY version").all();
}

module.exports = { runMigrations };
