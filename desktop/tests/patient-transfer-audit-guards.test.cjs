"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomBytes, randomUUID } = require("node:crypto");
const { openEncryptedDatabase } = require("../src/local-database.cjs");
const { runMigrations } = require("../src/migration-runner.cjs");
const { LocalAuthService } = require("../src/local-auth-service.cjs");
const { PatientTransferService } = require("../src/patient-transfer-service.cjs");

function fixture(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-transfer-audit-"));
  const db = openEncryptedDatabase(path.join(folder, "clinic.sqlite"), randomBytes(32));
  t.after(() => { if (db.open) db.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  runMigrations(db, path.join(__dirname, "../migrations"));
  const auth = new LocalAuthService(db);
  const owner = auth.bootstrapOwner({ clinicName: "Synthetic Transfer Audit Clinic", fullName: "Synthetic Owner", username: "transfer.audit.owner", password: "Synthetic-Transfer-Audit-Password-123" });
  const transfer = new PatientTransferService(db, auth, null);
  return { db, auth, owner, transfer };
}

function addMember(db, practiceId, role, active = 1, userActive = 1) {
  const id = randomUUID(), now = new Date().toISOString();
  db.prepare("INSERT INTO local_users(id,username,username_norm,full_name,password_salt_hex,password_hash_hex,active,created_at) VALUES(?,?,?,?,?,?,?,?)")
    .run(id, "transfer-" + id, "transfer-" + id, "Synthetic " + role, "a".repeat(32), "b".repeat(128), userActive, now);
  db.prepare("INSERT INTO practice_members(id,practice_id,local_user_id,role,active,created_at) VALUES(?,?,?,?,?,?)")
    .run(randomUUID(), practiceId, id, role, active, now);
  return id;
}

function insertAudit(db, practiceId, actorId, action = "PATIENT_EXPORT_COMPLETED", entityId = practiceId) {
  db.prepare("INSERT INTO audit_logs(id,practice_id,actor_user_id,action,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,?,'practice',?,'{}',?)")
    .run(randomUUID(), practiceId, actorId, action, entityId, new Date().toISOString());
}

test("patient transfer audit events require active same-clinic owner/admin actors", (t) => {
  const { db, owner } = fixture(t);
  const dentist = addMember(db, owner.practiceId, "dentist");
  const inactiveAdminMembership = addMember(db, owner.practiceId, "admin", 0, 1);
  const inactiveAdminUser = addMember(db, owner.practiceId, "admin", 1, 0);
  assert.throws(() => insertAudit(db, owner.practiceId, dentist), /active clinic owner or administrator/);
  assert.throws(() => insertAudit(db, owner.practiceId, inactiveAdminMembership), /active clinic owner or administrator/);
  assert.throws(() => insertAudit(db, owner.practiceId, inactiveAdminUser), /active clinic owner or administrator/);
  assert.throws(() => insertAudit(db, owner.practiceId, owner.userId, "PATIENT_IMPORT_COMPLETED", randomUUID()), /active clinic owner or administrator/);
  insertAudit(db, owner.practiceId, owner.userId);
  insertAudit(db, owner.practiceId, owner.userId, "PATIENT_IMPORT_COMPLETED");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action IN ('PATIENT_EXPORT_COMPLETED','PATIENT_IMPORT_COMPLETED')").get().n, 2);
});

test("patient export audit records the encrypted file hash and record count", (t) => {
  const { db, auth, owner, transfer } = fixture(t);
  const result = transfer.exportEncrypted("Synthetic-Export-Audit-Passphrase-2026");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action='PATIENT_EXPORT_COMPLETED'").get().n, 0);
  assert.throws(() => transfer.recordExportCompleted({ ...result, fileSha256: "0".repeat(64) }), /integrity check/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action='PATIENT_EXPORT_COMPLETED'").get().n, 0);
  transfer.recordExportCompleted(result);
  const event = db.prepare("SELECT actor_user_id,details_json FROM audit_logs WHERE action='PATIENT_EXPORT_COMPLETED'").get();
  assert.equal(event.actor_user_id, owner.userId);
  const details = JSON.parse(event.details_json);
  assert.equal(details.exportedCount, 0);
  assert.equal(details.fileSha256, result.fileSha256);
  assert.equal(details.formatVersion, 1);
  assert.equal(auth.session.userId, owner.userId);
});
