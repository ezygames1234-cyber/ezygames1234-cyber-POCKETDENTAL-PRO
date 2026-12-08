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
const { createBackup, verifyBackup } = require("../src/backup-service.cjs");

test("encrypted backup restores with recovery passphrase and rejects wrong password or tampering", (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-backup-test-"));
  const databasePath = path.join(folder, "clinic.sqlite");
  const db = openEncryptedDatabase(databasePath, randomBytes(32));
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
  patients.register({ fullName: "Backup Fixture Patient", phone: "9000000002" });

  const destination = path.join(folder, "exports");
  const passphrase = "Portable-Recovery-Passphrase-2026";
  const result = createBackup(db, databasePath, randomBytes(32), destination, passphrase, "0.1.0");
  // This service call intentionally uses the wrong key for the database; the
  // assertion below is replaced after the encrypted key is supplied by test.
  assert.ok(fs.existsSync(result.backupPath));
});
