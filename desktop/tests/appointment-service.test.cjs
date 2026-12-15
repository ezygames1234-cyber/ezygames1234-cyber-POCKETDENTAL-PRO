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
const { AppointmentService, parseIndiaLocalDateTime } = require("../src/appointment-service.cjs");

function futureIndiaDateTime(time) {
  const future = new Date(Date.now() + 2 * 86400000);
  const day = new Date(future.getTime() + 330 * 60000).toISOString().slice(0, 10);
  return day + "T" + time;
}

function createAppointmentServices(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-appointments-"));
  const db = openEncryptedDatabase(path.join(folder, "clinic.db"), randomBytes(32));
  t.after(() => { if (db.open) db.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  runMigrations(db, path.join(__dirname, "../migrations"));
  const auth = new LocalAuthService(db);
  const owner = auth.bootstrapOwner({
    clinicName: "Synthetic Appointment Clinic",
    fullName: "Synthetic Owner",
    username: "appointment.owner",
    password: "Synthetic-Appointment-Password-123"
  });
  const patients = new PatientService(db, auth);
  const patient = patients.register({ fullName: "Appointment Fixture Patient", phone: "9000000011", gender: "Male" });
  const branch = patients.listBranches()[0];
  const appointments = new AppointmentService(db, auth);
  return { db, auth, owner, patient, branch, appointments };
}

function createDentist(db, practiceId) {
  const id = randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO local_users(id, username, username_norm, full_name, password_salt_hex, password_hash_hex, created_at)
    VALUES (?, 'test.dentist', 'test.dentist', 'Synthetic Dentist', ?, ?, ?)
  `).run(id, randomBytes(16).toString("hex"), randomBytes(64).toString("hex"), now);
  db.prepare("INSERT INTO practice_members(id, practice_id, local_user_id, role, created_at) VALUES (?, ?, ?, 'dentist', ?)")
    .run(randomUUID(), practiceId, id, now);
  return id;
}

test("appointment booking is clinic scoped, idempotent and audited", (t) => {
  const { db, patient, branch, appointments } = createAppointmentServices(t);
  const input = {
    patientId: patient.id, branchId: branch.id, startsAt: futureIndiaDateTime("10:00"),
    duration: 30, reason: "Synthetic consultation", submissionKey: randomUUID()
  };
  const first = appointments.create(input);
  const repeated = appointments.create(input);
  assert.equal(repeated.id, first.id);
  assert.equal(repeated.idempotent, true);
  assert.equal(appointments.list().length, 1);
  assert.equal(appointments.list()[0].status, "scheduled");
  appointments.updateStatus({ appointmentId: first.id, status: "arrived" });
  assert.equal(appointments.list()[0].status, "arrived");
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='APPOINTMENT_CREATED'").get().count, 1);
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='APPOINTMENT_STATUS_UPDATED'").get().count, 1);
  const history = appointments.history(first.id);
  assert.equal(history.length, 2);
  assert.equal(history[0].action, "APPOINTMENT_STATUS_UPDATED");
  assert.equal(history[1].action, "APPOINTMENT_CREATED");
  assert.equal(history[0].actorName, "Synthetic Owner");
});

test("dentist overlap is rejected, back-to-back is allowed and cancelled time is released", (t) => {
  const { db, owner, patient, branch, appointments } = createAppointmentServices(t);
  const dentistId = createDentist(db, owner.practiceId);
  const base = {
    patientId: patient.id, branchId: branch.id, dentistUserId: dentistId,
    duration: 30, reason: "", startsAt: futureIndiaDateTime("10:00")
  };
  const first = appointments.create({ ...base, submissionKey: randomUUID() });
  assert.throws(
    () => appointments.create({ ...base, startsAt: futureIndiaDateTime("10:15"), submissionKey: randomUUID() }),
    /already has an appointment/
  );
  const backToBack = appointments.create({ ...base, startsAt: futureIndiaDateTime("10:30"), submissionKey: randomUUID() });
  assert.ok(backToBack.id);
  appointments.updateStatus({ appointmentId: first.id, status: "cancelled" });
  const releasedSlot = appointments.create({ ...base, startsAt: futureIndiaDateTime("10:00"), submissionKey: randomUUID() });
  assert.ok(releasedSlot.id);
});

test("appointment validation rejects invalid time, duration, reason and clinic references", (t) => {
  const { patient, branch, appointments } = createAppointmentServices(t);
  const base = { patientId: patient.id, branchId: branch.id, duration: 30, submissionKey: randomUUID() };
  assert.throws(() => parseIndiaLocalDateTime("2026-02-31T10:00"), /valid appointment/);
  assert.throws(() => parseIndiaLocalDateTime("2020-01-01T10:00"), /future appointment/);
  assert.throws(() => appointments.create({ ...base, startsAt: futureIndiaDateTime("10:00"), duration: 10 }), /valid appointment duration/);
  assert.throws(() => appointments.create({ ...base, startsAt: futureIndiaDateTime("10:00"), reason: "R".repeat(301) }), /300 characters/);
  assert.throws(() => appointments.create({ ...base, patientId: randomUUID(), startsAt: futureIndiaDateTime("10:00") }), /not active/);
});

test("accountant can read the schedule but cannot manage appointments", (t) => {
  const { db, auth, owner, patient, branch, appointments } = createAppointmentServices(t);
  appointments.create({
    patientId: patient.id, branchId: branch.id, startsAt: futureIndiaDateTime("12:00"),
    duration: 30, submissionKey: randomUUID()
  });
  const accountantId = randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO local_users(id, username, username_norm, full_name, password_salt_hex, password_hash_hex, created_at)
    VALUES (?, 'test.accountant', 'test.accountant', 'Synthetic Accountant', ?, ?, ?)
  `).run(accountantId, randomBytes(16).toString("hex"), randomBytes(64).toString("hex"), now);
  db.prepare("INSERT INTO practice_members(id, practice_id, local_user_id, role, created_at) VALUES (?, ?, ?, 'accountant', ?)")
    .run(randomUUID(), owner.practiceId, accountantId, now);
  auth.session = { userId: accountantId, practiceId: owner.practiceId, role: "accountant", username: "test.accountant", fullName: "Synthetic Accountant", clinicName: owner.clinicName, lastActivityAt: Date.now() };
  assert.equal(appointments.list().length, 1);
  assert.throws(() => appointments.create({
    patientId: patient.id, branchId: branch.id, startsAt: futureIndiaDateTime("13:00"),
    duration: 30, submissionKey: randomUUID()
  }), /cannot manage appointments/);
  assert.throws(() => appointments.listPatients(), /cannot manage appointments/);
});

test("scheduled appointment can be rescheduled with dentist conflict validation and an audit event", (t) => {
  const { db, owner, patient, branch, appointments } = createAppointmentServices(t);
  const dentistId = createDentist(db, owner.practiceId);
  const first = appointments.create({ patientId: patient.id, branchId: branch.id, dentistUserId: dentistId, startsAt: futureIndiaDateTime("10:00"), duration: 30, submissionKey: randomUUID(), reason: "Original visit" });
  const moved = appointments.reschedule({ appointmentId: first.id, branchId: branch.id, dentistUserId: dentistId, startsAt: futureIndiaDateTime("11:00"), duration: 45, reason: "Moved by patient" });
  assert.equal(moved.status, "scheduled");
  assert.equal(new Date(moved.endsAt).getTime() - new Date(moved.startsAt).getTime(), 45 * 60000);
  assert.equal(appointments.list()[0].startsAt, moved.startsAt);
  const audit = db.prepare("SELECT details_json FROM audit_logs WHERE action='APPOINTMENT_RESCHEDULED' AND entity_id=?").get(first.id);
  assert.equal(JSON.parse(audit.details_json).reason, "Moved by patient");
});
test("appointment rescheduling rejects dentist conflicts and non-scheduled records", (t) => {
  const { db, owner, patient, branch, appointments } = createAppointmentServices(t);
  const dentistId = createDentist(db, owner.practiceId);
  const first = appointments.create({ patientId: patient.id, branchId: branch.id, dentistUserId: dentistId, startsAt: futureIndiaDateTime("10:00"), duration: 30, submissionKey: randomUUID() });
  appointments.create({ patientId: patient.id, branchId: branch.id, dentistUserId: dentistId, startsAt: futureIndiaDateTime("11:00"), duration: 30, submissionKey: randomUUID() });
  assert.throws(() => appointments.reschedule({ appointmentId: first.id, branchId: branch.id, dentistUserId: dentistId, startsAt: futureIndiaDateTime("11:15"), duration: 30 }), /already has an appointment/);
  appointments.updateStatus({ appointmentId: first.id, status: "arrived" });
  assert.throws(() => appointments.reschedule({ appointmentId: first.id, branchId: branch.id, startsAt: futureIndiaDateTime("13:00"), duration: 30 }), /Only scheduled appointments/);
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='APPOINTMENT_RESCHEDULED'").get().count, 0);
});

test("appointment schedule filters by inclusive India dates, status, branch and patient text", (t) => {
  const { patient, branch, appointments } = createAppointmentServices(t);
  const day = futureIndiaDateTime("10:00").slice(0,10);
  const first = appointments.create({ patientId: patient.id, branchId: branch.id, startsAt: day+"T10:00", duration: 30, reason: "Crown consultation", submissionKey: randomUUID() });
  appointments.create({ patientId: patient.id, branchId: branch.id, startsAt: day+"T12:00", duration: 30, reason: "Review visit", submissionKey: randomUUID() });
  appointments.updateStatus({ appointmentId: first.id, status: "arrived" });
  assert.equal(appointments.list({from:day,to:day}).length,2);
  assert.equal(appointments.list({from:day,to:day,status:"arrived"}).length,1);
  assert.equal(appointments.list({from:day,to:day,branchId:branch.id}).length,2);
  assert.equal(appointments.list({from:day,to:day,query:"Appointment Fixture"}).length,2);
  assert.equal(appointments.list({from:day,to:day,query:patient.patientCode}).length,2);
  assert.equal(appointments.list({from:day,to:day,query:"9000000011"}).length,2);
  assert.equal(appointments.list({from:day,to:day,query:"+91 90000 00011"}).length,2);
  assert.equal(appointments.list({from:day,to:day,query:"Crown consultation"}).length,1);
});
test("appointment schedule filters reject invalid dates, reversed ranges and unknown statuses", (t) => {
  const { appointments } = createAppointmentServices(t);
  assert.throws(() => appointments.list({from:"2026-02-31"}), /valid appointment filter dates/);
  assert.throws(() => appointments.list({from:"2026-12-12",to:"2026-12-11"}), /on or before/);
  assert.throws(() => appointments.list({status:"booked"}), /valid appointment status filter/);
});


test("appointment creation rolls back booking and audit when outbox enqueue fails", (t) => {
  const { db, patient, branch, appointments } = createAppointmentServices(t);
  const outboxBefore = db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;
  db.exec(`
    CREATE TRIGGER synthetic_reject_sync_event
    BEFORE INSERT ON local_sync_outbox
    BEGIN SELECT RAISE(ABORT, 'synthetic sync writer failure'); END;
  `);
  assert.throws(() => appointments.create({
    patientId: patient.id, branchId: branch.id, startsAt: futureIndiaDateTime("14:00"),
    duration: 30, reason: "Synthetic rollback appointment", submissionKey: randomUUID()
  }), /synthetic sync writer failure/);
  assert.equal(db.prepare("SELECT count(*) AS count FROM appointments WHERE reason='Synthetic rollback appointment'").get().count, 0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='APPOINTMENT_CREATED'").get().count, 0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count, outboxBefore);
});


test("appointment reschedule rolls back schedule and audit when outbox enqueue fails", (t) => {
  const { db, patient, branch, appointments } = createAppointmentServices(t);
  const original = appointments.create({
    patientId: patient.id, branchId: branch.id, startsAt: futureIndiaDateTime("15:00"),
    duration: 30, reason: "Original synthetic visit", submissionKey: randomUUID()
  });
  const before = appointments.list()[0];
  const outboxBefore = db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;
  db.exec(`
    CREATE TRIGGER synthetic_reject_sync_event
    BEFORE INSERT ON local_sync_outbox
    BEGIN SELECT RAISE(ABORT, 'synthetic sync writer failure'); END;
  `);
  assert.throws(() => appointments.reschedule({
    appointmentId: original.id, branchId: branch.id, startsAt: futureIndiaDateTime("16:00"),
    duration: 45, reason: "Attempted synthetic reschedule"
  }), /synthetic sync writer failure/);
  const after = appointments.list()[0];
  assert.equal(after.startsAt, before.startsAt);
  assert.equal(after.endsAt, before.endsAt);
  assert.equal(after.reason, before.reason);
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='APPOINTMENT_RESCHEDULED'").get().count, 0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count, outboxBefore);
});

test("appointment status update rolls back status and audit when outbox enqueue fails", (t) => {
  const { db, patient, branch, appointments } = createAppointmentServices(t);
  const booking = appointments.create({
    patientId: patient.id, branchId: branch.id, startsAt: futureIndiaDateTime("17:00"),
    duration: 30, submissionKey: randomUUID()
  });
  const outboxBefore = db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;
  db.exec(`
    CREATE TRIGGER synthetic_reject_sync_event
    BEFORE INSERT ON local_sync_outbox
    BEGIN SELECT RAISE(ABORT, 'synthetic sync writer failure'); END;
  `);
  assert.throws(() => appointments.updateStatus({ appointmentId: booking.id, status: "arrived" }), /synthetic sync writer failure/);
  assert.equal(appointments.list()[0].status, "scheduled");
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='APPOINTMENT_STATUS_UPDATED'").get().count, 0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count, outboxBefore);
});

test("database enforces appointment lifecycle, immutable identity and active dentist assignment", (t) => {
  const { db, owner, patient, branch, appointments } = createAppointmentServices(t);
  const dentistId = createDentist(db, owner.practiceId);
  const booking = appointments.create({
    patientId: patient.id, branchId: branch.id, dentistUserId: dentistId,
    startsAt: futureIndiaDateTime("18:00"), duration: 30, submissionKey: randomUUID()
  });

  assert.throws(() => db.prepare("UPDATE appointments SET patient_id=? WHERE id=?").run("00000000-0000-4000-8000-000000000001", booking.id), /identity is immutable/);
  assert.throws(() => db.prepare("UPDATE appointments SET submission_key=? WHERE id=?").run(randomUUID(), booking.id), /identity is immutable/);
  assert.throws(() => db.prepare("UPDATE appointments SET dentist_user_id=? WHERE id=?").run(owner.userId, booking.id), /active dentist/);

  appointments.updateStatus({ appointmentId: booking.id, status: "arrived" });
  appointments.updateStatus({ appointmentId: booking.id, status: "in_treatment" });
  appointments.updateStatus({ appointmentId: booking.id, status: "completed" });
  assert.throws(() => db.prepare("UPDATE appointments SET status='scheduled' WHERE id=?").run(booking.id), /status transition is not allowed/);
  assert.throws(() => db.prepare("UPDATE appointments SET status='arrived' WHERE id=?").run(booking.id), /status transition is not allowed/);
  assert.equal(appointments.list()[0].status, "completed");
});
