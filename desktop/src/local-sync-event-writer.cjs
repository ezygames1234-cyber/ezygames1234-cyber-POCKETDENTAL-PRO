const { createHash, randomUUID } = require("node:crypto");

const MAX_EVENT_BYTES = 256 * 1024;
const AGGREGATE_TYPES = new Set([
  "CLINIC", "BRANCH", "PATIENT", "APPOINTMENT", "CLINICAL_NOTE",
  "TOOTH_CHART", "TOOTH_STATE", "RADIOGRAPH", "TREATMENT_PLAN", "INVOICE", "PAYMENT",
  "LAB_ORDER", "INVENTORY", "TEAM"
]);

function cloneStrictJson(value, depth = 0, seen = new Set()) {
  if (depth > 32) throw new Error("Offline synchronization payload exceeds the maximum nesting depth.");
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("Offline synchronization payload contains a non-finite number.");
    return value;
  }
  if (typeof value !== "object") {
    throw new Error("Offline synchronization payload must contain only JSON-safe values.");
  }
  if (seen.has(value)) throw new Error("Offline synchronization payload cannot contain circular references.");
  seen.add(value);
  try {
    if (Array.isArray(value)) {
      if (Object.getPrototypeOf(value) !== Array.prototype) {
        throw new Error("Offline synchronization payload arrays must be ordinary JSON arrays.");
      }
      const keys = Reflect.ownKeys(value);
      if (keys.some((key) => typeof key === "symbol" ||
          (key !== "length" && (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= value.length))) ||
          keys.length !== value.length + 1) {
        throw new Error("Offline synchronization payload arrays must be dense and contain no extra properties.");
      }
      const result = [];
      for (let index = 0; index < value.length; index += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
        if (!descriptor || !descriptor.enumerable || !Object.prototype.hasOwnProperty.call(descriptor, "value")) {
          throw new Error("Offline synchronization payload cannot contain array holes or accessors.");
        }
        result.push(cloneStrictJson(descriptor.value, depth + 1, seen));
      }
      return result;
    }
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new Error("Offline synchronization payload objects must be plain JSON objects.");
    }
    const descriptors = Object.getOwnPropertyDescriptors(value);
    if (Reflect.ownKeys(value).some((key) => typeof key === "symbol")) {
      throw new Error("Offline synchronization payload cannot contain symbol keys.");
    }
    const result = Object.create(null);
    for (const [key, descriptor] of Object.entries(descriptors)) {
      if (!descriptor.enumerable || !Object.prototype.hasOwnProperty.call(descriptor, "value")) {
        throw new Error("Offline synchronization payload cannot contain hidden properties or accessors.");
      }
      result[key] = cloneStrictJson(descriptor.value, depth + 1, seen);
    }
    return result;
  } finally {
    seen.delete(value);
  }
}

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
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Offline synchronization payload must be a JSON object.");
  }
  let payloadJson;
  try {
    payloadJson = JSON.stringify(cloneStrictJson(payload));
  } catch (error) {
    if (error && error.message && error.message.startsWith("Offline synchronization payload")) throw error;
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
