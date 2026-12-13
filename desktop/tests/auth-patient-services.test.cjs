const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomBytes, scryptSync } = require("node:crypto");
const { openEncryptedDatabase } = require("../src/local-database.cjs");
const { runMigrations } = require("../src/migration-runner.cjs");
const { LocalAuthService } = require("../src/local-auth-service.cjs");
const { PatientService } = require("../src/patient-service.cjs");

function createServices(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-services-"));
  const db = openEncryptedDatabase(path.join(folder, "clinic.db"), randomBytes(32));
  t.after(() => { if (db.open) db.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  runMigrations(db, path.join(__dirname, "../migrations"));
  const auth = new LocalAuthService(db);
  const patients = new PatientService(db, auth);
  return { db, auth, patients };
}

const ownerInput = {
  clinicName: "Synthetic Demo Clinic",
  fullName: "Demo Owner",
  username: "demo.owner",
  password: "Synthetic-Only-Password-123"
};

test("first-run owner bootstrap is atomic, hashed and audited", (t) => {
  const { db, auth } = createServices(t);
  const owner = auth.bootstrapOwner(ownerInput);
  assert.equal(owner.role, "owner");
  assert.equal(auth.getAuthState().hasOwner, true);
  assert.equal(db.prepare("SELECT count(*) AS count FROM practices").get().count, 1);
  assert.equal(db.prepare("SELECT action FROM audit_logs").get().action, "CLINIC_BOOTSTRAPPED");
  const stored = db.prepare("SELECT password_salt_hex, password_hash_hex, password_hash_version FROM local_users").get();
  assert.notEqual(stored.password_hash_hex, ownerInput.password);
  assert.equal(stored.password_hash_hex.length, 128);
  assert.equal(stored.password_hash_version, 2);
  assert.throws(() => auth.bootstrapOwner(ownerInput), /already been completed/);
});

test("local login rejects wrong password and logout clears the in-memory session", (t) => {
  const { auth } = createServices(t);
  auth.bootstrapOwner(ownerInput);
  auth.logout();
  assert.throws(() => auth.login({ username: "demo.owner", password: "wrong-password" }), /Invalid username or password/);
  const session = auth.login({ username: "DEMO.OWNER", password: ownerInput.password });
  assert.equal(session.role, "owner");
  assert.equal(auth.getAuthState().session.username, "demo.owner");
  auth.logout();
  assert.equal(auth.getAuthState().session, null);
});

test("local login rejects passwords longer than the owner setup limit", (t) => {
  const { auth, db } = createServices(t);
  auth.bootstrapOwner(ownerInput);
  auth.logout();
  assert.throws(
    () => auth.login({ username: "demo.owner", password: "x".repeat(129) }),
    /Invalid username or password/
  );
  assert.equal(db.prepare("SELECT failure_count FROM local_login_attempts").get().failure_count, 1);
  assert.equal(auth.login({ username: "demo.owner", password: ownerInput.password }).role, "owner");
});

test("local login rejects oversized and malformed usernames before credential lookup", (t) => {
  const { auth, db } = createServices(t);
  auth.bootstrapOwner(ownerInput);
  auth.logout();
  assert.throws(() => auth.login({ username: "u".repeat(257), password: ownerInput.password }), /Invalid username or password/);
  assert.throws(() => auth.login({ username: "u".repeat(65), password: ownerInput.password }), /Invalid username or password/);
  assert.throws(() => auth.login({ username: "bad username", password: ownerInput.password }), /Invalid username or password/);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_login_attempts").get().count, 0);
  assert.equal(auth.login({ username: ownerInput.username, password: ownerInput.password }).role, "owner");
});

test("patient registration and audit event commit together and list is clinic scoped", (t) => {
  const { db, auth, patients } = createServices(t);
  auth.bootstrapOwner(ownerInput);
  const branches = patients.listBranches();
  assert.equal(branches.length, 1);
  assert.equal(branches[0].name, "Main Branch");
  const patient = patients.register({
    fullName: "Synthetic Patient", phone: "+91 90000 00001", gender: "Prefer not to say",
    dateOfBirth: "1990-05-20", address: "Synthetic Address", emergencyContact: "9000000009",
    phoneRelationLabel: "Parent", medicalAlerts: ["Diabetes", "Penicillin allergy"],
    whatsappOptOut: true, branchId: branches[0].id
  });
  assert.match(patient.patientCode, /^PD-[A-F0-9]{8}$/);
  assert.equal(patients.list().length, 1);
  assert.equal(patients.list()[0].fullName, "Synthetic Patient");
  assert.equal(patients.list()[0].dateOfBirth, "1990-05-20");
  assert.deepEqual(patients.list()[0].medicalAlerts, ["Diabetes", "Penicillin allergy"]);
  assert.equal(patients.list()[0].whatsappOptOut, true);
  assert.equal(patients.list()[0].branchName, "Main Branch");
  const audit = db.prepare("SELECT action, entity_id, details_json FROM audit_logs WHERE action='PATIENT_REGISTERED'").get();
  assert.equal(audit.entity_id, patient.id);
  assert.equal(JSON.parse(audit.details_json).patientCode, patient.patientCode);
  assert.throws(() => db.prepare("UPDATE audit_logs SET action='CHANGED' WHERE id=(SELECT id FROM audit_logs LIMIT 1)").run(), /immutable/);
});

test("patient writes require an authenticated local session and valid input", (t) => {
  const { auth, patients } = createServices(t);
  assert.throws(() => patients.register({ fullName: "Test Patient", phone: "9000000001" }), /Sign in/);
  auth.bootstrapOwner(ownerInput);
  assert.throws(() => patients.register({ fullName: "X", phone: "123" }), /patient name/i);
  assert.throws(() => patients.register({ fullName: "Valid Patient", phone: "123" }), /valid 10 to 13 digit phone/);
});

test("duplicate name and phone are blocked while family members may share a phone", (t) => {
  const { auth, patients } = createServices(t);
  auth.bootstrapOwner(ownerInput);
  patients.register({ fullName: "Asha Pujeri", phone: "9000000005", gender: "Female" });
  assert.throws(
    () => patients.register({ fullName: "  ASHA   PUJERI ", phone: "90 0000 0005", gender: "Female" }),
    /already registered/
  );
  const familyMember = patients.register({ fullName: "Rohan Pujeri", phone: "9000000005", gender: "Male" });
  assert.match(familyMember.patientCode, /^PD-[A-F0-9]{8}$/);
  assert.equal(patients.list().length, 2);
});

test("patient registration validates date, gender and contact field limits", (t) => {
  const { auth, patients } = createServices(t);
  auth.bootstrapOwner(ownerInput);
  assert.throws(() => patients.register({ fullName: "Valid Patient", phone: "9000000006", gender: "Male", dateOfBirth: "2035-01-01" }), /date of birth/);
  assert.throws(() => patients.register({ fullName: "Valid Patient", phone: "9000000006", gender: "Unknown" }), /gender/);
  assert.throws(() => patients.register({ fullName: "Valid Patient", phone: "9000000006", gender: "Male", address: "A".repeat(501) }), /shorten/);
});

test("patient search filters by name, patient code and phone within the active clinic", (t) => {
  const { auth, patients } = createServices(t);
  auth.bootstrapOwner(ownerInput);
  const first = patients.register({fullName:"Synthetic Search Patient",phone:"9000000041",gender:"Female"});
  patients.register({fullName:"Another Search Patient",phone:"9000000042",gender:"Male"});
  assert.equal(patients.search({query:"Synthetic Search"}).length,1);
  assert.equal(patients.search({query:first.patientCode}).length,1);
  assert.equal(patients.search({query:"9000000042"}).length,1);
  assert.equal(patients.search({query:"+91 90000 00042"}).length,1);
  assert.equal(patients.search({query:"missing"}).length,0);
});

test("patient demographics can be edited with duplicate and branch validation and audit", (t) => {
  const {db,auth,patients}=createServices(t);
  auth.bootstrapOwner(ownerInput);
  const patient=patients.register({fullName:"Before Edit",phone:"9000000051",gender:"Female"});
  const branch=patients.listBranches()[0];
  const updated=patients.update({patientId:patient.id,fullName:"After Edit",phone:"+91 90000 0051",gender:"Male",dateOfBirth:"1991-02-03",address:"Updated synthetic address",emergencyContact:"9000000052",phoneRelationLabel:"Parent",medicalAlerts:["Latex allergy"],whatsappOptOut:true,branchId:branch.id});
  assert.equal(updated.fullName,"After Edit");
  assert.equal(updated.gender,"Male");
  assert.equal(updated.whatsappOptOut,true);
  assert.deepEqual(updated.medicalAlerts,["Latex allergy"]);
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='PATIENT_UPDATED'").get().count,1);
  const other=patients.register({fullName:"Existing Duplicate",phone:"9000000053",gender:"Female"});
  assert.throws(()=>patients.update({patientId:patient.id,fullName:"Existing Duplicate",phone:"9000000053",gender:"Female",branchId:branch.id}),/already has this name and phone/);
  assert.ok(other.id);
});

test("patient archive retains record, blocks active appointments and is owner/admin only", (t) => {
  const {db,auth,patients}=createServices(t);
  auth.bootstrapOwner(ownerInput);
  const patient=patients.register({fullName:"Archive Synthetic Patient",phone:"9000000061",gender:"Female"});
  const branch=patients.listBranches()[0];
  db.prepare("INSERT INTO appointments(id,practice_id,patient_id,branch_id,starts_at,ends_at,status,created_at,submission_key) VALUES(?,?,?,?,?,?,?,?,?)")
    .run("appt-archive-test",auth.getAuthState().session.practiceId,patient.id,branch.id,"2026-12-20T10:00:00.000Z","2026-12-20T10:30:00.000Z","scheduled",new Date().toISOString(),"archive-test-key");
  assert.throws(()=>patients.archive(patient.id),/active appointments/);
  db.prepare("UPDATE appointments SET status='completed' WHERE id=?").run("appt-archive-test");
  const result=patients.archive(patient.id);
  assert.equal(result.archived,true);
  assert.equal(patients.list().length,0);
  assert.equal(patients.search({includeArchived:true}).length,1);
  assert.equal(db.prepare("SELECT count(*) AS count FROM patients WHERE id=?").get(patient.id).count,1);
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='PATIENT_ARCHIVED'").get().count,1);
  assert.throws(()=>db.prepare("DELETE FROM patients WHERE id=?").run(patient.id),/retained; archive instead/);
  assert.throws(()=>patients.archive(patient.id),/not found or already archived/);
});

test("local sign-in lockout persists across service restarts and clears after successful login", (t) => {
  const { db, auth } = createServices(t);
  auth.bootstrapOwner(ownerInput);
  auth.logout();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    assert.throws(
      () => auth.login({ username: "demo.owner", password: "incorrect-password" }),
      /Invalid username or password/
    );
  }
  const lockout = db.prepare("SELECT username_key, failure_count, locked_until FROM local_login_attempts").get();
  assert.equal(lockout.failure_count, 5);
  assert.ok(lockout.locked_until);
  assert.equal(lockout.username_key.includes("demo.owner"), false);

  // A fresh service instance simulates closing and reopening the desktop app.
  const restartedAuth = new LocalAuthService(db);
  assert.throws(
    () => restartedAuth.login({ username: "demo.owner", password: ownerInput.password }),
    /Too many failed sign-in attempts/
  );

  // Expire the test lockout without waiting 15 minutes, then verify success clears it.
  db.prepare("UPDATE local_login_attempts SET first_failure_at=?, locked_until=NULL")
    .run(new Date(Date.now() - 16 * 60 * 1000).toISOString());
  const session = restartedAuth.login({ username: "demo.owner", password: ownerInput.password });
  assert.equal(session.role, "owner");
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_login_attempts").get().count, 0);
});

test("local sessions expire after 30 minutes of inactivity and require sign-in again", (t) => {
  const { auth } = createServices(t);
  auth.bootstrapOwner(ownerInput);
  auth.session.lastActivityAt = Date.now() - 31 * 60 * 1000;
  assert.throws(() => auth.requireActiveSession(), /expired after 30 minutes/);
  assert.equal(auth.getAuthState().session, null);
  assert.throws(() => auth.requireActiveSession(), /Sign in/);
});

test("patient registration rolls back patient and audit when outbox enqueue fails", (t) => {
  const { db, auth, patients } = createServices(t);
  auth.bootstrapOwner(ownerInput);
  const beforeOutbox = db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;
  db.exec(`
    CREATE TRIGGER synthetic_reject_sync_event
    BEFORE INSERT ON local_sync_outbox
    BEGIN SELECT RAISE(ABORT, 'synthetic sync writer failure'); END;
  `);
  assert.throws(() => patients.register({
    fullName: "Rollback Synthetic Patient", phone: "9000000091", gender: "Female"
  }), /synthetic sync writer failure/);
  assert.equal(db.prepare("SELECT count(*) AS count FROM patients WHERE full_name='Rollback Synthetic Patient'").get().count, 0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='PATIENT_REGISTERED'").get().count, 0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count, beforeOutbox);
});

test("date of birth validation uses the clinic's India calendar date across UTC midnight", () => {
  const { validateDateOfBirth } = require("../src/patient-service.cjs");
  const afterIndiaMidnight = new Date("2026-12-12T20:00:00.000Z");
  assert.equal(validateDateOfBirth("2026-12-13", afterIndiaMidnight), "2026-12-13");
  assert.throws(() => validateDateOfBirth("2026-12-14", afterIndiaMidnight), /date of birth/);
  assert.equal(validateDateOfBirth("2026-12-12", afterIndiaMidnight), "2026-12-12");
});


test("database protects patient identity, clinic branch and archive lifecycle from direct writes", (t) => {
  const { db, auth, patients } = createServices(t);
  auth.bootstrapOwner(ownerInput);
  const patient = patients.register({
    fullName: "Patient Guard Synthetic", phone: "9000000071", gender: "Female"
  });
  const practiceId = auth.getAuthState().session.practiceId;
  const branch = patients.listBranches()[0];
  assert.throws(() => db.prepare("UPDATE patients SET patient_code=? WHERE id=?").run("PD-MUTATED", patient.id), /identity is immutable/);
  assert.throws(() => db.prepare("UPDATE patients SET practice_id=? WHERE id=?").run("other-practice", patient.id), /patient branch must be an active branch in the same clinic/);
  assert.throws(() => db.prepare("UPDATE patients SET branch_id=? WHERE id=?").run("missing-branch", patient.id), /active branch in the same clinic/);
  assert.throws(() => db.prepare("UPDATE patients SET active=0 WHERE id=?").run(patient.id), /archive state must be changed together/);

  db.prepare("INSERT INTO appointments(id,practice_id,patient_id,branch_id,starts_at,ends_at,status,created_at,submission_key) VALUES(?,?,?,?,?,?,?,?,?)")
    .run("appt-patient-guard", practiceId, patient.id, branch.id, "2026-12-20T10:00:00.000Z", "2026-12-20T10:30:00.000Z", "scheduled", new Date().toISOString(), "patient-guard-key");
  assert.throws(() => db.prepare("UPDATE patients SET active=0, archived_at=? WHERE id=?").run(new Date().toISOString(), patient.id), /active appointments/);
  db.prepare("UPDATE appointments SET status='completed' WHERE id=?").run("appt-patient-guard");

  const archivedAt = new Date().toISOString();
  db.prepare("UPDATE patients SET active=0, archived_at=? WHERE id=?").run(archivedAt, patient.id);
  assert.throws(() => db.prepare("UPDATE patients SET active=1, archived_at=NULL WHERE id=?").run(patient.id), /archived patient records cannot be reactivated/);
  assert.throws(() => db.prepare("INSERT INTO appointments(id,practice_id,patient_id,branch_id,starts_at,ends_at,status,created_at,submission_key) VALUES(?,?,?,?,?,?,?,?,?)")
    .run("appt-archived-patient", practiceId, patient.id, branch.id, "2026-12-21T10:00:00.000Z", "2026-12-21T10:30:00.000Z", "scheduled", new Date().toISOString(), "archived-patient-key"), /active clinic/);
});


test("legacy password hash upgrades only after a successful sign-in and records an audit event", (t) => {
  const { db, auth } = createServices(t);
  const owner = auth.bootstrapOwner(ownerInput);
  const legacySalt = randomBytes(16);
  const legacyHash = scryptSync(ownerInput.password, legacySalt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  db.prepare("UPDATE local_users SET password_salt_hex=?, password_hash_hex=?, password_hash_version=1 WHERE id=?").run(legacySalt.toString("hex"), legacyHash.toString("hex"), owner.userId);
  auth.logout();
  assert.throws(() => auth.login({ username: ownerInput.username, password: "Wrong-Synthetic-Password-123" }), /Invalid username or password/);
  assert.equal(db.prepare("SELECT password_hash_version FROM local_users WHERE id=?").get(owner.userId).password_hash_version, 1);
  const session = auth.login({ username: ownerInput.username, password: ownerInput.password });
  assert.equal(session.role, "owner");
  const upgraded = db.prepare("SELECT password_salt_hex, password_hash_hex, password_hash_version FROM local_users WHERE id=?").get(owner.userId);
  assert.equal(upgraded.password_hash_version, 2);
  assert.notEqual(upgraded.password_salt_hex, legacySalt.toString("hex"));
  assert.notEqual(upgraded.password_hash_hex, legacyHash.toString("hex"));
  const audit = db.prepare("SELECT details_json FROM audit_logs WHERE action=? AND entity_id=?").get("LOCAL_PASSWORD_HASH_UPGRADED", owner.userId);
  assert.deepEqual(JSON.parse(audit.details_json), { fromVersion: 1, toVersion: 2 });
});
