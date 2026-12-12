const { createHash, randomUUID } = require("node:crypto");

const MAX_EVENT_BYTES = 256 * 1024;
const AGGREGATE_TYPES = new Set([
  "CLINIC", "BRANCH", "PATIENT", "APPOINTMENT", "CLINICAL_NOTE",
  "TOOTH_CHART", "TOOTH_STATE", "RADIOGRAPH", "TREATMENT_PLAN", "INVOICE", "PAYMENT",
  "LAB_ORDER", "INVENTORY", "TEAM"
]);

// Call only from the same synchronous SQLite transaction as the business write.
// This deliberately has no auth/session side effects: the caller supplies its
// already-authorized actor and the outbox row commits or rolls back with the record.
function enqueueSyncEventInTransaction(db, actor, input) {
  if (!actor || !actor.practiceId || !actor.userId) throw new Error("A verified clinic actor is required for an offline sync event.");
  const aggregateType = String(input && input.aggregateType || "").trim().toUpperCase();
  const aggregateId = String(input && input.aggregateId || "").trim();
  const eventType = String(input && input.eventType || "").trim().toUpperCase();
  if (!AGGREGATE_TYPES.has(aggregateType) ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(aggregateId) ||
      !/^[A-Z][A-Z0-9_]{1,79}$/.test(eventType)) {
    throw new Error("Invalid offline synchronization event identity.");
  }
  const payload = input && input.payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
      (Object.getPrototypeOf(payload) !== Object.prototype && Object.getPrototypeOf(payload) !== null)) {
    throw new Error("Offline synchronization payload must be a JSON object.");
  }
  let payloadJson;
  try {
    payloadJson = JSON.stringify(payload);
  } catch {
    throw new Error("Offline synchronization payload is invalid or too large.");
  }
  if (!payloadJson || Buffer.byteLength(payloadJson, "utf8") > MAX_EVENT_BYTES) {
    throw new Error("Offline synchronization payload is invalid or too large.");
  }
  const now = input.createdAt === undefined ? new Date().toISOString() : String(input.createdAt);
  if (Number.isNaN(Date.parse(now)) || new Date(now).toISOString() !== now) {
    throw new Error("Offline synchronization event timestamp must be a valid ISO 8601 timestamp.");
  }
  const id = randomUUID();
  const idempotencyKey = randomUUID();
  const payloadSha256 = createHash("sha256").update(payloadJson).digest("hex");
  db.prepare(`
    INSERT INTO local_sync_outbox(
      id, practice_id, aggregate_type, aggregate_id, event_type, idempotency_key,
      payload_json, payload_sha256, status, attempt_count, next_attempt_at,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 0, ?, ?, ?)
  `).run(id, actor.practiceId, aggregateType, aggregateId, eventType, idempotencyKey,
    payloadJson, payloadSha256, now, now, now);
  return { id, idempotencyKey };
}

module.exports = { enqueueSyncEventInTransaction };
