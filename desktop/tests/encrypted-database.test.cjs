const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { openEncryptedDatabase } = require("../src/local-database.cjs");

test("encrypted database persists data and rejects an incorrect key", (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-db-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const filename = path.join(folder, "clinic.db");
  const key = randomBytes(32);
  const sentinel = "SYNTHETIC-POCKETDENTAL-ENCRYPTION-CHECK-7f91";

  const db = openEncryptedDatabase(filename, key);
  db.exec("CREATE TABLE synthetic_check (id INTEGER PRIMARY KEY, value TEXT NOT NULL)");
  db.prepare("INSERT INTO synthetic_check(value) VALUES (?)").run(sentinel);
  assert.equal(db.pragma("foreign_keys", { simple: true }), 1);
  assert.equal(db.pragma("journal_mode", { simple: true }).toLowerCase(), "wal");
  const plaintext = Buffer.from(sentinel, "utf8");
  for (const suffix of ["", "-wal", "-shm"]) {
    const sidecar = filename + suffix;
    if (fs.existsSync(sidecar)) {
      assert.equal(fs.readFileSync(sidecar).includes(plaintext), false, suffix || "database file must not expose plaintext fixture");
    }
  }
  db.close();
  const reopened = openEncryptedDatabase(filename, key);
  assert.equal(reopened.prepare("SELECT value FROM synthetic_check WHERE id = 1").get().value, sentinel);
  reopened.close();

  const wrongKey = randomBytes(32);
  assert.throws(() => openEncryptedDatabase(filename, wrongKey));
});

test("database refuses missing or malformed encryption keys", () => {
  assert.throws(() => openEncryptedDatabase(path.join(os.tmpdir(), "not-created.db"), Buffer.alloc(0)), /32 random bytes/);
});

test("encrypted database recovers committed WAL data and rolls back an interrupted write", (t) => {
  const { spawnSync } = require("node:child_process");
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-crash-recovery-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const filename = path.join(folder, "clinic.db");
  const key = randomBytes(32);
  const modulePath = path.resolve(__dirname, "../src/local-database.cjs");
  const childScript = [
    'const { openEncryptedDatabase } = require(' + JSON.stringify(modulePath) + ');',
    'const db = openEncryptedDatabase(' + JSON.stringify(filename) + ', Buffer.from(' + JSON.stringify(key.toString("hex")) + ', "hex"));',
    'db.exec("CREATE TABLE recovery_check (id INTEGER PRIMARY KEY, value TEXT NOT NULL)");',
    'db.prepare("INSERT INTO recovery_check(value) VALUES (?)").run("committed-before-crash");',
    'db.exec("BEGIN IMMEDIATE");',
    'db.prepare("INSERT INTO recovery_check(value) VALUES (?)").run("must-rollback-after-crash");',
    'process.exit(73);'
  ].join("\n");
  const child = spawnSync(process.execPath, ["-e", childScript], { encoding: "utf8" });
  assert.equal(child.status, 73, child.stderr || "child process should exit abruptly after an uncommitted WAL write");

  const recovered = openEncryptedDatabase(filename, key);
  try {
    assert.equal(recovered.pragma("integrity_check", { simple: true }), "ok");
    const values = recovered.prepare("SELECT value FROM recovery_check ORDER BY id").all().map((row) => row.value);
    assert.deepEqual(values, ["committed-before-crash"]);
  } finally {
    recovered.close();
  }
});

test("database refuses a symlinked database file without touching its target", (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-db-link-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const target = path.join(folder, "target.db");
  const filename = path.join(folder, "clinic.db");
  fs.writeFileSync(target, "preserve");
  try { fs.symlinkSync(target, filename, "file"); }
  catch (error) { t.skip("This Windows environment does not permit file symbolic links: " + error.message); return; }
  assert.throws(() => openEncryptedDatabase(filename, randomBytes(32)), /regular file/);
  assert.equal(fs.readFileSync(target, "utf8"), "preserve");
});

test("database refuses symlinked WAL sidecars without touching their targets", (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-db-wal-link-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const target = path.join(folder, "wal-target");
  fs.writeFileSync(target, "preserve");
  try { fs.symlinkSync(target, path.join(folder, "clinic.db-wal"), "file"); }
  catch (error) { t.skip("This Windows environment does not permit file symbolic links: " + error.message); return; }
  assert.throws(() => openEncryptedDatabase(path.join(folder, "clinic.db"), randomBytes(32)), /regular file/);
  assert.equal(fs.readFileSync(target, "utf8"), "preserve");
});

test("database refuses a symlinked parent directory", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-db-parent-link-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const target = path.join(root, "target");
  const linked = path.join(root, "linked");
  fs.mkdirSync(target);
  try { fs.symlinkSync(target, linked, "junction"); }
  catch (error) { t.skip("This Windows environment does not permit directory symbolic links: " + error.message); return; }
  assert.throws(() => openEncryptedDatabase(path.join(linked, "clinic.db"), randomBytes(32)), /real directory/);
});
