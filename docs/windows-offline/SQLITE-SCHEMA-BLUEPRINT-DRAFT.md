# SQLite schema blueprint — draft 0 (not executable)

**Status:** Conceptual schema blueprint only. Do not run this as a migration. Exact columns/defaults/checks and every FK action must be reconciled against the two SQL semantic review documents and the full application source before schema freeze.

## Design conventions

- Primary keys: stable UUID text (canonical lowercase hyphenated form), generated in the domain layer.
- Clinic-owned tables include `practice_id`; same-clinic relationships use composite unique keys/FKs or equivalent transaction validation.
- Time: UTC ISO-8601 timestamps for instants; date-only values for examination/due dates. Display and appointment input use Asia/Kolkata.
- Money: integer paise; tax: integer basis points. Never store currency in SQLite REAL.
- Quantities: scaled integer thousandths (e.g. quantity_milli) or a carefully validated decimal-text representation; do not use binary floating point.
- Soft archive: preserve patient and clinic history. Hard deletion is restricted where clinical or RVG evidence exists.
- Every domain command derives actor from local session, writes audit + outbox in the same transaction.
- SQLite FK enforcement must be enabled on every connection. WAL and busy timeout configured; backups use SQLite backup API.

## Core application/security tables

| Table | Purpose | Important constraints |
|---|---|---|
| `local_users` | Local sign-in identities | unique normalized username/email; password hash using reviewed KDF; active flag; no plaintext password |
| `local_sessions` | Authenticated local sessions | user FK, issued/expiry, revocation; never accept actor ID from renderer |
| `practices` | Clinic profile | stable cloud ID optional; local ID always present |
| `practice_members` | User-to-clinic role | unique practice/user; roles owner/admin/dentist/receptionist/assistant/accountant; active |
| `branches` | Clinic locations | unique practice/id; active state |
| `devices` | Local device identity | device UUID, protected fingerprint digest, install identity, last-seen |
| `audit_logs` | Security/business audit | append-only; actor, clinic, action, entity, details, timestamp |
| `schema_migrations` | Local schema version | immutable applied version/checksum |

The initial release assumes one clinic per Windows installation. Keep the schema tenant-aware to preserve import/sync compatibility, but do not expose multi-clinic switching until explicitly supported.

## Clinical and operational tables

| Table | Purpose | Integrity requirements |
|---|---|---|
| `patients` | Patient demographics/contact/alerts | practice-scoped patient code; same-clinic branch; archive timestamp; normalized duplicate lookup |
| `appointments` | Appointment schedule | patient/branch/dentist same clinic; ends > starts; half-open dentist overlap; nullable submission key unique per clinic |
| `tooth_states` | Whole-tooth state | unique patient/dentition/FDI; exact FDI/dentition check |
| `clinical_notes` | Clinical note content | append-only; clinician/assistant role; correction as new linked addendum |
| `tooth_chart_sessions` | Dated examination | OPEN/SIGNED consistency; signer/time; same-patient copy source; no ordinary writes after signing |
| `tooth_surface_items` | Current surface chart projection | session/patient/practice FK; FDI/surface/finding/lifecycle checks; session-level unique key |
| `tooth_surface_item_events` | Immutable chart history | old/new snapshots, actor/time; no update/delete; deliberately retain snapshots independent of patient deletion |
| `treatment_plans` | Estimate/plan and progress | paise/GST bps; consent consistency; planned source FDI link immutable; idempotency key |
| `patient_radiographs` | RVG metadata | same patient/clinic/session; MIME/size/name checks; storage object hash; retention state |

## Finance, stock and laboratory

| Table | Purpose | Integrity requirements |
|---|---|---|
| `invoices` | Issued invoice | integer paise/GST bps; unique clinic invoice number; starts zero paid/ISSUED; completed chart source immutable |
| `invoice_payments` | Receipts | append-only; positive amount; payment method enum; atomic balance update; no overpayment/void payment |
| `inventory_items` | Stock item and on-hand projection | fixed 3-decimal quantity; same clinic/optional branch |
| `inventory_suppliers` | Supplier directory | clinic scoped |
| `inventory_movements` | Stock ledger | append-only; movement type; PURCHASE requires supplier; no negative balance |
| `lab_orders` | Laboratory order | clinic/patient/branch; 2–500 char work_type; status state machine |
| `lab_order_events` | Immutable transition history | actor, note, state, timestamp; no update/delete |

## Local file vault tables

| Table | Purpose | Integrity requirements |
|---|---|---|
| `file_objects` | Opaque file metadata | clinic/patient, relative opaque key, MIME, byte size, SHA-256, state (STAGED/READY/MISSING/QUARANTINED) |
| `file_links` | Domain-to-file relationship | entity type/id; explicit retention/deletion policy |
| `file_operations` | Crash-recovery journal | operation ID, temp key, final key, state, error; resumable after restart |

Do not persist absolute user-controlled paths. A radiograph record is not complete until its file object is READY and its hash/size have been verified.

## Sync and licence tables

| Table | Purpose | Integrity requirements |
|---|---|---|
| `sync_outbox` | Durable local events | event UUID unique; clinic/device; aggregate; schema version; payload hash; pending/leased/acked/blocked state; retry count |
| `sync_inbox` | Deduplicate remote events | remote event UUID unique; applied timestamp and result |
| `sync_cursors` | Per-clinic/device remote cursor | monotonic cursor and last successful sync |
| `sync_conflicts` | Explicit conflict review | both versions, reason, status, reviewer and resolution; never silent last-write-wins for clinical/financial data |
| `licence_state` | Signed entitlement cache | signed claim bytes, issuer key ID, device binding, last trusted time; protected secret material via DPAPI |
| `licence_events` | Trial/activation/extension history | append-only; signed token fingerprint, outcome, timestamp |
| `backup_manifests` | Backup catalog | DB snapshot ID, app/schema version, file count, checksums, encrypted backup metadata |
| `backup_files` | Per-file manifest | opaque file ID, relative path, bytes, SHA-256 |

## Critical transaction boundaries

1. Patient registration: allocate clinic-scoped code, insert patient, append audit and outbox.
2. Appointment booking: validate active patient/branch/dentist, enforce overlap, consume submission key, insert appointment, audit/outbox.
3. Chart save: validate session OPEN and lifecycle, update current projection, append event, audit/outbox.
4. Chart session copy: create session, copy source rows, append audit/outbox in one transaction.
5. Chart sign: compare OPEN state, write signer/time, append audit/outbox in one transaction.
6. Treatment plan: validate PLANNED source + patient/tooth, idempotency, consent fields, insert plan, audit/outbox.
7. Invoice issue: verify completed source, create zero-paid invoice, audit/outbox.
8. Payment: serialize invoice balance, insert receipt, update balance/status, audit/outbox.
9. Inventory movement: serialize item balance, append movement, update on-hand, audit/outbox.
10. Lab transition: lock/compare current state, validate edge, update order, append event, audit/outbox.
11. RVG import: file operation journal + atomic file promotion + metadata row + audit/outbox; recovery worker reconciles interrupted steps.
12. Sync apply: deduplicate event, validate version/conflict, apply domain change, record inbox/acknowledgement in one transaction.

## Schema freeze checklist

- [ ] Extract exact column types/defaults/nullability for every table from migrations.
- [ ] Capture PK, unique, partial/filtered indexes and every FK delete/update action.
- [ ] Translate every CHECK constraint and trigger into tests.
- [ ] Translate RLS into a command × role × clinic access matrix.
- [ ] Confirm exact current app read/write fields for every route/action.
- [ ] Resolve note correction/addendum and signed-session correction semantics.
- [ ] Resolve patient/RVG retention, archive and delete behavior.
- [ ] Define cloud ID mapping and migration/import compatibility.
- [ ] Define event schema evolution and conflict policy.
- [ ] Run schema migration tests from empty DB and previous released versions.
- [ ] Review SQLite encryption package licensing and key recovery before production data.

**No SQLite migration has been created or applied by this blueprint.**
