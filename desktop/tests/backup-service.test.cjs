const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomBytes, randomUUID } = require("node:crypto");
const { openEncryptedDatabase } = require("../src/local-database.cjs");
const { runMigrations } = require("../src/migration-runner.cjs");
const { LocalAuthService } = require("../src/local-auth-service.cjs");
const { PatientService } = require("../src/patient-service.cjs");
const { createBackup, verifyBackup, restoreBackupToDirectory } = require("../src/backup-service.cjs");
const { RadiographService } = require("../src/radiograph-service.cjs");
const { AppointmentService } = require("../src/appointment-service.cjs");
const { TreatmentPlanService } = require("../src/treatment-plan-service.cjs");
const { BillingService } = require("../src/billing-service.cjs");
const { LabOrderService } = require("../src/lab-order-service.cjs");
const { InventoryService } = require("../src/inventory-service.cjs");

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
  const patient = patients.register({ fullName: "Backup Fixture Patient", phone: "9000000002", gender: "Male" });
  const radiographs = new RadiographService(db, auth, databaseKey);
  const imageBytes = Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0,0,0,13,0x49,0x48,0x44,0x52,0,0,0,1,0,0,0,1]);
  const radiograph = radiographs.addBuffer(patient.id, { imageType: "RVG", label: "Synthetic backup RVG", fdiCode: "36" }, imageBytes);

  // Build one representative cross-module clinic record set before taking the snapshot.
  const branch = patients.listBranches()[0];
  const appointmentDay = new Date(Date.now() + 3 * 86400000 + 330 * 60000).toISOString().slice(0, 10);
  const appointment = new AppointmentService(db, auth).create({
    patientId: patient.id, branchId: branch.id, startsAt: appointmentDay + "T10:00",
    duration: 30, reason: "Synthetic backup review", submissionKey: randomUUID()
  });
  const treatmentPlans = new TreatmentPlanService(db, auth);
  const plan = treatmentPlans.create(patient.id, {
    title: "Synthetic backup treatment",
    items: [{ procedureName: "Restoration", fdiCode: "36", quantity: 1, unitFeePaise: 125000 }]
  });
  treatmentPlans.recordConsent(patient.id, plan.id, {
    signerName: "Synthetic Patient",
    signerRelationship: "Patient",
    consentMethod: "WRITTEN",
    consentStatement: "Synthetic backup fixture consent statement confirming explanation and agreement."
  });
  treatmentPlans.updateStatus(patient.id, plan.id, "ACTIVE");
  const billing = new BillingService(db, auth);
  const invoice = billing.create(patient.id, { treatmentPlanId: plan.id, notes: "Synthetic backup invoice" });
  billing.issue(patient.id, invoice.id);
  billing.recordPayment(patient.id, invoice.id, { amountPaise: 25000, paymentMethod: "UPI", reference: "SYNTHETIC-BACKUP" });
  const lab = new LabOrderService(db, auth).create(patient.id, {
    treatmentPlanId: plan.id, workType: "Synthetic Zirconia Crown", labName: "Synthetic Backup Lab",
    dueDate: "2027-01-15", feePaise: 50000, fdiCode: "36"
  });
  const inventory = new InventoryService(db, auth);
  const stock = inventory.create({ itemName: "Synthetic Zirconia Block", category: "Dental material", unit: "PCS", reorderLevelMilli: 1000 });
  inventory.move(stock.id, { movementType: "STOCK_IN", quantityMilli: 5000, notes: "Synthetic backup stock" });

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
  assert.equal(recovered.schemaVersion, db.prepare("SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1").get().version);
  assert.equal(recovered.fileCount, 2);

  const restoreDirectory = path.join(folder, "restored-clinic");
  const restored = restoreBackupToDirectory(result.backupPath, passphrase, restoreDirectory);
  assert.equal(restored.integrity, "ok");
  assert.equal(restored.schemaVersion, db.prepare("SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1").get().version);
  const restoredDb = openEncryptedDatabase(restored.databasePath, restored.databaseKey);
  assert.equal(restoredDb.prepare("SELECT full_name FROM patients LIMIT 1").get().full_name, "Backup Fixture Patient");
  const restoredAuth = new LocalAuthService(restoredDb);
  restoredAuth.session = { userId: restoredDb.prepare("SELECT id FROM local_users WHERE username_norm = ?").get("backup.owner").id, practiceId: restoredDb.prepare("SELECT id FROM practices LIMIT 1").get().id, role: "owner", username: "backup.owner", fullName: "Synthetic Owner", clinicName: "Synthetic Backup Clinic", lastActivityAt: Date.now() };
  const restoredRadiographs = new RadiographService(restoredDb, restoredAuth, restored.databaseKey);
  const restoredImage = restoredRadiographs.get(patient.id, radiograph.id);
  assert.equal(restoredImage.fdiCode, "36");
  assert.deepEqual(Buffer.from(restoredImage.base64, "base64"), imageBytes, "encrypted RVG bytes must survive backup and clean-directory restore");

  assert.equal(restoredDb.prepare("SELECT id FROM appointments WHERE id=? AND patient_id=?").get(appointment.id, patient.id).id, appointment.id);
  const restoredPlan = new TreatmentPlanService(restoredDb, restoredAuth).get(patient.id, plan.id);
  assert.equal(restoredPlan.status, "ACTIVE");
  assert.equal(restoredPlan.items[0].fdiCode, "36");
  const restoredInvoice = new BillingService(restoredDb, restoredAuth).get(patient.id, invoice.id);
  assert.equal(restoredInvoice.status, "PARTIALLY_PAID");
  assert.equal(restoredInvoice.paidPaise, 25000);
  assert.equal(restoredInvoice.balancePaise, 100000);
  const restoredLab = new LabOrderService(restoredDb, restoredAuth).get(patient.id, lab.id);
  assert.equal(restoredLab.workType, "Synthetic Zirconia Crown");
  assert.equal(restoredLab.events.length, 1);
  const restoredStock = new InventoryService(restoredDb, restoredAuth).list().find(item => item.id === stock.id);
  assert.equal(restoredStock.currentQuantityMilli, 5000);
  assert.equal(restoredDb.prepare("SELECT count(*) AS count FROM audit_logs").get().count > 0, true);
  restoredDb.close();
  assert.throws(() => restoreBackupToDirectory(result.backupPath, passphrase, restoreDirectory), /already exists/);

  // Simulate a process-level copy failure after a partial staging file exists.
  // The final clinic folder must stay absent and the portable source backup untouched.
  const interruptedDestination = path.join(folder, "interrupted-clinic");
  const sourceBackupFiles = ["clinic.sqlite", "key.recovery.json", "manifest.json"].map(name => ({
    name, bytes: fs.readFileSync(path.join(result.backupPath, name))
  }));
  const originalCopyFileSync = fs.copyFileSync;
  try {
    fs.copyFileSync = function(source, target, ...args) {
      if (String(target).includes(".partial-")) {
        originalCopyFileSync.call(fs, source, target, ...args);
        fs.truncateSync(target, 64);
        throw new Error("Synthetic interrupted restore copy");
      }
      return originalCopyFileSync.call(fs, source, target, ...args);
    };
    assert.throws(
      () => restoreBackupToDirectory(result.backupPath, passphrase, interruptedDestination),
      /Synthetic interrupted restore copy/
    );
  } finally {
    fs.copyFileSync = originalCopyFileSync;
  }
  assert.equal(fs.existsSync(interruptedDestination), false, "interrupted restore must not publish a clinic directory");
  assert.deepEqual(
    fs.readdirSync(folder).filter(name => name.startsWith("interrupted-clinic.partial-")),
    [],
    "interrupted restore must remove its partial staging directory"
  );
  for (const sourceFile of sourceBackupFiles) {
    assert.deepEqual(
      fs.readFileSync(path.join(result.backupPath, sourceFile.name)),
      sourceFile.bytes,
      "interrupted restore must preserve source backup file " + sourceFile.name
    );
  }

  assert.throws(() => verifyBackup(result.backupPath, "Wrong-Recovery-Passphrase"), /incorrect|damaged/);

  const manifestPath = path.join(result.backupPath, "manifest.json");
  const originalManifest = fs.readFileSync(manifestPath, "utf8");
  const malformedManifest = JSON.parse(originalManifest);
  malformedManifest.files["clinic.sqlite"].sha256 = "not-a-sha256";
  fs.writeFileSync(manifestPath, JSON.stringify(malformedManifest));
  assert.throws(() => verifyBackup(result.backupPath, passphrase), /manifest metadata is invalid/);
  fs.writeFileSync(manifestPath, originalManifest);
  fs.writeFileSync(manifestPath, " ".repeat(64 * 1024 + 1));
  assert.throws(() => verifyBackup(result.backupPath, passphrase), /oversized or damaged/);
  fs.writeFileSync(manifestPath, originalManifest);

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


test("backup publication is atomic and removes staging data when checkpoint is busy", (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-backup-atomic-"));
  const databasePath = path.join(folder, "clinic.sqlite");
  const key = randomBytes(32);
  const db = openEncryptedDatabase(databasePath, key);
  t.after(() => { if (db.open) db.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  const destination = path.join(folder, "exports");
  const busyDb = {
    pragma(name) {
      assert.equal(name, "wal_checkpoint(TRUNCATE)");
      return [{ busy: 1 }];
    }
  };
  assert.throws(
    () => createBackup(busyDb, databasePath, key, destination, "Atomic-Recovery-Passphrase-2026"),
    /Database is busy/
  );
  assert.deepEqual(fs.readdirSync(destination), [], "failed backup must not publish a partial backup folder");
});

test("backup verification rejects symlinked manifest files", (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-backup-symlink-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const target = path.join(folder, "external-manifest.json");
  const manifest = path.join(folder, "manifest.json");
  fs.writeFileSync(target, JSON.stringify({ formatVersion: 1, product: "POCKETDENTAL PRO" }));
  try {
    fs.symlinkSync(target, manifest, "file");
  } catch (error) {
    t.skip("This Windows environment does not permit creating symbolic links: " + error.message);
    return;
  }
  assert.throws(
    () => verifyBackup(folder, "Symlink-Recovery-Passphrase-2026"),
    /manifest is missing, oversized or damaged/
  );
});


test("backup refuses a symlinked clinic database without copying external data", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-backup-db-link-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const target = path.join(root, "external-clinic.sqlite");
  const linkedDatabase = path.join(root, "clinic.sqlite");
  fs.writeFileSync(target, "external protected clinic database");
  try { fs.symlinkSync(target, linkedDatabase, "file"); }
  catch (error) { t.skip("This environment does not permit creating file symbolic links: " + error.message); return; }
  const db = { pragma() { throw new Error("Backup must reject the source path before checkpointing."); } };
  assert.throws(() => createBackup(db, linkedDatabase, randomBytes(32), path.join(root, "backups"), "Synthetic-Backup-Passphrase-123"), /symbolic links/);
  assert.equal(fs.readFileSync(target, "utf8"), "external protected clinic database");
  assert.equal(fs.existsSync(path.join(root, "backups")), false);
});

test("backup refuses a symlinked destination directory without writing through it", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-backup-dest-link-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "clinic.sqlite");
  const realDestination = path.join(root, "real-backups");
  const linkedDestination = path.join(root, "backups");
  fs.writeFileSync(source, "synthetic encrypted database bytes");
  fs.mkdirSync(realDestination);
  try { fs.symlinkSync(realDestination, linkedDestination, "junction"); }
  catch (error) { t.skip("This environment does not permit creating directory symbolic links: " + error.message); return; }
  const db = { pragma() { return [{ busy: 0 }]; }, prepare() { return { get() { return { version: 1 }; } }; } };
  assert.throws(() => createBackup(db, source, randomBytes(32), linkedDestination, "Synthetic-Backup-Passphrase-123"), /symbolic links/);
  assert.deepEqual(fs.readdirSync(realDestination), []);
});

test("restore refuses an existing dangling symbolic-link destination before reading the backup", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-restore-dangling-link-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const missingTarget = path.join(root, "missing-target");
  const destination = path.join(root, "restored-clinic");
  try { fs.symlinkSync(missingTarget, destination, "junction"); }
  catch (error) { t.skip("This environment does not permit creating directory symbolic links: " + error.message); return; }
  assert.throws(() => restoreBackupToDirectory(path.join(root, "not-a-backup"), "Synthetic-Backup-Passphrase-123", destination), /already exists or is a special path/);
  assert.equal(fs.lstatSync(destination).isSymbolicLink(), true);
});


test("backup preflights every destination ancestor before creating folders through a link", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-backup-parent-link-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "clinic.sqlite");
  const external = path.join(root, "external");
  const linkedParent = path.join(root, "linked-parent");
  fs.writeFileSync(source, "synthetic encrypted database bytes");
  fs.mkdirSync(external);
  try { fs.symlinkSync(external, linkedParent, "junction"); }
  catch (error) { t.skip("This environment does not permit creating directory symbolic links: " + error.message); return; }
  const db = { pragma() { throw new Error("Backup must reject linked destination ancestors before checkpointing."); } };
  assert.throws(() => createBackup(db, source, randomBytes(32), path.join(linkedParent, "new-backups"), "Synthetic-Backup-Passphrase-123"), /symbolic links/);
  assert.deepEqual(fs.readdirSync(external), [], "No directory may be created through the linked parent.");
});
