const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { enqueueSyncEventInTransaction } = require("../src/local-sync-event-writer.cjs");

function fixture() {
  let captured = null;
  const db = { prepare(sql) { return { run(...args) { captured = { sql, args }; } }; } };
  return { db, read: () => captured };
}

test("writes a clinic-scoped immutable event row with a payload digest", () => {
  const { db, read } = fixture();
  const actor = { practiceId: "practice-1", userId: "user-1" };
  const payload = { patientId: "patient-1", fullName: "Test Patient" };
  const result = enqueueSyncEventInTransaction(db, actor, {
    aggregateType: "PATIENT", aggregateId: "patient-1",
    eventType: "PATIENT_REGISTERED", payload, createdAt: "2026-12-08T12:00:00.000Z"
  });
  const row = read();
  assert.match(row.sql, /INSERT INTO local_sync_outbox/);
  assert.equal(row.args[1], actor.practiceId);
  assert.equal(row.args[2], "PATIENT");
  assert.equal(row.args[3], "patient-1");
  assert.equal(row.args[4], "PATIENT_REGISTERED");
  assert.equal(row.args[6], JSON.stringify(payload));
  assert.equal(row.args[7], createHash("sha256").update(JSON.stringify(payload)).digest("hex"));
  assert.equal(row.args[8], "2026-12-08T12:00:00.000Z");
  assert.equal(result.idempotencyKey.length, 36);
  assert.equal(result.id.length, 36);
});

test("rejects missing actors, malformed identities and oversized payloads", () => {
  const { db } = fixture();
  assert.throws(() => enqueueSyncEventInTransaction(db, null, {}), /verified clinic actor/);
  const actor = { practiceId: "p", userId: "u" };
  assert.throws(() => enqueueSyncEventInTransaction(db, actor, {
    aggregateType: "BAD TYPE", aggregateId: "x", eventType: "PATIENT_ADDED", payload: {}
  }), /Invalid offline synchronization event identity/);
  assert.throws(() => enqueueSyncEventInTransaction(db, actor, {
    aggregateType: "UNRECOGNIZED", aggregateId: "x", eventType: "PATIENT_ADDED", payload: {}
  }), /Invalid offline synchronization event identity/);
  assert.throws(() => enqueueSyncEventInTransaction(db, actor, {
    aggregateType: "PATIENT", aggregateId: "x", eventType: "PATIENT_ADDED", payload: { data: "x".repeat(270000) }
  }), /invalid or too large/);
});


test("rejects non-object payloads and malformed event timestamps before inserting an outbox row", () => {
  const { db, read } = fixture();
  const actor = { practiceId: "practice-1", userId: "user-1" };
  const base = { aggregateType: "PATIENT", aggregateId: "patient-1", eventType: "PATIENT_UPDATED" };
  for (const payload of [null, "patient", 42, true, [], undefined]) {
    assert.throws(() => enqueueSyncEventInTransaction(db, actor, { ...base, payload }), /payload must be a JSON object/);
  }
  assert.throws(() => enqueueSyncEventInTransaction(db, actor, {
    ...base, payload: { patientId: "patient-1" }, createdAt: "not-a-date"
  }), /valid ISO 8601 timestamp/);
  assert.equal(read(), null, "invalid events must not reach the SQLite insert");
});


test("rejects nested non-JSON values, sparse arrays, cycles and accessors without invoking getters", () => {
  const { db, read } = fixture();
  const actor = { practiceId: "practice-1", userId: "user-1" };
  const base = { aggregateType: "PATIENT", aggregateId: "patient-1", eventType: "PATIENT_UPDATED" };
  class CustomValue { constructor() { this.value = "not plain"; } }
  const circular = {}; circular.self = circular;
  const sparse = []; sparse.length = 1;
  let getterCalled = false;
  const accessor = {};
  Object.defineProperty(accessor, "secret", { enumerable: true, get() { getterCalled = true; return "hidden"; } });
  for (const payload of [
    { nested: new Date() },
    { nested: new CustomValue() },
    { nested: undefined },
    { nested: Number.NaN },
    { nested: sparse },
    circular,
    accessor
  ]) {
    assert.throws(() => enqueueSyncEventInTransaction(db, actor, { ...base, payload }),
      /Offline synchronization payload/);
  }
  assert.equal(getterCalled, false, "payload validation must not execute getters");
  assert.equal(read(), null, "invalid nested values must not reach the SQLite insert");
});

test("accepts deeply nested plain JSON values and hashes their normalized JSON representation", () => {
  const { db, read } = fixture();
  const actor = { practiceId: "practice-1", userId: "user-1" };
  const payload = { patient: { flags: [true, null, 3, "safe"] } };
  enqueueSyncEventInTransaction(db, actor, {
    aggregateType: "PATIENT", aggregateId: "patient-1", eventType: "PATIENT_UPDATED", payload
  });
  const row = read();
  assert.equal(row.args[6], JSON.stringify(payload));
  assert.equal(row.args[7], createHash("sha256").update(row.args[6]).digest("hex"));
});
