const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { openEncryptedDatabase } = require("../src/local-database.cjs");
const { runMigrations } = require("../src/migration-runner.cjs");

test("local migration set applies once and is checksum protected", (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-migrations-"));
  const db = openEncryptedDatabase(path.join(folder, "test.db"), randomBytes(32));
  t.after(() => { if (db.open) db.close(); fs.rmSync(folder, { recursive: true, force: true }); });

  const migrationsDir = path.join(__dirname, "../migrations");
  const first = runMigrations(db, migrationsDir);
  const migrationFiles = fs.readdirSync(migrationsDir).filter((name) => /^\\d{4}_[a-z0-9_-]+\\.sql$/i.test(name)).sort();
  assert.equal(first.length, migrationFiles.length);
  assert.equal(first[0].version, "0001");
  assert.equal(first[1].version, "0002");
  assert.equal(first[2].version, "0003");
  assert.equal(first[3].version, "0004");
  assert.equal(first[4].version, "0005");
  assert.equal(first[5].version, "0006");
  assert.equal(first[3].version, "0004");
  assert.equal(first.at(-1).version, migrationFiles.at(-1).slice(0, 4));
  assert.equal(runMigrations(db, migrationsDir).length, migrationFiles.length);
  assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='patients'").get());
  const practiceColumns = db.pragma("table_info(practices)").map((column) => column.name);
  assert.ok(practiceColumns.includes("address"));
  assert.ok(practiceColumns.includes("timezone"));
  assert.ok(practiceColumns.includes("currency"));
  assert.equal(db.pragma("foreign_keys", { simple: true }), 1);
});

test("migration checksum mismatch stops startup instead of silently applying edits", (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-migration-checksum-"));
  const migrationsDir = path.join(folder, "migrations");
  fs.mkdirSync(migrationsDir);
  const filename = path.join(migrationsDir, "0001_test.sql");
  fs.writeFileSync(filename, "CREATE TABLE first_version (id TEXT PRIMARY KEY);");
  const db = openEncryptedDatabase(path.join(folder, "test.db"), randomBytes(32));
  t.after(() => { if (db.open) db.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  runMigrations(db, migrationsDir);
  fs.writeFileSync(filename, "CREATE TABLE changed_version (id TEXT PRIMARY KEY);");
  assert.throws(() => runMigrations(db, migrationsDir), /has changed/);
});

test("duplicate migration versions are rejected before any migration is applied", (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-migration-duplicate-"));
  const migrationsDir = path.join(folder, "migrations");
  fs.mkdirSync(migrationsDir);
  fs.writeFileSync(path.join(migrationsDir, "0001_first.sql"), "CREATE TABLE first_version (id TEXT PRIMARY KEY);");
  fs.writeFileSync(path.join(migrationsDir, "0001_second.sql"), "CREATE TABLE second_version (id TEXT PRIMARY KEY);");
  const db = openEncryptedDatabase(path.join(folder, "test.db"), randomBytes(32));
  t.after(() => { if (db.open) db.close(); fs.rmSync(folder, { recursive: true, force: true }); });

  assert.throws(() => runMigrations(db, migrationsDir), /Multiple local migration files use version 0001/);
  assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='schema_migrations'").get(), undefined);
  assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='first_version'").get(), undefined);
});

test("symbolic-link migration files are rejected before schema tracking is created", (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-migration-link-"));
  const migrationsDir = path.join(folder, "migrations");
  fs.mkdirSync(migrationsDir);
  const target = path.join(folder, "outside.sql");
  fs.writeFileSync(target, "CREATE TABLE linked_migration (id TEXT PRIMARY KEY);");
  try {
    fs.symlinkSync(target, path.join(migrationsDir, "0001_linked.sql"), "file");
  } catch (error) {
    fs.rmSync(folder, { recursive: true, force: true });
    if (error && ["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) return t.skip("Symbolic-link creation is not permitted in this environment.");
    throw error;
  }
  const db = openEncryptedDatabase(path.join(folder, "test.db"), randomBytes(32));
  t.after(() => { if (db.open) db.close(); fs.rmSync(folder, { recursive: true, force: true }); });

  assert.throws(() => runMigrations(db, migrationsDir), /must be a regular file/);
  assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='schema_migrations'").get(), undefined);
});

test("symbolic-link migration directories are rejected", (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-migration-dir-link-"));
  const actual = path.join(folder, "actual-migrations");
  const linked = path.join(folder, "linked-migrations");
  fs.mkdirSync(actual);
  try {
    fs.symlinkSync(actual, linked, "junction");
  } catch (error) {
    fs.rmSync(folder, { recursive: true, force: true });
    if (error && ["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) return t.skip("Directory symbolic-link creation is not permitted in this environment.");
    throw error;
  }
  const db = openEncryptedDatabase(path.join(folder, "test.db"), randomBytes(32));
  t.after(() => { if (db.open) db.close(); fs.rmSync(folder, { recursive: true, force: true }); });

  assert.throws(() => runMigrations(db, linked), /must be a real directory/);
  assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='schema_migrations'").get(), undefined);
});
