# Windows offline synchronization outbox foundation

## Implemented locally

Migration `0016_durable_sync_outbox.sql` adds a durable, clinic-scoped queue in the encrypted SQLite database. The service supports:

- Idempotent event enqueue with a unique clinic + idempotency key.
- SHA-256 integrity fingerprint for each immutable JSON event payload; the claim path recomputes and verifies the fingerprint before leasing or returning an event, and refuses the entire claim transaction if the payload is corrupted or is not a JSON object.
- Claiming due events in bounded batches with per-event lease tokens and expiry.
- Reclaiming abandoned in-flight work after its lease expires, including after an application restart.
- Explicit terminal acknowledgement (`SYNCED`), temporary retry (`RETRY`) and manual-reconciliation state (`CONFLICT`).
- Attempt counters, bounded retry delay, bounded payload and receipt sizes, and owner/admin-only service access.
- Database triggers prevent payload/identity mutation and deletion of queued event history.

The outbox payload is stored inside the encrypted local SQLite database. Do not place passwords, access tokens or other authentication secrets in event payloads.

## Important: not yet cloud synchronization

This is queue infrastructure only. It does **not** yet send data to Supabase or any remote API. The shared `local-sync-event-writer.cjs` helper is now called from the same SQLite transactions for patient registration, demographic edits and archive; appointment creation, rescheduling and status changes; clinical note creation; and FDI chart session creation/copy-forward, finding saves and signing. These writes now roll back together with their outbox event if any insert fails. Treatment plan creation/status, invoice creation/issue/payment, laboratory order creation/status, inventory item creation and stock movements (including lab consumption) are also connected within their database transactions. RVG/radiograph binary transfer is deliberately not included yet: it needs a separate authenticated, resumable encrypted-blob protocol rather than placing image bytes in ordinary JSON events. Clinic identity/contact settings, branch create/rename/activate/deactivate, and team member create/role/activate/deactivate changes are also connected atomically. Password reset remains a device-local credential operation and intentionally emits no sync event; password hashes and salts are never placed in outbox payloads. There is no remote event contract, server idempotency endpoint, device registration, conflict-resolution UI or background network worker in this milestone.

Until those pieces are implemented and tested, the product must not display a "Synced" claim or imply that local changes have reached the cloud. The service's `SYNCED` state is reserved for a future verified remote acknowledgement.

## Target event flow

1. A local domain transaction writes its business record, audit record and outbox event atomically.
2. A background worker claims due events and sends them through an authenticated, device-bound transport.
3. The remote endpoint validates the event and applies it idempotently using the stable idempotency key.
4. The worker acknowledges the matching lease as synced, schedules a retry for transient failures, or marks a conflict for explicit reconciliation.
5. Signed clinical and financial history must never use silent last-write-wins conflict resolution.

## Validation added

The outbox service tests cover idempotent enqueue, payload mismatch under a reused key, claim/lease tokens, stale lease rejection, retry timing, attempt counts, abandoned lease recovery, conflict retention, immutable event history, payload-integrity tamper rejection, input limits and owner/admin authorization. The event-writer unit test covers clinic scoping, payload hashing, identity validation and size limits. Patient-registration, clinical-note, appointment-creation, appointment rescheduling/status changes, FDI session creation, surface saves and examination signing now have producer rollback tests that inject a failing outbox trigger and assert that domain state, relevant audit/event rows and queue count remain unchanged. The surface-save test also checks the append-only surface-event table; signing checks that the examination remains OPEN with no signer/time. Treatment-plan creation/status and invoice creation/issue/payment now also have synthetic failing-outbox rollback tests. The payment test checks that the receipt is absent, the invoice remains ISSUED with its full balance, the audit row is absent and the outbox count is unchanged. Laboratory order creation/status and inventory item creation, manual stock movement and lab-material consumption now also have synthetic failing-outbox rollback tests. These assert domain rows/event history, stock ledger/on-hand quantity, audit rows and outbox counts remain unchanged. All producer rollback tests await successful Windows native SQLite runtime execution; remaining producer coverage is still pending.

Windows native SQLite runtime execution and the complete desktop test suite are still pending successful GitHub Actions runner allocation. This is not a release PASS.


## Local queue visibility

The Windows desktop main process initializes `LocalSyncOutboxService` during normal and backup-recovery startup. Owner/admin-only IPC exposes a read-only status summary to the local workspace. The UI displays pending, retry, in-flight, conflict and acknowledged counts and explicitly states that no network transfer is connected. Refreshing this panel never claims an event as synced. This is local observability only; it is not a transport worker.
