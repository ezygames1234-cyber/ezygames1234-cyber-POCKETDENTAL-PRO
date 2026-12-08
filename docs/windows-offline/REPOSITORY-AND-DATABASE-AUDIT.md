# POCKETDENTAL PRO Windows Offline Edition
## Repository and database dependency audit — initial architecture baseline

**Branch:** `feature/windows-offline-desktop`  
**Audit baseline:** `feature/patient-tooth-explanation` at `69ad4c8f1d8ddf1da1d48e9fc38de71a3ae997e8`  
**Scope:** One Windows computer per clinic; full local operation without internet; optional cloud synchronisation when connectivity returns; 90-day trial; hardware-bound paid licence; offline signed trial extensions.  
**Status:** Audit/architecture only. No production application code, database schema, PWA or Android files changed.

## 1. Executive finding

The current product is a Next.js 15 / React 19 web application whose persistence, authentication, authorization and several workflows are built around Supabase. Packaging the current web app in Electron or WebView would not make it offline-capable. The Windows edition needs a local application service, a local relational database, local attachment storage, local authentication/roles, a durable sync outbox, and an offline licensing subsystem.

The current web interface and domain workflows should be reused where practical. The backend/data boundary must be adapted behind interfaces so the PWA continues using Supabase and the Windows build uses local services. Do not fork the entire UI or create a second dental product.

## 2. Repository inventory observed

- Root repository contains an Android/Kotlin project and the `web/` Next.js project.
- Web package: Next.js `^15.5.29`, React/React DOM `^19.0.0`, TypeScript, Supabase JS `^2.49.1`, Supabase SSR `^0.6.1`, Three.js `^0.172.0`.
- Current build/deployment scripts include Next build/start and OpenNext/Cloudflare build/preview/deploy. Cloudflare deployment configuration is not a Windows desktop runtime.
- Web routes/modules found: dashboard, login/setup, patients, patient workspace, FDI surface chart and comparison, 3D tooth viewer, radiographs, appointments, clinical records, treatment plans, billing, inventory, laboratory, reports, team, settings, password recovery and auth callback.
- Server actions exist for appointments, billing, inventory, laboratory, patients, patient clinical/chart workflows, radiograph uploads, settings, team and treatment plans.
- Android source is a separate Kotlin/Compose application with Firebase/Firestore-oriented repository/auth code. It is not the authoritative implementation for the Windows product and must not be used as a substitute for the web feature set.

## 3. Current Supabase coupling

### Authentication and session
- Browser and server clients are created through `@supabase/ssr`.
- Middleware refreshes Supabase sessions and calls `auth.getUser()`.
- Membership and role checks depend on `auth.users`, `auth.uid()`, `practice_members`, and Postgres RLS.
- Team invitation flow uses Supabase Auth admin invitation and server-only service-role credentials.
- Password reset/callback flows are cloud-auth dependent.

**Offline replacement:** local user accounts with securely hashed credentials, local session lifecycle, local clinic membership/roles, first-run owner setup and a local password reset/recovery procedure. Do not embed Supabase service-role keys or any signing private key in the desktop binary.

### Database and authorization
The checked-in migration sequence contains `0001` through `0038` (38 migration files in the audited branch). The following application entities are represented in the migrations:

- Clinic/identity: `practices`, `practice_members`, `practice_invitations`, `branches`.
- Patient and scheduling: `patients`, `appointments`.
- Clinical: `tooth_states`, `clinical_notes`, `tooth_surface_items`, `tooth_surface_item_events`, `tooth_chart_sessions`, `patient_radiographs`.
- Treatment and finance: `treatment_plans`, `invoices`, `invoice_payments`.
- Operations: `inventory_items`, `inventory_suppliers`, `inventory_movements`, `lab_orders`, `lab_order_events`.
- Audit: `audit_logs`.

The schema also relies on Postgres functions, triggers, constraints and row-level security. Audited examples include role checks, member management, invitation acceptance, invoice payment application, inventory movement application, lab transitions/event recording, tooth-surface lifecycle guards/event history, dated chart-session creation/signing, and radiograph-to-examination guards. These protections must be reimplemented in the local service/database layer; copying tables alone is insufficient.

### File/object storage
Radiographs use the private Supabase Storage bucket `pocketdental-rvg`; the upload action validates JPEG/PNG/WebP, caps uploads at 20 MB, checks patient membership and examination state, stores metadata in `patient_radiographs`, and records an audit event.

**Offline replacement:** store image bytes in an application-controlled local data directory, with metadata in SQLite, safe generated filenames, MIME/content verification, size limits, patient/clinic ownership checks, and backup/restore inclusion. Do not store image binaries as base64 in SQLite. Keep file writes and metadata commits recoverable if interrupted.

### Remote calls by module (sampled route/action audit)
- Appointments: `practice_members`, `appointments`, `patients`, `branches`, `audit_logs`.
- Patients: patient records, memberships, audit logs, clinical notes, tooth states, chart sessions, surface items and events.
- Treatment plans: patients, surface items, treatment plans and audit logs.
- Billing: memberships, patients, invoices, payments, chart-to-invoice validation.
- Inventory: inventory items, suppliers, movements and audit logs.
- Laboratory: lab orders/events and the `transition_lab_order` RPC.
- Reports: patients, appointments, invoices and invoice payments.
- Radiographs: patient metadata plus private Storage bucket `pocketdental-rvg`.

This is a first-pass route/action inventory. Before implementation, complete a symbol-level scan of every page, component, server action, SQL function and environment variable, then map every call to a local service and test.

## 4. Required Windows architecture

1. **Desktop shell:** Electron, with a locked-down renderer (context isolation, sandbox, no Node integration in renderer, explicit IPC allow-list).
2. **Local application service:** typed IPC/service boundary for authentication, clinic context, domain commands, reports, file access, backup and sync.
3. **Local database:** SQLite with foreign keys, transactions, migrations, integrity checks and tested backup/restore. Evaluate SQLCipher or an equivalent maintained encryption strategy; protect encryption material using Windows DPAPI. Do not claim encryption at rest until the chosen implementation and recovery behavior are tested.
4. **Local files:** per-machine application data directory for RVG images, generated reports, exports and backups; never rely on a network share for the one-computer edition.
5. **Domain parity:** reproduce Postgres constraints, role checks, triggers and RPC behavior in service code/SQLite transactions. Preserve audit trails and immutable/signed chart history.
6. **PWA isolation:** retain the existing Supabase implementation for web. Introduce a backend adapter boundary so Windows local persistence does not leak into the PWA.
7. **Cloud sync:** optional, user-visible and resumable. Local writes commit first and enqueue an outbox event in the same transaction. When online, sync metadata and attachment hashes/blobs, use stable IDs/idempotency keys, tombstones, retry/backoff and conflict review. Never silently overwrite signed clinical records or financial history. Add server-side sync endpoints with explicit device authorization and tenant validation; do not expose service-role credentials to the desktop.
8. **Backups:** local scheduled/at-exit backup options, user-selected external-drive backup, integrity verification and a documented restore flow. Sync is not a backup.

## 5. Licensing design

- First launch creates a random installation ID and a stable hardware fingerprint from a conservative set of Windows machine identifiers. Avoid relying on a single replaceable component; document motherboard/OS replacement reactivation.
- Start the 90-day trial once, persist a signed trial record locally, and track a monotonic/high-water time marker plus last trusted wall-clock observation to detect clock rollback. Explain that a fully offline client cannot be made impossible to tamper with.
- Paid licence file is signed by an offline/private issuer key. The app contains only the public verification key. Licence claims include product, edition, device fingerprint, issue date, expiry or lifetime flag, licence ID and signature.
- Offline trial extension is an issuer-signed extension token bound to the installation/device and current trial record, with an explicit extension duration and unique token ID. The private signing key stays outside the repo and outside the app.
- Store licence state locally with DPAPI protection and signature verification. Do not trust a plain editable JSON date or a hidden UI flag.
- On trial/licence expiry, preserve all patient data and allow licence activation/export/backup. The commercial policy must explicitly decide which write/clinical functions are locked; never delete or corrupt records.
- Build a separate internal licence-issuer/admin utility only after its key custody, operator access, audit log and recovery process are specified.

## 6. Feature parity and offline classification

| Feature | Offline requirement |
|---|---|
| Dashboard, patients, appointments | Local database; fully usable |
| FDI chart, surfaces, exam lifecycle | Local transactions and equivalent lifecycle guards |
| Clinical records, treatment plans | Local database; immutable/signing rules preserved |
| Billing, payments, invoices | Local calculations and immutable financial history |
| Inventory and laboratory | Local state transitions and event history |
| RVG/X-ray | Local binary files plus metadata and verified backup |
| Reports and PDF help | Generate/read locally |
| Team and access | Local accounts and role permissions; cloud invitations deferred until online |
| WhatsApp/SMS | Online-only queue; no claim of delivery while offline |
| Cloud backup/synchronisation | Optional, resumes when online |
| Password reset / cloud invitation | Online-only unless a separate local admin recovery process is implemented |

## 7. Critical risks and design gates

- **Schema parity:** Postgres functions/RLS/trigger behavior is business logic, not incidental database detail. Build parity tests before moving real data.
- **Sync correctness:** Offline-first is a data architecture project. Use deterministic IDs, idempotent operations, change cursors, tombstones, conflict records and explicit conflict rules. Financial and signed clinical events are append-only.
- **Data protection:** patient data is sensitive. Encrypt local data and backups, restrict local file permissions, provide logout/auto-lock, audit access, and test restore. Assess applicable Indian privacy, medical-record retention and security obligations before commercial release.
- **Clock manipulation:** hardware binding and offline expiry are deterrents, not absolute anti-tamper guarantees. Provide a humane reactivation path.
- **Updates:** signed installer updates must preserve data and support rollback/backup. App updates must not silently run destructive migrations.
- **Performance:** test large patient lists, multi-year charts, and many high-resolution radiographs on representative low-spec clinic PCs.
- **Feature parity:** no release claim until every existing route/action and workflow has an offline acceptance test.

## 8. Implementation sequence

1. Complete route/component/action/SQL dependency matrix and test baseline.
2. Define canonical local schema and migration plan, with parity tests against existing Supabase semantics.
3. Introduce backend interfaces without changing PWA behavior.
4. Implement local auth, clinic setup, roles and audit.
5. Port each domain module incrementally (patients/appointments; chart/clinical; treatment; billing; inventory/lab; reports; RVG).
6. Add encrypted file storage, backup and restore.
7. Implement outbox, sync protocol, server endpoints and conflict review.
8. Implement signed trial/licence/extension engine and issuer tooling.
9. Add Electron shell, hardened IPC, Windows installer and signed auto-update strategy.
10. Run offline, sync, security, backup/restore, migration, performance and clean-machine installer acceptance tests.

## 9. Audit conclusion

The existing project provides a substantial UI and domain foundation, but it is **not currently an offline desktop application**. The major work is replacing cloud-bound authentication, database operations, storage and server-side logic with local equivalents while maintaining a carefully controlled optional sync path. The branch intentionally begins with this audit document only; no user data or production database is touched.


## 10. Automated static inventory checkpoint (2026-12-08)

The branch now contains a repeatable static scanner at `.github/scripts/audit-offline-dependencies.mjs`. The GitHub Actions run at https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48031400015 completed successfully and reported:

- 38 of 38 expected migration files found (sequence 0001–0038).
- 40 web source files scanned.
- 32 web source files contain one or more Supabase-related signals (imports, client factories, auth/database/RPC/storage calls, or environment-variable references).
- JSON and Markdown inventory uploaded as the `windows-offline-dependency-audit` workflow artifact.

**Interpretation:** these counts establish that the static scan ran and that the migration sequence is present. The signal count is not a count of unique database operations or a complete coverage metric. Regex-based extraction can miss dynamic calls, SQL syntax variants, generated code, indirect imports and behavior encoded in database permissions. It does not prove semantic equivalence, inspect a live database, or certify a Windows build.

The scanner deliberately does not connect to Supabase, read environment-variable values, or access patient data. Full manual review of all 38 SQL files and all detected source call sites remains a Phase 0 requirement.
