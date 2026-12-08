CREATE TABLE local_sync_outbox (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  aggregate_type TEXT NOT NULL CHECK(length(aggregate_type) BETWEEN 2 AND 40),
  aggregate_id TEXT NOT NULL CHECK(length(aggregate_id) BETWEEN 1 AND 128),
  event_type TEXT NOT NULL CHECK(length(event_type) BETWEEN 2 AND 80),
  idempotency_key TEXT NOT NULL CHECK(length(idempotency_key) BETWEEN 16 AND 128),
  payload_json TEXT NOT NULL CHECK(length(payload_json) BETWEEN 2 AND 262144),
  payload_sha256 TEXT NOT NULL CHECK(length(payload_sha256)=64),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','IN_FLIGHT','RETRY','CONFLICT','SYNCED')),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK(attempt_count BETWEEN 0 AND 1000000),
  next_attempt_at TEXT NOT NULL,
  lease_token TEXT,
  lease_expires_at TEXT,
  last_error_code TEXT,
  last_error_message TEXT,
  server_receipt_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  synced_at TEXT,
  UNIQUE(practice_id,idempotency_key),
  FOREIGN KEY(practice_id) REFERENCES practices(id) ON UPDATE RESTRICT ON DELETE RESTRICT
);
CREATE INDEX local_sync_outbox_due_idx
ON local_sync_outbox(practice_id,status,next_attempt_at,created_at);
CREATE INDEX local_sync_outbox_lease_idx
ON local_sync_outbox(status,lease_expires_at)
WHERE status='IN_FLIGHT';
CREATE TRIGGER local_sync_outbox_identity_immutable
BEFORE UPDATE ON local_sync_outbox
WHEN NEW.id<>OLD.id OR NEW.practice_id<>OLD.practice_id OR
 NEW.aggregate_type<>OLD.aggregate_type OR NEW.aggregate_id<>OLD.aggregate_id OR
 NEW.event_type<>OLD.event_type OR NEW.idempotency_key<>OLD.idempotency_key OR
 NEW.payload_json<>OLD.payload_json OR NEW.payload_sha256<>OLD.payload_sha256 OR
 NEW.created_at<>OLD.created_at
BEGIN SELECT RAISE(ABORT,'sync outbox event identity and payload are immutable'); END;
CREATE TRIGGER local_sync_outbox_no_delete
BEFORE DELETE ON local_sync_outbox
BEGIN SELECT RAISE(ABORT,'sync outbox history cannot be deleted'); END;
CREATE TRIGGER local_sync_outbox_status_guard
BEFORE UPDATE OF status ON local_sync_outbox
WHEN NOT (
 (OLD.status='PENDING' AND NEW.status='IN_FLIGHT') OR
 (OLD.status='RETRY' AND NEW.status='IN_FLIGHT') OR
 (OLD.status='IN_FLIGHT' AND NEW.status IN ('RETRY','CONFLICT','SYNCED')) OR
 (OLD.status='IN_FLIGHT' AND NEW.status='IN_FLIGHT')
)
BEGIN SELECT RAISE(ABORT,'sync outbox status transition is not allowed'); END;
