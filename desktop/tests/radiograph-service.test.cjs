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
const { RadiographService } = require("../src/radiograph-service.cjs");

function fixture(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-rvg-vault-"));
  const key = randomBytes(32);
  const db = openEncryptedDatabase(path.join(folder, "clinic.db"), key);
  t.after(() => { if (db.open) db.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  runMigrations(db, path.join(__dirname, "../migrations"));
  const auth = new LocalAuthService(db);
  auth.bootstrapOwner({ clinicName: "Synthetic RVG Clinic", fullName: "Synthetic Dentist", username: "rvg.owner", password: "Synthetic-RVG-Password-123" });
  const patients = new PatientService(db, auth);
  const patient = patients.register({ fullName: "Synthetic Radiograph Patient", phone: "9000000088", gender: "Other" });
  return { db, key, patient, service: new RadiographService(db, auth, key) };
}

function pngFixture() {
  return Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0,0,0,13,0x49,0x48,0x44,0x52,0,0,0,1,0,0,0,1]);
}

test("radiographs are encrypted, patient-scoped and integrity-checked", (t) => {
  const { db, patient, service } = fixture(t);
  const image = pngFixture();
  const saved = service.addBuffer(patient.id, { imageType: "RVG", label: "Tooth 36 intraoral X-ray", fdiCode: "36" }, image);
  assert.equal(saved.mimeType, "image/png");
  assert.equal(saved.byteSize, image.length);
  const listed = service.list(patient.id);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].fdiCode, "36");
  assert.equal(Object.hasOwn(listed[0], "ciphertext"), false);
  const stored = db.prepare("SELECT ciphertext, iv, auth_tag FROM patient_radiographs WHERE id = ?").get(saved.id);
  assert.notDeepEqual(stored.ciphertext, image);
  assert.deepEqual(Buffer.from(service.get(patient.id, saved.id).base64, "base64"), image);
  assert.equal(db.prepare("SELECT action FROM audit_logs WHERE action = 'RADIOGRAPH_UPLOADED' AND entity_id = ? LIMIT 1").get(patient.id).action, "RADIOGRAPH_UPLOADED");
  const event = db.prepare("SELECT aggregate_type, aggregate_id, event_type, payload_json FROM local_sync_outbox WHERE aggregate_type='RADIOGRAPH' AND aggregate_id=?").get(saved.id);
  assert.equal(event.aggregate_type, "RADIOGRAPH");
  assert.equal(event.event_type, "RADIOGRAPH_UPLOADED");
  const payload = JSON.parse(event.payload_json);
  assert.equal(payload.patientId, patient.id);
  assert.equal(payload.sha256, saved.sha256);
  assert.equal(Object.hasOwn(payload, "ciphertext"), false);

});

test("radiograph vault rejects unsupported formats, invalid FDI and oversized files", (t) => {
  const { patient, service } = fixture(t);
  assert.throws(() => service.addBuffer(patient.id, { imageType: "RVG" }, Buffer.from("<svg><path/></svg>")), /Only genuine JPEG/);
  assert.throws(() => service.addBuffer(patient.id, { imageType: "RVG", fdiCode: "99" }, pngFixture()), /valid adult or primary FDI/);
  assert.throws(() => service.addBuffer(patient.id, { imageType: "RVG" }, Buffer.alloc(20 * 1024 * 1024 + 1)), /between 1 byte and 20 MB/);
});


test("radiograph type is normalized and a missing optional label receives a safe default", (t) => {
  const { patient, service } = fixture(t);
  const saved = service.addBuffer(patient.id, { imageType: "rvg", label: "   " }, pngFixture());
  assert.equal(saved.imageType, "RVG");
  assert.equal(saved.label, "Dental radiograph");
  const photo = service.addBuffer(patient.id, { imageType: "intraoral_photo", label: "Patient tooth photo" }, pngFixture());
  assert.equal(photo.imageType, "INTRAORAL_PHOTO");
});

test("radiograph retrieval is scoped to the selected patient", (t) => {
  const { db, patient, service } = fixture(t);
  const saved = service.addBuffer(patient.id, { imageType: "RVG" }, pngFixture());
  const other = new PatientService(db, service.authService).register({ fullName: "Other Fixture Patient", phone: "9000000089", gender: "Male" });
  assert.throws(() => service.get(other.id, saved.id), /Radiograph not found/);
});

test("radiograph ciphertext tampering fails authenticated decryption", (t) => {
  const { db, patient, service } = fixture(t);
  const saved = service.addBuffer(patient.id, { imageType: "RVG" }, pngFixture());
  const row = db.prepare("SELECT ciphertext FROM patient_radiographs WHERE id = ?").get(saved.id);
  const altered = Buffer.from(row.ciphertext); altered[0] ^= 0xff;
  db.exec("DROP TRIGGER patient_radiographs_immutable_update");
  db.prepare("UPDATE patient_radiographs SET ciphertext = ? WHERE id = ?").run(altered, saved.id);
  assert.throws(() => service.get(patient.id, saved.id), /decryption or integrity verification failed/);
});

test("radiographs may be linked only to an open examination for the same patient", (t) => {
  const { db, patient, service } = fixture(t);
  const auth = service.authService;
  const { ToothChartService } = require("../src/tooth-chart-service.cjs");
  const charts = new ToothChartService(db, auth);
  const session = charts.createSession(patient.id, { examinationDate: new Date().toISOString().slice(0,10), title: "Synthetic RVG comparison" });
  const linked = service.addBuffer(patient.id, { imageType: "RVG", chartSessionId: session.id }, pngFixture());
  assert.equal(linked.chartSessionId, session.id);
  assert.equal(service.list(patient.id)[0].chartSessionId, session.id);
  assert.equal(service.get(patient.id, linked.id).chartSessionId, session.id);
  charts.signSession(patient.id, session.id);
  assert.equal(db.prepare("SELECT tooth_chart_session_id FROM patient_radiographs WHERE id=?").get(linked.id).tooth_chart_session_id, session.id);
  assert.throws(() => db.prepare("UPDATE patient_radiographs SET tooth_chart_session_id=NULL WHERE id=?").run(linked.id), /immutable/);
  assert.throws(() => db.prepare("DELETE FROM patient_radiographs WHERE id=?").run(linked.id), /cannot be deleted/);
  const other = new PatientService(db, auth).register({ fullName: "Other linked fixture", phone: "9000000090", gender: "Other" });
  assert.throws(() => service.addBuffer(patient.id, { imageType: "RVG", chartSessionId: "missing-session" }, pngFixture()), /open examination belonging to this patient/);
  const signed = charts.createSession(patient.id, { examinationDate: new Date().toISOString().slice(0,10), title: "To be signed" });
  charts.signSession(patient.id, signed.id);
  assert.throws(() => service.addBuffer(patient.id, { imageType: "RVG", chartSessionId: signed.id }, pngFixture()), /open examination belonging to this patient/);
  assert.equal(db.prepare("SELECT count(*) AS n FROM patient_radiographs WHERE patient_id=?").get(patient.id).n, 1);
  assert.ok(other.id);
  const unassigned = service.addBuffer(patient.id, { imageType: "RVG" }, pngFixture());
  assert.throws(() => db.prepare("UPDATE patient_radiographs SET tooth_chart_session_id=? WHERE id=?")
    .run(signed.id, unassigned.id), /immutable except for one-time linking/);
  assert.throws(() => db.prepare("UPDATE patient_radiographs SET tooth_chart_session_id=? WHERE id=?")
    .run(session.id, unassigned.id), /immutable except for one-time linking/);
});

test("file-based radiograph intake rejects symbolic links", (t) => {
  const { patient, service } = fixture(t);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-rvg-link-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const target = path.join(folder, "outside.png");
  const linked = path.join(folder, "selected.png");
  fs.writeFileSync(target, pngFixture());
  try {
    fs.symlinkSync(target, linked, "file");
  } catch (error) {
    if (error && ["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) {
      return t.skip("Symbolic-link creation is not permitted in this environment.");
    }
    throw error;
  }
  assert.throws(() => service.addFromFile(patient.id, { filePath: linked, imageType: "RVG" }), /regular file, not a symbolic link/);
});


test("radiograph metadata, audit and sync event roll back together when enqueue fails", (t) => {
  const { db, patient, service } = fixture(t);
  db.exec(`
    CREATE TRIGGER synthetic_reject_radiograph_sync
    BEFORE INSERT ON local_sync_outbox
    WHEN NEW.aggregate_type = 'RADIOGRAPH'
    BEGIN SELECT RAISE(ABORT, 'synthetic radiograph sync failure'); END;
  `);
  assert.throws(() => service.addBuffer(patient.id, { imageType: "RVG", fdiCode: "36" }, pngFixture()), /synthetic radiograph sync failure/);
  assert.equal(db.prepare("SELECT count(*) AS n FROM patient_radiographs WHERE patient_id=?").get(patient.id).n, 0);
  assert.equal(db.prepare("SELECT count(*) AS n FROM audit_logs WHERE action='RADIOGRAPH_UPLOADED'").get().n, 0);
  assert.equal(db.prepare("SELECT count(*) AS n FROM local_sync_outbox WHERE aggregate_type='RADIOGRAPH'").get().n, 0);
});


test("radiograph intake rejects malformed payloads and non-text identifiers without coercion", (t) => {
  const { patient, service } = fixture(t);
  const image = pngFixture();
  for (const malformed of [[], "RVG", 42, Buffer.from("payload")]) {
    assert.throws(() => service.addBuffer(patient.id, malformed, image), /plain object/);
  }
  for (const field of ["imageType", "label", "fdiCode", "chartSessionId"]) {
    for (const value of [42, {}, [], true]) {
      assert.throws(() => service.addBuffer(patient.id, { [field]: value }, image), new RegExp(`Radiograph ${field} must be text`));
    }
  }
  assert.throws(() => service.addBuffer(patient.id, { filePath: 123 }, image), /Radiograph filePath must be text/);
  assert.throws(() => service.addFromFile(patient.id, { filePath: 123 }), /Radiograph filePath must be text/);
  assert.throws(() => service.addFromFile(patient.id, { filePath: "   " }), /Choose a dental image file/);
  assert.throws(() => service.get(patient.id, 123), /Radiograph ID must be text/);
  assert.throws(() => service.get(patient.id, {}), /Radiograph ID must be text/);
});

test("radiograph intake keeps null optional metadata and omitted details backward-compatible", (t) => {
  const { patient, service } = fixture(t);
  const omitted = service.addBuffer(patient.id, undefined, pngFixture());
  assert.equal(omitted.imageType, "RVG");
  assert.equal(omitted.label, "Dental radiograph");
  const nullable = service.addBuffer(patient.id, { imageType: null, label: null, fdiCode: null, chartSessionId: null }, pngFixture());
  assert.equal(nullable.imageType, "RVG");
  assert.equal(nullable.label, "Dental radiograph");
  assert.equal(nullable.fdiCode, null);
  assert.equal(nullable.chartSessionId, null);
});
