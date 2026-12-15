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
const { ToothChartService, surfaceAppliesToTooth } = require("../src/tooth-chart-service.cjs");

function todayIndia() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function createChartServices(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-tooth-chart-"));
  const db = openEncryptedDatabase(path.join(folder, "clinic.db"), randomBytes(32));
  t.after(() => { if (db.open) db.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  runMigrations(db, path.join(__dirname, "../migrations"));
  const auth = new LocalAuthService(db);
  const owner = auth.bootstrapOwner({
    clinicName: "Synthetic Chart Clinic",
    fullName: "Synthetic Chart Dentist",
    username: "chart.owner",
    password: "Synthetic-Chart-Password-123"
  });
  const patients = new PatientService(db, auth);
  const patient = patients.register({ fullName: "Chart Fixture Patient", phone: "9000000012", gender: "Female" });
  return { db, auth, owner, patient, chart: new ToothChartService(db, auth) };
}

test("dated FDI chart sessions save surface findings and append immutable events", (t) => {
  const { db, patient, chart } = createChartServices(t);
  const session = chart.createSession(patient.id, { examinationDate: todayIndia(), title: "Routine Examination" });
  assert.equal(session.status, "OPEN");
  const created = chart.saveSurfaceItem(patient.id, {
    sessionId: session.id, dentitionType: "ADULT", fdiCode: "36",
    surfaceCode: "O", findingCode: "CARIES", lifecycleState: "PLANNED", notes: "Synthetic chart note"
  });
  assert.ok(created.id);
  assert.equal(chart.listSurfaceItems(patient.id, session.id).length, 1);
  assert.equal(db.prepare("SELECT count(*) AS count FROM tooth_surface_item_events WHERE session_id=?").get(session.id).count, 1);
  assert.throws(() => chart.saveSurfaceItem(patient.id, {
    sessionId: session.id, dentitionType: "ADULT", fdiCode: "36",
    surfaceCode: "O", findingCode: "CARIES", lifecycleState: "BASELINE"
  }), /cannot be reset to baseline/);

  chart.saveSurfaceItem(patient.id, {
    sessionId: session.id, dentitionType: "ADULT", fdiCode: "36",
    surfaceCode: "O", findingCode: "CARIES", lifecycleState: "COMPLETED", notes: "Synthetic treatment completed"
  });
  assert.equal(chart.listSurfaceItems(patient.id, session.id)[0].lifecycleState, "COMPLETED");
  assert.equal(db.prepare("SELECT count(*) AS count FROM tooth_surface_item_events WHERE session_id=?").get(session.id).count, 2);
  assert.throws(() => chart.saveSurfaceItem(patient.id, {
    sessionId: session.id, dentitionType: "ADULT", fdiCode: "36",
    surfaceCode: "O", findingCode: "CARIES", lifecycleState: "PLANNED"
  }), /cannot be moved backwards/);
  assert.throws(() => db.prepare("DELETE FROM tooth_surface_items WHERE id=?").run(created.id), /cannot be deleted/);
  assert.throws(() => db.prepare("UPDATE tooth_surface_item_events SET new_notes='tampered' WHERE session_id=?").run(session.id), /append-only/);
  assert.throws(() => db.prepare("DELETE FROM tooth_surface_item_events WHERE session_id=?").run(session.id), /append-only/);
});

test("signed examinations are frozen and copy-forward creates a new open session", (t) => {
  const { db, patient, chart } = createChartServices(t);
  const original = chart.createSession(patient.id, { examinationDate: todayIndia(), title: "Initial Examination" });
  chart.saveSurfaceItem(patient.id, {
    sessionId: original.id, dentitionType: "PRIMARY", fdiCode: "75",
    surfaceCode: "O", findingCode: "SEALANT", lifecycleState: "BASELINE", notes: ""
  });
  chart.signSession(patient.id, original.id);
  assert.equal(chart.listSessions(patient.id)[0].status, "SIGNED");
  assert.throws(() => chart.saveSurfaceItem(patient.id, {
    sessionId: original.id, dentitionType: "PRIMARY", fdiCode: "75",
    surfaceCode: "O", findingCode: "SEALANT", lifecycleState: "PLANNED"
  }), /open examination/);
  assert.throws(() => chart.signSession(patient.id, original.id), /Only an open examination/);

  const copied = chart.createSession(patient.id, {
    examinationDate: todayIndia(), title: "Follow-up", copyFromSessionId: original.id
  });
  assert.equal(copied.status, "OPEN");
  assert.equal(copied.copiedFromSessionId, original.id);
  assert.equal(chart.listSurfaceItems(patient.id, copied.id).length, 1);
  assert.equal(chart.listSurfaceItems(patient.id, original.id).length, 1);
  assert.equal(db.prepare("SELECT status FROM tooth_chart_sessions WHERE id=?").get(original.id).status, "SIGNED");
  assert.throws(() => db.prepare("DELETE FROM tooth_chart_sessions WHERE id=?").run(original.id), /cannot be deleted/);
});

test("FDI validation enforces dentition, anatomy, lifecycle and date limits", (t) => {
  const { patient, chart } = createChartServices(t);
  const session = chart.createSession(patient.id, { examinationDate: todayIndia(), title: "Valid" });
  assert.throws(() => chart.createSession(patient.id, { examinationDate: "2035-01-01", title: "Future" }), /cannot be in the future/);
  assert.throws(() => chart.saveSurfaceItem(patient.id, {
    sessionId: session.id, dentitionType: "ADULT", fdiCode: "49",
    surfaceCode: "O", findingCode: "CARIES", lifecycleState: "BASELINE"
  }), /FDI tooth/);
  assert.throws(() => chart.saveSurfaceItem(patient.id, {
    sessionId: session.id, dentitionType: "ADULT", fdiCode: "36",
    surfaceCode: "I", findingCode: "CARIES", lifecycleState: "BASELINE"
  }), /FDI tooth/);
  assert.throws(() => chart.saveSurfaceItem(patient.id, {
    sessionId: session.id, dentitionType: "PRIMARY", fdiCode: "56",
    surfaceCode: "O", findingCode: "CARIES", lifecycleState: "BASELINE"
  }), /FDI tooth/);
  assert.throws(() => chart.saveSurfaceItem(patient.id, {
    sessionId: session.id, dentitionType: "ADULT", fdiCode: "36",
    surfaceCode: "O", findingCode: "CARIES", lifecycleState: "BASELINE", notes: "N".repeat(1501)
  }), /FDI tooth/);
  assert.equal(surfaceAppliesToTooth("I", "11"), true);
  assert.equal(surfaceAppliesToTooth("O", "36"), true);
  assert.equal(surfaceAppliesToTooth("P", "11"), true);
  assert.equal(surfaceAppliesToTooth("L", "31"), true);
  assert.equal(surfaceAppliesToTooth("F", "36"), false);
});

test("assistant can read chart sessions but cannot edit or sign", (t) => {
  const { db, auth, owner, patient, chart } = createChartServices(t);
  const session = chart.createSession(patient.id, { examinationDate: todayIndia(), title: "Assistant read test" });
  const assistantId = randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO local_users(id, username, username_norm, full_name, password_salt_hex, password_hash_hex, created_at)
    VALUES (?, 'test.assistant', 'test.assistant', 'Synthetic Assistant', ?, ?, ?)
  `).run(assistantId, randomBytes(16).toString("hex"), randomBytes(64).toString("hex"), now);
  db.prepare("INSERT INTO practice_members(id, practice_id, local_user_id, role, created_at) VALUES (?, ?, ?, 'assistant', ?)")
    .run(randomUUID(), owner.practiceId, assistantId, now);
  auth.session = { userId: assistantId, practiceId: owner.practiceId, role: "assistant", username: "test.assistant", fullName: "Synthetic Assistant", clinicName: owner.clinicName, lastActivityAt: Date.now() };
  assert.equal(chart.listSessions(patient.id).length, 1);
  assert.throws(() => chart.saveSurfaceItem(patient.id, {
    sessionId: session.id, dentitionType: "ADULT", fdiCode: "11",
    surfaceCode: "I", findingCode: "CARIES", lifecycleState: "BASELINE"
  }), /cannot perform this chart action/);
  assert.throws(() => chart.signSession(patient.id, session.id), /cannot perform this chart action/);
});


test("FDI surface save rolls back chart projection, event and audit when outbox enqueue fails", (t) => {
  const { db, patient, chart } = createChartServices(t);
  const session = chart.createSession(patient.id, { examinationDate: todayIndia(), title: "Synthetic rollback chart" });
  const outboxBefore = db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;
  db.exec(`
    CREATE TRIGGER synthetic_reject_sync_event
    BEFORE INSERT ON local_sync_outbox
    BEGIN SELECT RAISE(ABORT, 'synthetic sync writer failure'); END;
  `);
  assert.throws(() => chart.saveSurfaceItem(patient.id, {
    sessionId: session.id, dentitionType: "ADULT", fdiCode: "36",
    surfaceCode: "O", findingCode: "CARIES", lifecycleState: "PLANNED",
    notes: "Synthetic rollback finding"
  }), /synthetic sync writer failure/);
  assert.equal(db.prepare("SELECT count(*) AS count FROM tooth_surface_items WHERE session_id=?").get(session.id).count, 0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM tooth_surface_item_events WHERE session_id=?").get(session.id).count, 0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='TOOTH_SURFACE_ITEM_SAVED'").get().count, 0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count, outboxBefore);
});


test("FDI session creation rolls back session and audit when outbox enqueue fails", (t) => {
  const { db, patient, chart } = createChartServices(t);
  const sessionsBefore = db.prepare("SELECT count(*) AS count FROM tooth_chart_sessions").get().count;
  const outboxBefore = db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;
  db.exec(`
    CREATE TRIGGER synthetic_reject_sync_event
    BEFORE INSERT ON local_sync_outbox
    BEGIN SELECT RAISE(ABORT, 'synthetic sync writer failure'); END;
  `);
  assert.throws(() => chart.createSession(patient.id, {
    examinationDate: todayIndia(), title: "Synthetic rejected session"
  }), /synthetic sync writer failure/);
  assert.equal(db.prepare("SELECT count(*) AS count FROM tooth_chart_sessions").get().count, sessionsBefore);
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='TOOTH_CHART_SESSION_CREATED'").get().count, 0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count, outboxBefore);
});


test("FDI surface insert does not emit audit or sync events when SQLite ignores the insert", (t) => {
  const { db, patient, chart } = createChartServices(t);
  const session = chart.createSession(patient.id, { examinationDate: todayIndia(), title: "Synthetic ignored insert" });
  const auditBefore = db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='TOOTH_SURFACE_ITEM_SAVED'").get().count;
  const outboxBefore = db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;
  db.exec(`
    CREATE TRIGGER synthetic_ignore_surface_insert
    BEFORE INSERT ON tooth_surface_items
    WHEN NEW.session_id = '${session.id}'
    BEGIN SELECT RAISE(IGNORE); END;
  `);
  assert.throws(() => chart.saveSurfaceItem(patient.id, {
    sessionId: session.id, dentitionType: "ADULT", fdiCode: "36",
    surfaceCode: "O", findingCode: "CARIES", lifecycleState: "PLANNED",
    notes: "Synthetic ignored insert"
  }), /chart finding was not saved/);
  assert.equal(db.prepare("SELECT count(*) AS count FROM tooth_surface_items WHERE session_id=?").get(session.id).count, 0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM tooth_surface_item_events WHERE session_id=?").get(session.id).count, 0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='TOOTH_SURFACE_ITEM_SAVED'").get().count, auditBefore);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count, outboxBefore);
});

test("FDI surface update does not emit audit or sync events when SQLite ignores the update", (t) => {
  const { db, patient, chart } = createChartServices(t);
  const session = chart.createSession(patient.id, { examinationDate: todayIndia(), title: "Synthetic ignored update" });
  const item = chart.saveSurfaceItem(patient.id, {
    sessionId: session.id, dentitionType: "ADULT", fdiCode: "36",
    surfaceCode: "O", findingCode: "CARIES", lifecycleState: "PLANNED",
    notes: "Original synthetic note"
  });
  const eventsBefore = db.prepare("SELECT count(*) AS count FROM tooth_surface_item_events WHERE session_id=?").get(session.id).count;
  const auditBefore = db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='TOOTH_SURFACE_ITEM_SAVED'").get().count;
  const outboxBefore = db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;
  db.exec(`
    CREATE TRIGGER synthetic_ignore_surface_update
    BEFORE UPDATE ON tooth_surface_items
    WHEN OLD.id = '${item.id}'
    BEGIN SELECT RAISE(IGNORE); END;
  `);
  assert.throws(() => chart.saveSurfaceItem(patient.id, {
    sessionId: session.id, dentitionType: "ADULT", fdiCode: "36",
    surfaceCode: "O", findingCode: "CARIES", lifecycleState: "COMPLETED",
    notes: "This update must not be reported as saved"
  }), /chart finding was not saved/);
  const saved = db.prepare("SELECT lifecycle_state AS lifecycleState, notes FROM tooth_surface_items WHERE id=?").get(item.id);
  assert.equal(saved.lifecycleState, "PLANNED");
  assert.equal(saved.notes, "Original synthetic note");
  assert.equal(db.prepare("SELECT count(*) AS count FROM tooth_surface_item_events WHERE session_id=?").get(session.id).count, eventsBefore);
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='TOOTH_SURFACE_ITEM_SAVED'").get().count, auditBefore);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count, outboxBefore);
});

test("FDI signing does not emit audit or sync events when the guarded status update affects no row", (t) => {
  const { db, patient, chart } = createChartServices(t);
  const session = chart.createSession(patient.id, { examinationDate: todayIndia(), title: "Synthetic guarded sign" });
  const auditBefore = db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='TOOTH_CHART_SESSION_SIGNED'").get().count;
  const outboxBefore = db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;
  db.exec(`
    CREATE TRIGGER synthetic_ignore_chart_sign
    BEFORE UPDATE OF status ON tooth_chart_sessions
    WHEN OLD.id = '${session.id}' AND NEW.status = 'SIGNED'
    BEGIN SELECT RAISE(IGNORE); END;
  `);
  assert.throws(() => chart.signSession(patient.id, session.id), /Only an open examination/);
  const saved = db.prepare("SELECT status, signed_by, signed_at FROM tooth_chart_sessions WHERE id=?").get(session.id);
  assert.equal(saved.status, "OPEN");
  assert.equal(saved.signed_by, null);
  assert.equal(saved.signed_at, null);
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='TOOTH_CHART_SESSION_SIGNED'").get().count, auditBefore);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count, outboxBefore);
});

test("FDI examination signing rolls back signature and audit when outbox enqueue fails", (t) => {
  const { db, patient, chart } = createChartServices(t);
  const session = chart.createSession(patient.id, { examinationDate: todayIndia(), title: "Synthetic sign rollback" });
  const outboxBefore = db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;
  db.exec(`
    CREATE TRIGGER synthetic_reject_sync_event
    BEFORE INSERT ON local_sync_outbox
    BEGIN SELECT RAISE(ABORT, 'synthetic sync writer failure'); END;
  `);
  assert.throws(() => chart.signSession(patient.id, session.id), /synthetic sync writer failure/);
  const saved = db.prepare("SELECT status, signed_by, signed_at FROM tooth_chart_sessions WHERE id=?").get(session.id);
  assert.equal(saved.status, "OPEN");
  assert.equal(saved.signed_by, null);
  assert.equal(saved.signed_at, null);
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='TOOTH_CHART_SESSION_SIGNED'").get().count, 0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count, outboxBefore);
});


test("whole-tooth states remain independent of dated surface findings and sync atomically", (t) => {
  const { db, patient, chart } = createChartServices(t);
  const first = chart.saveToothState(patient.id, {
    dentitionType: "ADULT", fdiCode: "36", conditionCode: "CARIES", surfaceNotes: "Synthetic whole-tooth note"
  });
  assert.ok(first.id);
  assert.equal(chart.listToothStates(patient.id).length, 1);
  assert.equal(chart.listToothStates(patient.id)[0].conditionCode, "CARIES");
  assert.equal(db.prepare("SELECT count(*) AS count FROM tooth_surface_items WHERE patient_id=?").get(patient.id).count, 0);
  const updated = chart.saveToothState(patient.id, {
    dentitionType: "ADULT", fdiCode: "36", conditionCode: "RCT", surfaceNotes: "Synthetic updated whole-tooth note"
  });
  assert.equal(updated.id, first.id);
  assert.equal(chart.listToothStates(patient.id).length, 1);
  assert.equal(chart.listToothStates(patient.id)[0].conditionCode, "RCT");
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='TOOTH_STATE_SAVED'").get().count, 2);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox WHERE aggregate_type='TOOTH_STATE'").get().count, 2);
  assert.throws(() => db.prepare("DELETE FROM tooth_states WHERE id=?").run(first.id), /cannot be deleted/);
});

test("whole-tooth state validation, role checks and outbox rollback are enforced", (t) => {
  const { db, auth, owner, patient, chart } = createChartServices(t);
  assert.throws(() => chart.saveToothState(patient.id, {
    dentitionType: "ADULT", fdiCode: "49", conditionCode: "CARIES"
  }), /whole-tooth FDI code/);
  assert.throws(() => chart.saveToothState(patient.id, {
    dentitionType: "PRIMARY", fdiCode: "56", conditionCode: "CARIES"
  }), /whole-tooth FDI code/);
  assert.throws(() => chart.saveToothState(patient.id, {
    dentitionType: "ADULT", fdiCode: "36", conditionCode: "UNKNOWN"
  }), /whole-tooth FDI code/);
  const assistantId = randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO local_users(id, username, username_norm, full_name, password_salt_hex, password_hash_hex, created_at)
    VALUES (?, 'whole.assistant', 'whole.assistant', 'Synthetic Assistant', ?, ?, ?)
  `).run(assistantId, randomBytes(16).toString("hex"), randomBytes(64).toString("hex"), now);
  db.prepare("INSERT INTO practice_members(id, practice_id, local_user_id, role, created_at) VALUES (?, ?, ?, 'assistant', ?)")
    .run(randomUUID(), owner.practiceId, assistantId, now);
  auth.session = { userId: assistantId, practiceId: owner.practiceId, role: "assistant", username: "whole.assistant", fullName: "Synthetic Assistant", clinicName: owner.clinicName, lastActivityAt: Date.now() };
  assert.equal(chart.listToothStates(patient.id).length, 0);
  assert.throws(() => chart.saveToothState(patient.id, {
    dentitionType: "ADULT", fdiCode: "36", conditionCode: "CARIES"
  }), /cannot perform this chart action/);
  auth.session = { userId: owner.userId, practiceId: owner.practiceId, role: "owner", username: owner.username, fullName: owner.fullName, clinicName: owner.clinicName, lastActivityAt: Date.now() };
  db.exec(`
    CREATE TRIGGER synthetic_reject_tooth_state_sync
    BEFORE INSERT ON local_sync_outbox
    WHEN NEW.aggregate_type='TOOTH_STATE'
    BEGIN SELECT RAISE(ABORT, 'synthetic tooth state sync failure'); END;
  `);
  assert.throws(() => chart.saveToothState(patient.id, {
    dentitionType: "ADULT", fdiCode: "36", conditionCode: "CARIES"
  }), /synthetic tooth state sync failure/);
  assert.equal(db.prepare("SELECT count(*) AS count FROM tooth_states WHERE patient_id=?").get(patient.id).count, 0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='TOOTH_STATE_SAVED'").get().count, 0);
});

test("FDI audit history is patient- and clinic-scoped, ordered newest first and readable by assistants", (t) => {
  const { db, auth, owner, patient, chart } = createChartServices(t);
  const session = chart.createSession(patient.id, { examinationDate: todayIndia(), title: "Synthetic chart history" });
  chart.saveSurfaceItem(patient.id, {
    sessionId: session.id, dentitionType: "ADULT", fdiCode: "36",
    surfaceCode: "O", findingCode: "CARIES", lifecycleState: "PLANNED", notes: "Initial synthetic note"
  });
  chart.saveSurfaceItem(patient.id, {
    sessionId: session.id, dentitionType: "ADULT", fdiCode: "36",
    surfaceCode: "O", findingCode: "CARIES", lifecycleState: "COMPLETED", notes: "Completed synthetic note"
  });
  const events = chart.listSurfaceItemEvents(patient.id, session.id);
  assert.equal(events.length, 2);
  assert.equal(events[0].eventType, "UPDATED");
  assert.equal(events[0].oldLifecycleState, "PLANNED");
  assert.equal(events[0].newLifecycleState, "COMPLETED");
  assert.equal(events[0].oldNotes, "Initial synthetic note");
  assert.equal(events[0].newNotes, "Completed synthetic note");
  assert.equal(events[0].actorName, owner.fullName);
  assert.equal(events[1].eventType, "CREATED");
  assert.throws(() => chart.listSurfaceItemEvents(patient.id, "not-this-patient-session"), /not found for this patient/);
  const assistantId = randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO local_users(id, username, username_norm, full_name, password_salt_hex, password_hash_hex, created_at)
    VALUES (?, 'history.assistant', 'history.assistant', 'Synthetic History Assistant', ?, ?, ?)
  `).run(assistantId, randomBytes(16).toString("hex"), randomBytes(64).toString("hex"), now);
  db.prepare("INSERT INTO practice_members(id, practice_id, local_user_id, role, created_at) VALUES (?, ?, ?, 'assistant', ?)")
    .run(randomUUID(), owner.practiceId, assistantId, now);
  auth.session = { userId: assistantId, practiceId: owner.practiceId, role: "assistant", username: "history.assistant", fullName: "Synthetic History Assistant", clinicName: owner.clinicName, lastActivityAt: Date.now() };
  assert.equal(chart.listSurfaceItemEvents(patient.id, session.id).length, 2);
});



test("database enforces chart examination actors and immutable finding identity", (t) => {
  const { db, auth, owner, patient, chart } = createChartServices(t);
  const now = new Date().toISOString();
  const assistantId = randomUUID();
  db.prepare(`
    INSERT INTO local_users(id, username, username_norm, full_name, password_salt_hex, password_hash_hex, created_at)
    VALUES (?, 'guard.assistant', 'guard.assistant', 'Synthetic Guard Assistant', ?, ?, ?)
  `).run(assistantId, randomBytes(16).toString("hex"), randomBytes(64).toString("hex"), now);
  db.prepare("INSERT INTO practice_members(id, practice_id, local_user_id, role, created_at) VALUES (?, ?, ?, 'assistant', ?)")
    .run(randomUUID(), owner.practiceId, assistantId, now);

  assert.throws(() => db.prepare(`
    INSERT INTO tooth_chart_sessions(id, practice_id, patient_id, examination_date, title, status, created_by, created_at)
    VALUES (?, ?, ?, ?, 'Assistant direct insert', 'OPEN', ?, ?)
  `).run(randomUUID(), owner.practiceId, patient.id, todayIndia(), assistantId, now), /active dentist or administrator/);

  const session = chart.createSession(patient.id, { examinationDate: todayIndia(), title: "Identity guard" });
  const item = chart.saveSurfaceItem(patient.id, {
    sessionId: session.id, dentitionType: "ADULT", fdiCode: "36",
    surfaceCode: "O", findingCode: "CARIES", lifecycleState: "PLANNED", notes: "Synthetic guard"
  });
  assert.throws(() => db.prepare("UPDATE tooth_surface_items SET fdi_code='37' WHERE id=?").run(item.id), /finding identity is immutable/);
  assert.throws(() => db.prepare("UPDATE tooth_surface_items SET updated_by=? WHERE id=?").run(assistantId, item.id), /active dentist or administrator/);
  assert.throws(() => db.prepare("UPDATE tooth_chart_sessions SET status='SIGNED', signed_by=?, signed_at=? WHERE id=?")
    .run(assistantId, now, session.id), /active dentist or administrator/);

  auth.session = { userId: owner.userId, practiceId: owner.practiceId, role: "owner", username: owner.username, fullName: owner.fullName, clinicName: owner.clinicName, lastActivityAt: Date.now() };
  chart.signSession(patient.id, session.id);
  assert.equal(db.prepare("SELECT status FROM tooth_chart_sessions WHERE id=?").get(session.id).status, "SIGNED");
});


test("chart write services reject malformed objects and non-text fields without coercion", (t) => {
  const { patient, chart } = createChartServices(t);
  assert.throws(() => chart.createSession(patient.id, null), /Examination input must be an object/);
  assert.throws(() => chart.createSession(patient.id, []), /Examination input must be an object/);
  assert.throws(() => chart.createSession(patient.id, { examinationDate: 20261213 }), /examinationDate must be text/);
  assert.throws(() => chart.createSession(patient.id, { examinationDate: todayIndia(), title: { label: "Routine" } }), /title must be text/);
  assert.throws(() => chart.createSession(patient.id, { examinationDate: todayIndia(), copyFromSessionId: 12 }), /copyFromSessionId must be text/);
  assert.throws(() => chart.saveToothState(patient.id, null), /Whole-tooth chart input must be an object/);
  assert.throws(() => chart.saveToothState(patient.id, { dentitionType: ["ADULT"], fdiCode: "36" }), /dentitionType must be text/);
  assert.throws(() => chart.saveToothState(patient.id, { dentitionType: "ADULT", fdiCode: "36", surfaceNotes: 7 }), /surfaceNotes must be text/);
  assert.throws(() => chart.saveSurfaceItem(patient.id, []), /Surface chart input must be an object/);
  assert.throws(() => chart.saveSurfaceItem(patient.id, { sessionId: "x", dentitionType: "ADULT", fdiCode: "36", surfaceCode: "O", findingCode: "CARIES", lifecycleState: "PLANNED", notes: {} }), /notes must be text/);
  assert.throws(() => chart.signSession(patient.id, 42), /session ID must be text/);
});

test("successful chart signing persists signer metadata, audit and one sync event atomically", (t) => {
  const { db, owner, patient, chart } = createChartServices(t);
  const session = chart.createSession(patient.id, { examinationDate: todayIndia(), title: "Synthetic signed examination" });
  const before = db.prepare("SELECT count(*) AS count FROM local_sync_outbox WHERE aggregate_type='TOOTH_CHART'").get().count;
  const signed = chart.signSession(patient.id, session.id);
  assert.equal(signed.id, session.id);
  assert.equal(signed.status, "SIGNED");
  assert.ok(signed.signedAt);
  const persisted = db.prepare("SELECT status, signed_by, signed_at FROM tooth_chart_sessions WHERE id=?").get(session.id);
  assert.equal(persisted.status, "SIGNED");
  assert.equal(persisted.signed_by, owner.userId);
  assert.equal(persisted.signed_at, signed.signedAt);
  const audit = db.prepare("SELECT actor_user_id, action, details_json FROM audit_logs WHERE action='TOOTH_CHART_SESSION_SIGNED'").get();
  assert.equal(audit.actor_user_id, owner.userId);
  assert.deepEqual(JSON.parse(audit.details_json), { sessionId: session.id });
  const events = db.prepare("SELECT event_type, payload_json FROM local_sync_outbox WHERE aggregate_type='TOOTH_CHART' AND aggregate_id=? ORDER BY created_at").all(session.id);
  const signedEvents = events.filter((event) => event.event_type === "TOOTH_CHART_SESSION_SIGNED");
  assert.equal(signedEvents.length, 1);
  const payload = JSON.parse(signedEvents[0].payload_json);
  assert.equal(payload.status, "SIGNED");
  assert.equal(payload.signedBy, owner.userId);
  assert.equal(payload.signedAt, signed.signedAt);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox WHERE aggregate_type='TOOTH_CHART'").get().count, before + 1);
  assert.throws(() => chart.saveSurfaceItem(patient.id, {
    sessionId: session.id, dentitionType: "ADULT", fdiCode: "36",
    surfaceCode: "O", findingCode: "CARIES", lifecycleState: "PLANNED"
  }), /open examination/);
});
