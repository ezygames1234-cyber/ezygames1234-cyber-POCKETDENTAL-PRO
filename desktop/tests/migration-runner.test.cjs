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
  assert.equal(first.length, 20);
  assert.equal(first[0].version, "0001");
  assert.equal(first[1].version, "0002");
  assert.equal(first[2].version, "0003");
  assert.equal(first[3].version, "0004");
  assert.equal(first[4].version, "0005");
  assert.equal(first[5].version, "0006");
  assert.equal(first[3].version, "0004");
  assert.equal(first.at(-1).version, "0020");
  assert.equal(runMigrations(db, migrationsDir).length, 20);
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
