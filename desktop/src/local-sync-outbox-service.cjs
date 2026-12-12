const { createHash, randomUUID } = require("node:crypto");

const SYNC_ROLES = new Set(["owner", "admin"]);
const AGGREGATE_TYPES = new Set([
  "CLINIC", "BRANCH", "PATIENT", "APPOINTMENT", "CLINICAL_NOTE",
  "TOOTH_CHART", "RADIOGRAPH", "TREATMENT_PLAN", "INVOICE", "PAYMENT",
  "LAB_ORDER", "INVENTORY", "TEAM"
]);

function jsonObject(value, label, maxBytes) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) {
    throw new Error(label + " must be a plain JSON object.");
  }
  let serialized;
  try { serialized = JSON.stringify(value); } catch { throw new Error(label + " must be valid JSON."); }
  if (!serialized || Buffer.byteLength(serialized, "utf8") > maxBytes) {
    throw new Error(label + " exceeds the allowed size.");
  }
  return serialized;
}

class LocalSyncOutboxService {
  constructor(db, authService) {
    this.db = db;
    this.authService = authService;
  }

  actor() {
    const actor = this.authService.requireActiveSession();
    if (!SYNC_ROLES.has(actor.role)) throw new Error("Only the clinic owner or an administrator can manage synchronization.");
    return actor;
  }

  enqueue(input) {
    const actor = this.actor();
    const aggregateType = String(input && input.aggregateType || "").trim().toUpperCase();
    const aggregateId = String(input && input.aggregateId || "").trim();
    const eventType = String(input && input.eventType || "").trim().toUpperCase();
    const idempotencyKey = String(input && input.idempotencyKey || "").trim();
    if (!AGGREGATE_TYPES.has(aggregateType)) throw new Error("Choose a supported synchronization record type.");
    if (!aggregateId || aggregateId.length > 128) throw new Error("Choose a valid synchronization record ID.");
    if (!/^[A-Z][A-Z0-9_]{1,79}$/.test(eventType)) throw new Error("Choose a valid synchronization event type.");
    if (idempotencyKey.length < 16 || idempotencyKey.length > 128) throw new Error("The synchronization idempotency key must be 16–128 characters.");
    const payloadJson = jsonObject(input && input.payload, "Synchronization payload", 256 * 1024);
    const payloadSha256 = createHash("sha256").update(payloadJson).digest("hex");
    const now = new Date().toISOString();
    const id = randomUUID();
    const save = this.db.transaction(() => {
      const existing = this.db.prepare(
        "SELECT id, aggregate_type, aggregate_id, event_type, payload_sha256 FROM local_sync_outbox WHERE practice_id=? AND idempotency_key=?"
      ).get(actor.practiceId, idempotencyKey);
      if (existing) {
        if (existing.aggregate_type !== aggregateType || existing.aggregate_id !== aggregateId ||
            existing.event_type !== eventType || existing.payload_sha256 !== payloadSha256) {
          throw new Error("This synchronization idempotency key was already used for a different event.");
        }
        return { id: existing.id, idempotent: true };
      }
      this.db.prepare(`
        INSERT INTO local_sync_outbox(
          id, practice_id, aggregate_type, aggregate_id, event_type, idempotency_key,
          payload_json, payload_sha256, status, attempt_count, next_attempt_at,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 0, ?, ?, ?)
      `).run(id, actor.practiceId, aggregateType, aggregateId, eventType, idempotencyKey,
        payloadJson, payloadSha256, now, now, now);
      return { id, idempotent: false };
    });
    return save();
  }

  claimBatch(input = {}) {
    const actor = this.actor();
    const limit = Number(input && input.limit === undefined ? 25 : input.limit);
    const leaseMs = Number(input && input.leaseMs === undefined ? 60000 : input.leaseMs);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error("Synchronization batch size must be between 1 and 100.");
    if (!Number.isInteger(leaseMs) || leaseMs < 15000 || leaseMs > 15 * 60 * 1000) {
      throw new Error("Synchronization lease must be between 15 seconds and 15 minutes.");
    }
    const now = new Date();
    const nowIso = now.toISOString();
    const leaseExpiresAt = new Date(now.getTime() + leaseMs).toISOString();
    const claim = this.db.transaction(() => {
      const rows = this.db.prepare(`
        SELECT id, payload_json, payload_sha256 FROM local_sync_outbox
        WHERE practice_id = ? AND (
          (status IN ('PENDING','RETRY') AND next_attempt_at <= ?) OR
          (status = 'IN_FLIGHT' AND lease_expires_at <= ?)
        )
        ORDER BY created_at ASC, id ASC
        LIMIT ?
      `).all(actor.practiceId, nowIso, nowIso, limit);
      const update = this.db.prepare(`
        UPDATE local_sync_outbox
        SET status='IN_FLIGHT', attempt_count=attempt_count+1,
            lease_token=?, lease_expires_at=?, updated_at=?
        WHERE id=? AND practice_id=?
      `);
      const read = this.db.prepare("SELECT * FROM local_sync_outbox WHERE id=? AND practice_id=?");
      return rows.map((row) => {
        const actualHash = createHash("sha256").update(row.payload_json, "utf8").digest("hex");
        if (actualHash !== row.payload_sha256) {
          throw new Error("A synchronization event failed its payload integrity check; the event was not claimed.");
        }
        let payload;
        try {
          payload = JSON.parse(row.payload_json);
        } catch {
          throw new Error("A synchronization event contains invalid JSON; the event was not claimed.");
        }
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
          throw new Error("A synchronization event payload is not a JSON object; the event was not claimed.");
        }
        const leaseToken = randomUUID();
        update.run(leaseToken, leaseExpiresAt, nowIso, row.id, actor.practiceId);
        const saved = read.get(row.id, actor.practiceId);
        return {
          id: saved.id, aggregateType: saved.aggregate_type, aggregateId: saved.aggregate_id,
          eventType: saved.event_type, idempotencyKey: saved.idempotency_key,
          payload, payloadSha256: saved.payload_sha256,
          attemptCount: saved.attempt_count, leaseToken, leaseExpiresAt: saved.lease_expires_at
        };
      });
    });
    // Reserve the SQLite write lock before selecting rows so concurrent sync workers
    // cannot both read the same pending batch and race to claim identical events.
    return claim.immediate();
  }

  markSynced(input) {
    const actor = this.actor();
    const eventId = String(input && input.eventId || "").trim();
    const leaseToken = String(input && input.leaseToken || "").trim();
    const receiptJson = !input || input.serverReceipt === undefined ? null :
      jsonObject(input.serverReceipt, "Server receipt", 16 * 1024);
    const now = new Date().toISOString();
    const result = this.db.prepare(`
      UPDATE local_sync_outbox
      SET status='SYNCED', server_receipt_json=?, synced_at=?, updated_at=?,
          lease_token=NULL, lease_expires_at=NULL, last_error_code=NULL, last_error_message=NULL
      WHERE id=? AND practice_id=? AND status='IN_FLIGHT' AND lease_token=? AND lease_expires_at > ?
    `).run(receiptJson, now, now, eventId, actor.practiceId, leaseToken, now);
    if (result.changes !== 1) throw new Error("The synchronization lease is no longer valid; reload the queue before continuing.");
    return { id: eventId, status: "SYNCED", syncedAt: now };
  }

  markRetry(input) {
    const actor = this.actor();
    const eventId = String(input && input.eventId || "").trim();
    const leaseToken = String(input && input.leaseToken || "").trim();
    const errorCode = String(input && input.errorCode || "SYNC_TEMPORARY").trim().slice(0, 80);
    const errorMessage = String(input && input.errorMessage || "Temporary synchronization failure.").trim().slice(0, 1000);
    const retryAfterMs = Number(input && input.retryAfterMs === undefined ? 30000 : input.retryAfterMs);
    if (!Number.isInteger(retryAfterMs) || retryAfterMs < 1000 || retryAfterMs > 24 * 60 * 60 * 1000) {
      throw new Error("Retry delay must be between one second and 24 hours.");
    }
    const now = new Date();
    const nowIso = now.toISOString();
    const nextAttemptAt = new Date(now.getTime() + retryAfterMs).toISOString();
    const result = this.db.prepare(`
      UPDATE local_sync_outbox
      SET status='RETRY', next_attempt_at=?, last_error_code=?, last_error_message=?,
          lease_token=NULL, lease_expires_at=NULL, updated_at=?
      WHERE id=? AND practice_id=? AND status='IN_FLIGHT' AND lease_token=? AND lease_expires_at > ?
    `).run(nextAttemptAt, errorCode, errorMessage, nowIso, eventId, actor.practiceId, leaseToken, nowIso);
    if (result.changes !== 1) throw new Error("The synchronization lease is no longer valid; reload the queue before continuing.");
    return { id: eventId, status: "RETRY", nextAttemptAt };
  }

  markConflict(input) {
    const actor = this.actor();
    const eventId = String(input && input.eventId || "").trim();
    const leaseToken = String(input && input.leaseToken || "").trim();
    const conflictCode = String(input && input.conflictCode || "SYNC_CONFLICT").trim().slice(0, 80);
    const detail = String(input && input.detail || "The server reported a synchronization conflict.").trim().slice(0, 1000);
    const now = new Date().toISOString();
    const result = this.db.prepare(`
      UPDATE local_sync_outbox
      SET status='CONFLICT', last_error_code=?, last_error_message=?,
          lease_token=NULL, lease_expires_at=NULL, updated_at=?
      WHERE id=? AND practice_id=? AND status='IN_FLIGHT' AND lease_token=? AND lease_expires_at > ?
    `).run(conflictCode, detail, now, eventId, actor.practiceId, leaseToken, now);
    if (result.changes !== 1) throw new Error("The synchronization lease is no longer valid; reload the queue before continuing.");
    return { id: eventId, status: "CONFLICT" };
  }

  summary() {
    const actor = this.actor();
    const rows = this.db.prepare(`
      SELECT status, count(*) AS count
      FROM local_sync_outbox WHERE practice_id=?
      GROUP BY status ORDER BY status
    `).all(actor.practiceId);
    return {
      total: rows.reduce((sum, row) => sum + row.count, 0),
      byStatus: Object.fromEntries(rows.map((row) => [row.status, row.count]))
    };
  }
}

module.exports = { LocalSyncOutboxService };
