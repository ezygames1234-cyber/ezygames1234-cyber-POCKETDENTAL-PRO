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
const { ClinicalNoteService } = require("../src/clinical-note-service.cjs");
const { LocalTeamService } = require("../src/local-team-service.cjs");

function createClinicalServices(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-clinical-"));
  const db = openEncryptedDatabase(path.join(folder, "clinic.db"), randomBytes(32));
  t.after(() => { if (db.open) db.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  runMigrations(db, path.join(__dirname, "../migrations"));
  const auth = new LocalAuthService(db);
  auth.bootstrapOwner({
    clinicName: "Synthetic Clinical Clinic",
    fullName: "Synthetic Dentist",
    username: "clinical.owner",
    password: "Synthetic-Clinical-Password-123"
  });
  const patients = new PatientService(db, auth);
  const patient = patients.register({ fullName: "Clinical Fixture Patient", phone: "9000000010", gender: "Female" });
  return { db, auth, notes: new ClinicalNoteService(db, auth), patient };
}

test("clinical notes append with an atomic audit event and remain unsigned", (t) => {
  const { db, auth, notes, patient } = createClinicalServices(t);
  const created = notes.add(patient.id, {
    subjective: "Synthetic tooth sensitivity",
    objective: "Synthetic examination finding",
    assessment: "Synthetic assessment",
    planText: "Synthetic review plan",
    prescriptionSummary: ""
  });
  assert.equal(created.signed, false);
  const listed = notes.list(patient.id);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].subjective, "Synthetic tooth sensitivity");
  assert.equal(listed[0].authorName, "Synthetic Dentist");
  assert.equal(listed[0].signed, false);
  assert.equal(db.prepare("SELECT action FROM audit_logs WHERE action='CLINICAL_NOTE_ADDED'").get().action, "CLINICAL_NOTE_ADDED");
  assert.throws(() => db.prepare("UPDATE clinical_notes SET subjective='changed' WHERE id=?").run(created.id), /append-only/);
  assert.throws(() => db.prepare("DELETE FROM clinical_notes WHERE id=?").run(created.id), /append-only/);
  assert.equal(notes.list(patient.id).length, 1);
  auth.logout();
});

test("recent clinical records are clinic-scoped, searchable and signature-filterable", (t) => {
  const { notes, patient } = createClinicalServices(t);
  notes.add(patient.id, { subjective: "Synthetic sensitivity follow-up" });
  const secondPatient = new PatientService(
    notes.db,
    notes.authService
  ).register({ fullName: "Another Synthetic Patient", phone: "9000000011", gender: "Male" });
  notes.add(secondPatient.id, { assessment: "Synthetic review assessment" });

  const all = notes.listRecent();
  assert.equal(all.length, 2);
  assert.deepEqual(new Set(all.map((note) => note.patientName)), new Set([
    "Clinical Fixture Patient",
    "Another Synthetic Patient"
  ]));
  assert.equal(notes.listRecent({ query: "sensitivity" }).length, 1);
  assert.equal(notes.listRecent({ query: patient.patientCode }).length, 1);
  assert.equal(notes.listRecent({ signed: "unsigned" }).length, 2);
  assert.equal(notes.listRecent({ signed: "signed" }).length, 0);
  assert.equal(notes.listRecent({ query: "%" }).length, 0);
  assert.throws(() => notes.listRecent({ query: "x".repeat(201) }), /200 characters/);
  assert.throws(() => notes.listRecent({ signed: "invalid" }), /signature filter is invalid/);
});

test("clinical note service rejects empty, oversized and out-of-clinic requests", (t) => {
  const { notes, patient } = createClinicalServices(t);
  assert.throws(() => notes.add(patient.id, {}), /at least one/);
  assert.throws(() => notes.add(patient.id, null), /input must be an object/);
  assert.throws(() => notes.add(patient.id, []), /input must be an object/);
  assert.throws(() => notes.add(patient.id, { subjective: 42 }), /subjective must be text/);
  assert.throws(() => notes.add(patient.id, { assessment: { text: "not plain text" } }), /assessment must be text/);
  assert.throws(() => notes.add(patient.id, { subjective: "A".repeat(5001) }), /5,000/);
  assert.throws(() => notes.list("00000000-0000-0000-0000-000000000000"), /not found/);
  notes.authService.logout();
  assert.throws(() => notes.listRecent(), /Sign in to continue/);
});

test("clinical note and audit roll back when outbox enqueue fails", (t) => {
  const { db, notes, patient } = createClinicalServices(t);
  const beforeOutbox = db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;
  db.exec(`
    CREATE TRIGGER synthetic_reject_sync_event
    BEFORE INSERT ON local_sync_outbox
    BEGIN SELECT RAISE(ABORT, 'synthetic sync writer failure'); END;
  `);
  assert.throws(() => notes.add(patient.id, {
    subjective: "Synthetic note that must not persist"
  }), /synthetic sync writer failure/);
  assert.equal(db.prepare("SELECT count(*) AS count FROM clinical_notes WHERE patient_id=?").get(patient.id).count, 0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='CLINICAL_NOTE_ADDED'").get().count, 0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count, beforeOutbox);
});


test("database requires clinical note author membership and an active patient", (t) => {
  const { db, auth, patient } = createClinicalServices(t);
  const actor = auth.requireActiveSession();
  const now = new Date().toISOString();
  const staff = new LocalTeamService(db, auth).create({
    username: "clinical.assistant",
    fullName: "Synthetic Assistant",
    role: "assistant",
    password: "Synthetic-Assistant-Password-123"
  });
  const insert = () => db.prepare(`
    INSERT INTO clinical_notes(id,practice_id,patient_id,author_user_id,subjective,signed,created_at)
    VALUES(?,?,?,?,'Synthetic direct insert',0,?)
  `).run(require("node:crypto").randomUUID(),actor.practiceId,patient.id,staff.userId,now);
  db.prepare("UPDATE practice_members SET active=0 WHERE practice_id=? AND local_user_id=?").run(actor.practiceId,staff.userId);
  assert.throws(insert, /active clinic member/);
  db.prepare("UPDATE practice_members SET active=1 WHERE practice_id=? AND local_user_id=?").run(actor.practiceId,staff.userId);
  db.prepare("UPDATE patients SET active=0,archived_at=? WHERE id=?").run(now,patient.id);
  assert.throws(insert, /active clinic patient/);
});
