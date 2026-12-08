# Windows offline synchronization outbox foundation

## Implemented locally

Migration `0016_durable_sync_outbox.sql` adds a durable, clinic-scoped queue in the encrypted SQLite database. The service supports:

- Idempotent event enqueue with a unique clinic + idempotency key.
- SHA-256 integrity fingerprint for each immutable JSON event payload.
- Claiming due events in bounded batches with per-event lease tokens and expiry.
- Reclaiming abandoned in-flight work after its lease expires, including after an application restart.
- Explicit terminal acknowledgement (`SYNCED`), temporary retry (`RETRY`) and manual-reconciliation state (`CONFLICT`).
- Attempt counters, bounded retry delay, bounded payload and receipt sizes, and owner/admin-only service access.
- Database triggers prevent payload/identity mutation and deletion of queued event history.

The outbox payload is stored inside the encrypted local SQLite database. Do not place passwords, access tokens or other authentication secrets in event payloads.

## Important: not yet cloud synchronization

This is queue infrastructure only. It does **not** yet send data to Supabase or any remote API. Existing patient, appointment, clinical, radiograph, billing, lab, inventory and team writes have not yet been connected as event producers. There is no remote event contract, server idempotency endpoint, device registration, conflict-resolution UI or background network worker in this milestone.

Until those pieces are implemented and tested, the product must not display a "Synced" claim or imply that local changes have reached the cloud. The service's `SYNCED` state is reserved for a future verified remote acknowledgement.

## Target event flow

1. A local domain transaction writes its business record, audit record and outbox event atomically.
2. A background worker claims due events and sends them through an authenticated, device-bound transport.
3. The remote endpoint validates the event and applies it idempotently using the stable idempotency key.
4. The worker acknowledges the matching lease as synced, schedules a retry for transient failures, or marks a conflict for explicit reconciliation.
5. Signed clinical and financial history must never use silent last-write-wins conflict resolution.

## Validation added

Synthetic SQLite tests cover idempotent enqueue, payload mismatch under a reused key, claim/lease tokens, stale lease rejection, retry timing, attempt counts, abandoned lease recovery, conflict retention, immutable event history, input limits and owner/admin authorization.

Windows native SQLite runtime execution and the complete desktop test suite are still pending successful GitHub Actions runner allocation. This is not a release PASS.
