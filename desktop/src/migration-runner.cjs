const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");

function runMigrations(db, migrationsDirectory) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      checksum TEXT NOT NULL,
      applied_at TEXT NOT NULL
    )
  `);

  const files = fs.readdirSync(migrationsDirectory)
    .filter((name) => /^\d{4}_[a-z0-9_-]+\.sql$/i.test(name))
    .sort();

  for (const filename of files) {
    const version = filename.slice(0, 4);
    const fullPath = path.join(migrationsDirectory, filename);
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
