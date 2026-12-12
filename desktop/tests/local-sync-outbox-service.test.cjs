const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomBytes, randomUUID } = require("node:crypto");
const { openEncryptedDatabase } = require("../src/local-database.cjs");
const { runMigrations } = require("../src/migration-runner.cjs");
const { LocalAuthService } = require("../src/local-auth-service.cjs");
const { LocalSyncOutboxService } = require("../src/local-sync-outbox-service.cjs");

function createOutbox(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-sync-outbox-"));
  const db = openEncryptedDatabase(path.join(folder, "clinic.sqlite"), randomBytes(32));
  t.after(() => { if (db.open) db.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  runMigrations(db, path.join(__dirname, "../migrations"));
  const auth = new LocalAuthService(db);
  const owner = auth.bootstrapOwner({
    clinicName: "Synthetic Sync Clinic",
    fullName: "Synthetic Sync Owner",
    username: "sync.owner",
    password: "Synthetic-Sync-Password-123"
  });
  return { db, auth, owner, outbox: new LocalSyncOutboxService(db, auth) };
}

function eventInput(overrides = {}) {
  return {
    aggregateType: "PATIENT",
    aggregateId: randomUUID(),
    eventType: "PATIENT_REGISTERED",
    idempotencyKey: randomUUID(),
    payload: { patientCode: "PD-SYNTHETIC-001", fullName: "Synthetic Patient" },
    ...overrides
  };
}

test("outbox enqueue is clinic-scoped, encrypted-at-rest by database and idempotent", (t) => {
  const { db, outbox } = createOutbox(t);
  const input = eventInput();
  const first = outbox.enqueue(input);
  const repeated = outbox.enqueue(input);
  assert.equal(repeated.id, first.id);
  assert.equal(repeated.idempotent, true);
  assert.equal(outbox.summary().total, 1);
  const row = db.prepare("SELECT status,attempt_count,payload_json FROM local_sync_outbox WHERE id=?").get(first.id);
  assert.equal(row.status, "PENDING");
  assert.equal(row.attempt_count, 0);
  assert.match(row.payload_json, /Synthetic Patient/);
  assert.throws(() => outbox.enqueue({ ...input, payload: { fullName: "Different patient" } }), /different event/);
});


test("claim refuses a payload whose stored SHA-256 fingerprint no longer matches", (t) => {
  const { db, outbox } = createOutbox(t);
  const saved = outbox.enqueue(eventInput());
  // Simulate disk-level/logical corruption while bypassing the normal immutability trigger.
  db.exec("DROP TRIGGER local_sync_outbox_identity_immutable");
  db.prepare("UPDATE local_sync_outbox SET payload_json=? WHERE id=?")
    .run(JSON.stringify({ fullName: "Altered synthetic patient" }), saved.id);
  assert.throws(() => outbox.claimBatch(), /payload integrity check/);
  const row = db.prepare("SELECT status, attempt_count, lease_token FROM local_sync_outbox WHERE id=?").get(saved.id);
  assert.equal(row.status, "PENDING");
  assert.equal(row.attempt_count, 0);
  assert.equal(row.lease_token, null);
});

test("outbox claims due events with leases and rejects stale lease tokens", (t) => {
  const { outbox } = createOutbox(t);
  const input = eventInput();
  const saved = outbox.enqueue(input);
  const claimed = outbox.claimBatch({ limit: 10, leaseMs: 30000 });
  assert.equal(claimed.length, 1);
  assert.equal(claimed[0].id, saved.id);
  assert.equal(claimed[0].payload.fullName, "Synthetic Patient");
  assert.equal(claimed[0].attemptCount, 1);
  assert.throws(() => outbox.markSynced({ eventId: saved.id, leaseToken: randomUUID() }), /lease is no longer valid/);
  assert.equal(outbox.claimBatch().length, 0);
  assert.equal(outbox.markSynced({ eventId: saved.id, leaseToken: claimed[0].leaseToken, serverReceipt: { accepted: true, serverEventId: "srv-synthetic-1" } }).status, "SYNCED");
  assert.deepEqual(outbox.summary().byStatus, { SYNCED: 1 });
});

test("temporary sync failures retry only when due and increment the attempt counter", (t) => {
  const { db, outbox } = createOutbox(t);
  const saved = outbox.enqueue(eventInput());
  const first = outbox.claimBatch({ leaseMs: 30000 })[0];
  const retry = outbox.markRetry({ eventId: saved.id, leaseToken: first.leaseToken, errorCode: "NETWORK_OFFLINE", errorMessage: "No connection", retryAfterMs: 60000 });
  assert.equal(retry.status, "RETRY");
  assert.equal(outbox.claimBatch().length, 0);
  db.prepare("UPDATE local_sync_outbox SET next_attempt_at=? WHERE id=?").run(new Date(Date.now() - 1000).toISOString(), saved.id);
  const second = outbox.claimBatch({ leaseMs: 30000 })[0];
  assert.equal(second.attemptCount, 2);
  assert.equal(outbox.markSynced({ eventId: saved.id, leaseToken: second.leaseToken }).status, "SYNCED");
});

test("expired in-flight lease can be safely reclaimed and conflicting event is retained", (t) => {
  const { db, outbox } = createOutbox(t);
  const saved = outbox.enqueue(eventInput());
  const first = outbox.claimBatch({ leaseMs: 15000 })[0];
  db.prepare("UPDATE local_sync_outbox SET lease_expires_at=? WHERE id=?").run(new Date(Date.now() - 1000).toISOString(), saved.id);
  const reclaimed = outbox.claimBatch({ leaseMs: 15000 })[0];
  assert.equal(reclaimed.attemptCount, 2);
  assert.notEqual(reclaimed.leaseToken, first.leaseToken);
  assert.throws(() => outbox.markSynced({ eventId: saved.id, leaseToken: first.leaseToken }), /lease is no longer valid/);
  assert.equal(outbox.markConflict({ eventId: saved.id, leaseToken: reclaimed.leaseToken, conflictCode: "REMOTE_VERSION_CHANGED", detail: "Manual reconciliation required." }).status, "CONFLICT");
  assert.deepEqual(outbox.summary().byStatus, { CONFLICT: 1 });
  assert.throws(() => db.prepare("DELETE FROM local_sync_outbox WHERE id=?").run(saved.id), /cannot be deleted/);
});

test("outbox validates payloads, batch bounds, leases and administrator permissions", (t) => {
  const { db, auth, owner, outbox } = createOutbox(t);
  assert.throws(() => outbox.enqueue(eventInput({ aggregateType: "UNKNOWN" })), /supported synchronization record type/);
  assert.throws(() => outbox.enqueue(eventInput({ payload: [] })), /plain JSON object/);
  assert.throws(() => outbox.enqueue(eventInput({ payload: new Date() })), /plain JSON object/);
  assert.throws(() => outbox.enqueue(eventInput({ payload: Object.assign(new (class SyncPayload {})(), { note: "not a plain object" }) })), /plain JSON object/);
  assert.throws(() => outbox.enqueue(eventInput({ payload: { note: "x".repeat(270000) } })), /allowed size/);
  assert.throws(() => outbox.claimBatch({ limit: 101 }), /batch size/);
  assert.throws(() => outbox.claimBatch({ leaseMs: 1000 }), /lease must/);
  const receptionistId = randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO local_users(id,username,username_norm,full_name,password_salt_hex,password_hash_hex,created_at)
    VALUES (?,'sync.reception','sync.reception','Synthetic Receptionist',?,?,?)
  `).run(receptionistId, randomBytes(16).toString("hex"), randomBytes(64).toString("hex"), now);
  db.prepare("INSERT INTO practice_members(id,practice_id,local_user_id,role,created_at) VALUES (?,?,?,'receptionist',?)")
    .run(randomUUID(), owner.practiceId, receptionistId, now);
  auth.session = { userId: receptionistId, practiceId: owner.practiceId, role: "receptionist", username: "sync.reception", fullName: "Synthetic Receptionist", clinicName: owner.clinicName, lastActivityAt: Date.now() };
  assert.throws(() => outbox.summary(), /Only the clinic owner or an administrator/);
});
