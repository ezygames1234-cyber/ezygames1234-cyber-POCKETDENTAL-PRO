const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { openEncryptedDatabase } = require("../src/local-database.cjs");
const { runMigrations } = require("../src/migration-runner.cjs");
const { LocalAuthService } = require("../src/local-auth-service.cjs");
const { PatientService } = require("../src/patient-service.cjs");
const { createBackup, verifyBackup, restoreBackupToDirectory } = require("../src/backup-service.cjs");

test("encrypted backup restores with recovery passphrase and rejects wrong password or tampering", (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-backup-test-"));
  const databasePath = path.join(folder, "clinic.sqlite");
  const databaseKey = randomBytes(32);
  const db = openEncryptedDatabase(databasePath, databaseKey);
  t.after(() => { if (db.open) db.close(); fs.rmSync(folder, { recursive: true, force: true }); });

  runMigrations(db, path.join(__dirname, "../migrations"));
  const auth = new LocalAuthService(db);
  auth.bootstrapOwner({
    clinicName: "Synthetic Backup Clinic",
    fullName: "Synthetic Owner",
    username: "backup.owner",
    password: "Synthetic-Backup-Password-123"
  });
  const patients = new PatientService(db, auth);
  patients.register({ fullName: "Backup Fixture Patient", phone: "9000000002", gender: "Male" });

  const destination = path.join(folder, "exports");
  const passphrase = "Portable-Recovery-Passphrase-2026";
  const result = createBackup(db, databasePath, databaseKey, destination, passphrase, "0.1.0");
  assert.ok(fs.existsSync(path.join(result.backupPath, "clinic.sqlite")));
  assert.ok(fs.existsSync(path.join(result.backupPath, "key.recovery.json")));
  assert.ok(fs.existsSync(path.join(result.backupPath, "manifest.json")));
  const recoveryEnvelopeText = fs.readFileSync(path.join(result.backupPath, "key.recovery.json"), "utf8");
  assert.equal(recoveryEnvelopeText.includes(databaseKey.toString("base64")), false, "backup must not store the raw database key");

  const recovered = verifyBackup(result.backupPath, passphrase);
  assert.equal(recovered.valid, true);
  assert.equal(recovered.integrity, "ok");
  assert.equal(recovered.schemaVersion, "0006");
  assert.equal(recovered.fileCount, 2);

  const restoreDirectory = path.join(folder, "restored-clinic");
  const restored = restoreBackupToDirectory(result.backupPath, passphrase, restoreDirectory);
  assert.equal(restored.integrity, "ok");
  assert.equal(restored.schemaVersion, "0006");
  const restoredDb = openEncryptedDatabase(restored.databasePath, restored.databaseKey);
  assert.equal(restoredDb.prepare("SELECT full_name FROM patients LIMIT 1").get().full_name, "Backup Fixture Patient");
  restoredDb.close();
  assert.throws(() => restoreBackupToDirectory(result.backupPath, passphrase, restoreDirectory), /already exists/);

  assert.throws(() => verifyBackup(result.backupPath, "Wrong-Recovery-Passphrase"), /incorrect|damaged/);

  const backupDb = path.join(result.backupPath, "clinic.sqlite");
  const file = fs.openSync(backupDb, "r+");
  try {
    const byte = Buffer.alloc(1);
    fs.readSync(file, byte, 0, 1, 80);
    byte[0] = byte[0] ^ 0xff;
    fs.writeSync(file, byte, 0, 1, 80);
  } finally {
    fs.closeSync(file);
  }
  assert.throws(() => verifyBackup(result.backupPath, passphrase), /integrity check failed/);
});

test("backup refuses a weak recovery passphrase", (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-backup-weak-"));
  const databasePath = path.join(folder, "clinic.sqlite");
  const key = randomBytes(32);
  const db = openEncryptedDatabase(databasePath, key);
  t.after(() => { if (db.open) db.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  assert.throws(() => createBackup(db, databasePath, key, path.join(folder, "exports"), "short"), /12–256/);
});
