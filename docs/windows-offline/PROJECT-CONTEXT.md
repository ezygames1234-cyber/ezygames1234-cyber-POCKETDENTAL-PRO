# POCKETDENTAL PRO — Separate project context: Windows Offline Software

> This file is the durable project brief for future conversations and contributors. Treat this as a distinct workstream from the hosted PWA and Android wrapper.

## Project identity
- Product: POCKETDENTAL PRO — Standalone Windows Offline Edition.
- Repository: `ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO`.
- Dedicated branch: `feature/windows-offline-desktop`.
- Tracking draft PR: #12 — `https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/pull/12`.
- Project docs: `docs/windows-offline/`.
- Current phase: Phase 3 core workflow implementation in progress. Electron/Next.js desktop proof-of-concept and local SQLite services exist on the feature branch; the Windows runtime, full offline parity and installer remain unverified.

## User-approved requirements
1. One Windows computer per clinic for initial release.
2. Core application must work when the internet is unavailable, including patient records, appointments, FDI dental chart, clinical records, treatment plans, RVG/X-rays, billing, inventory, laboratory and reports.
3. Optional cloud synchronization resumes when internet returns.
4. 90-day trial.
5. Paid licences bound to a Windows device/hardware fingerprint.
6. Trial/licence state stored locally and protected against casual modification.
7. Trial extension can be activated offline using an issuer-signed, device-bound extension token.
8. Preserve existing POCKETDENTAL PRO features and clinical/financial data semantics.
9. Never delete or corrupt clinic data on trial/licence expiry. Keep activation, backup and data export paths available.
10. Keep this work on a separate unmerged branch. Do not merge PR #12 or any child PR without explicit user approval.
11. Do not alter the current PWA, Android app, production database or staging database as part of this workstream.
12. No Google authentication requirement; do not reintroduce Google login.

## Agreed technical direction (proposal to validate)
- Electron desktop shell with hardened renderer and explicit IPC allow-list.
- Reuse current Next.js/React UI and domain logic where practical.
- Local application service and SQLite data store; evaluate SQLCipher or equivalent encryption and Windows DPAPI key protection.
- Local files for radiographs, documents, exports and backups.
- Local authentication, roles, clinic bootstrap and audit.
- Explicit data adapters: existing Supabase adapter for PWA; local adapter for Windows.
- Durable transactional outbox and idempotent optional sync; conflict review for sensitive data.
- Signed licence claims; private signing key held outside repository and desktop binary; public verification key embedded in app.
- Windows installer `.exe`, signed update strategy and tested backup/restore.

These are architecture proposals, not completed implementation. Validate dependency compatibility, security and licensing behavior before final selection.

## Existing application facts discovered
- Web app is Next.js 15 / React 19 / TypeScript with Supabase JS and Supabase SSR.
- Web modules include dashboard, patients, appointments, clinical records, FDI chart/surfaces, chart sessions, treatment plans, billing, inventory, laboratory, reports, team, settings and RVG/radiograph workflows.
- Checked-in Supabase migrations in the audited feature branch: 0001–0038 (38 migration files).
- Key domain entities include practices, practice_members, branches, patients, appointments, clinical_notes, tooth_states, tooth_surface_items, tooth_surface_item_events, tooth_chart_sessions, treatment_plans, patient_radiographs, invoices, invoice_payments, inventory_items, inventory_suppliers, inventory_movements, lab_orders, lab_order_events, practice_invitations and audit_logs.
- Current RVG images use private Supabase Storage bucket `pocketdental-rvg`.
- Existing Postgres functions, triggers, constraints and RLS policies encode business/security rules; they must be mapped and reproduced locally, not bypassed.
- Android code is a separate Kotlin/Compose app and is not the source of truth for desktop feature parity.

## Working preferences and guardrails
- Automate repository workflows and grouped checks as much as possible; avoid asking the user to run repeated tiny shell commands.
- Provide meaningful status only, and clearly state what is verified versus planned.
- Prefer GitHub Actions for CI, tests and Windows artifact builds.
- Keep Windows workflows separate from PWA staging deployment and Android workflows.
- Draft PRs and feature branches are acceptable; no automatic merge, production deploy, live migration, licence issuance or public installer release without explicit user authorization.
- Do not claim access to the user's local Windows computer or physical device.
- Do not claim offline support, tests, green CI, deployment or installer creation unless the corresponding evidence exists.

## Source documents
- `docs/windows-offline/REPOSITORY-AND-DATABASE-AUDIT.md`
- `docs/windows-offline/ROUTE-DATA-DEPENDENCY-MATRIX.md`
- `docs/windows-offline/STATIC-INVENTORY-BASELINE.md`
- `docs/windows-offline/PATIENT-PARITY.md`
- `docs/windows-offline/CLINICAL-NOTE-PARITY.md`
- `docs/windows-offline/APPOINTMENT-PARITY.md`
- `docs/windows-offline/FDI-CHART-PARITY.md`
- `docs/windows-offline/SQL-SEMANTIC-REVIEW-0013-0024.md`
- `docs/windows-offline/SQL-SEMANTIC-REVIEW-0025-0038.md`
- `docs/windows-offline/SQL-SEMANTIC-REVIEW-0001-0012.md`
- `docs/windows-offline/SQL-SEMANTIC-REVIEW-0013-0038.md`
- `docs/windows-offline/WEB-WORKFLOW-SERVICE-MAP.md`
- `docs/windows-offline/OFFLINE-PARITY-ACCEPTANCE-MATRIX.md`
- `docs/windows-offline/WINDOWS-LOCAL-FIRST-ARCHITECTURE.md`
- `docs/windows-offline/SQLITE-SCHEMA-BLUEPRINT-DRAFT.md`
- `docs/windows-offline/SOURCE-CALLSITE-INVENTORY.md`
- `docs/windows-offline/ROADMAP.md`

## Resume instructions
When continuing this project:
1. Read this file and the roadmap first.
2. Fetch the latest `feature/windows-offline-desktop` branch and PR #12 status.
3. Continue Phase 0: exhaustive SQL schema/function/trigger/policy/storage audit and complete Supabase SDK call scan.
4. Produce the local schema and synchronization contract before implementing persistence.
5. Preserve the PWA and Android branches unchanged.
6. Update this context and roadmap as decisions or verified milestones change.


## Latest verified workflow checkpoint — 2026-12-08

- Static audit script: `.github/scripts/audit-offline-dependencies.mjs`.
- CI workflow: `.github/workflows/windows-offline-project-checks.yml`.
- Successful GitHub Actions push run: https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48031400015
- PR check run for the same head also completed successfully.
- Actual scan: 38 migration files found in sequence; 40 web source files scanned; 32 files contain Supabase-related signals.
- Artifact: `windows-offline-dependency-audit` (JSON + Markdown; 30-day retention).
- Scanner is read-only and static; no Supabase connection, clinic data, or patient data was accessed.
- The first scanner implementation failed its CI syntax check; the script was corrected and the latest push + PR workflow runs passed. Keep this history transparent; do not count the failed attempts as passes.
- CI currently validates the planning docs and produces a static inventory. It is not a desktop build, SQL behavior parity test, or Windows acceptance test.


## Phase 0 audit completion checkpoint — 2026-12-08

- First-pass manual semantic review now covers all checked-in migrations **0001–0038**. See both SQL semantic review documents.
- The SQL review records clinic/role authorization, constraints, transaction boundaries, immutable clinical/financial events, appointment overlap, invitations, dated chart sessions, RVG storage policies, chart-to-billing guards and security-definer boundaries.
- The web workflow service map documents current action/page dependencies and the target typed service/repository ports. It identifies important implementation hazards: direct browser Supabase sign-out, non-atomic audit inserts, race-prone prechecks and two-stage radiograph upload.
- Phase 0 is not considered fully passed until source mapping is expanded/verified, local architecture and schema are reviewed, and parity acceptance tests are defined. At the time of that historical checkpoint no offline application code existed. Subsequent commits added a Windows desktop proof-of-concept; no `.exe` installer has yet been built or verified.


## Latest workflow update — 2026-12-08

- Completed first-pass manual review of all 38 checked-in SQL migrations (0001–0038); details are in the two SQL semantic review documents.
- Added `WEB-WORKFLOW-SERVICE-MAP.md` to map web entry points to typed offline use cases/repository ports and document direct Supabase dependencies and transaction hazards.
- Added `OFFLINE-PARITY-ACCEPTANCE-MATRIX.md` with synthetic-only tests for security, clinic isolation, clinical history, billing, stock, laboratory, RVG, backup, sync and licensing.
- Added `WINDOWS-LOCAL-FIRST-ARCHITECTURE.md` proposing a hardened Electron shell, narrow IPC, SQLite adapter, private file vault, durable outbox, independent backup and signed offline licensing.
- Overall Phase 0 remains IN PROGRESS: source dependency mapping, architecture proof and schema/sync contract still need validation. No Windows executable or offline runtime exists yet.


## Automated source inventory checkpoint — 2026-12-08

- Successful expanded scanner run: https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48032805636
- Artifact: `windows-offline-dependency-audit`, including JSON and Markdown output (artifact ID 16155655192; expires 2027-01-07).
- Confirmed 38 contiguous SQL migrations, 40 web source files scanned and 32 files with Supabase-related signals.
- The scanner now captures literal table targets, RPC targets, private storage bucket names and exported functions/actions. Reviewed baseline: `SOURCE-CALLSITE-INVENTORY.md`.
- Static matching remains incomplete for dynamic/indirect queries and is not a substitute for full behavior review.


## Desktop shell POC checkpoint — 2026-12-08

- Added `desktop/` Electron proof-of-concept using pinned Electron 45.6.1.
- Security baseline: local renderer only, exact-origin navigation/IPC check, context isolation, sandbox, disabled Node integration, web security, restrictive CSP and one narrow preload API.
- Added Windows CI workflow `.github/workflows/windows-offline-desktop-poc.yml` to install Electron, run syntax checks, execute static security-contract tests and report runtime version.
- POC is not the offline product: no SQLite, encryption, authentication, patient workflows, RVG vault, backup, sync, licence or installer yet. Do not use real patient data.

## Verified Windows shell CI — 2026-12-08

- Successful Windows push workflow: https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48033252699
- Verified Electron runtime output: `v45.6.1`.
- JavaScript syntax checks and all static security-contract tests passed on `windows-latest`.
- The POC runs a local-file renderer and blocks network connections in its CSP. This does not yet prove the GUI was launched interactively or certify a packaged installer.
- Latest PR checks for the current documentation head were still running at this checkpoint.

## Encrypted SQLite + Windows key protection verified — 2026-12-08

- Successful Windows POC run: https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48034020513
- Verified native addon load under Electron 45.6.1.
- Verified encrypted SQLite create/write/read, wrong-key rejection, and no plaintext synthetic sentinel in database/WAL/SHM files.
- Verified Electron `safeStorage` DPAPI key wrapping on `win32`: generated key is recoverable under the same Windows user profile and database opens with it.
- All tests used synthetic fixtures only. This does not certify recovery from Windows profile loss, production encryption security, backup portability, clinical workflows or an installer.

## First local patient vertical slice implementation — 2026-12-08

- Added local migration `desktop/migrations/0001_local_foundation.sql` for practices, local users, memberships, patients, immutable audit logs and migration checksums.
- Added migration runner with SHA-256 checksum enforcement; changing an already-applied migration stops startup.
- Added first-run owner/clinic bootstrap, local username/password login using scrypt hashes, in-memory local session, and sign-out.
- Added patient register/list service; patient insert and audit event share one SQLite transaction.
- Added narrow preload IPC commands and a basic setup/login/patient UI. Renderer receives no SQL connection, key material or filesystem path.
- Windows CI is currently running against this first patient vertical slice. It has not yet been marked passed.
- This remains a limited synthetic POC. Full patient fields, edit/archive, robust persistent lockout, account recovery, backup, appointments, clinical chart, RVG and all remaining modules are not implemented.

## First patient vertical slice — Windows CI passed

- Successful Windows workflow: https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48034788904
- Node test runner: **16 passed, 0 failed**.
- Electron 45.6.1 native SQLite addon smoke test passed.
- Windows safeStorage/DPAPI + encrypted SQLite smoke test passed.
- Static security-contract checks passed.
- The first CI attempt exposed Windows EPERM cleanup errors because test database handles were closed after temp-folder removal. Cleanup ordering was corrected; the successful run verifies the corrected tests.
- This validates the synthetic local owner bootstrap/patient register-list vertical slice at service/test level. It does not certify full clinical parity, installer, backups, recovery or production security.

## Backup and recovery POC — Windows CI passed

- Successful workflow: https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48035300697
- Test runner: **18 passed, 0 failed**.
- Backup creates a WAL-checkpointed encrypted SQLite snapshot, AES-256-GCM/scrypt recovery-key envelope and SHA-256 manifest.
- Verification reopens a temporary copy, checks SQLite integrity and rejects wrong recovery passphrases and file tampering.
- UI can create and verify backups. It does not yet replace the active clinic database during restore.
- No patient data was used; all fixtures are synthetic.

## End-to-end Windows application POC passed — 2026-12-08

- Successful workflow: https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48036837205
- **24/24 Node tests passed**.
- Electron renderer smoke test passed: local UI loads, restricted preload bridge is available, and Node/process globals are absent from renderer.
- Full Electron main-process smoke test passed: encrypted DB startup, clinic/owner bootstrap, patient registration through real IPC, patient list, app shutdown, and post-shutdown database readback/audit verification.
- Native SQLite addon, Windows DPAPI safeStorage and encrypted database smoke tests passed.
- Portable backup restore service, recovery-key rewrap and atomic clinic-data directory swap are covered by component tests. The active restore button/confirmation/restart orchestration has not yet been exercised end-to-end.
- All records were synthetic. This is still a limited POC, not the full clinic app, signed installer or production security certification.

## Patient registration parity expansion — Windows CI passed

- Added local migration `0002_patient_registration_parity.sql`: DOB, gender, address, emergency contact, phone relationship, medical alerts, WhatsApp opt-out, branch linkage, archived timestamp and normalized-name duplicate key.
- Clinic bootstrap creates a Main Branch. Patient registration validates an active branch within the same clinic.
- Registration role allow-list matches the existing web action: owner, admin, dentist, assistant, receptionist.
- Duplicate safeguard blocks same clinic + normalized name + normalized phone while allowing family members with different names to share a phone.
- Successful Windows workflow: https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48037784649
- **26/26 Node tests passed**; Electron renderer and actual main-process clinic/patient IPC smoke tests passed; encrypted SQLite and Windows DPAPI tests passed.
- Reviewed field mapping: `docs/windows-offline/PATIENT-PARITY.md`.
- Patient edit/archive/search/import-export, branch management and full patient detail remain unfinished.

## Clinical notes vertical slice implementation — 2026-12-08

- Added migration `0003_append_only_clinical_notes.sql`.
- Added local clinical-note service, clinic/role-scoped reads and writes, 5,000-character field validation and unsigned-note creation.
- Note insert and audit event are transactional. SQLite triggers block update/delete to preserve append-only history.
- Added patient detail UI with demographics/alerts, Open record action and clinical note form/history.
- Added narrow main-process IPC and preload methods; renderer never receives the database connection or key.
- Added clinical note unit tests and expanded the real Electron main-process smoke test to add/list a note and verify persistence after shutdown.
- Windows CI for this clinical note increment is currently pending; do not mark it passed until the run completes.
- Review map: `docs/windows-offline/CLINICAL-NOTE-PARITY.md`.

## Clinical note vertical slice — Windows CI passed

- Successful workflow: https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48038612010
- **28/28 Node tests passed**.
- Electron renderer smoke passed with patient detail and clinical-note controls present.
- Actual Electron main-process test bootstrapped clinic/owner, registered a synthetic patient, added and listed an unsigned clinical note through real preload IPC, shut down and verified patient, note and audit rows after reopening encrypted SQLite.
- Append-only update/delete guards and note role/field validation tests passed.
- Windows DPAPI, encrypted SQLite and backup tests passed.
- User sign-out now clears any open patient detail view before another local account can sign in.

## Appointment vertical slice implementation — 2026-12-08

- Added local migration `0004_appointments.sql` with clinic-scoped patient/branch/dentist references, status constraints, idempotency key and overlap triggers.
- Added appointment service: India timezone parsing, supported durations, role checks, patient/branch/dentist validation, dentist overlap guard, idempotent booking, schedule listing and status updates.
- Added read-only schedule access for non-manager clinic roles; booking and status updates restricted to owner/admin/dentist/receptionist.
- Added appointment UI and allow-listed IPC commands.
- Added unit tests for idempotency, overlapping dentist bookings, back-to-back appointments, cancellation slot release, validation and accountant read-only permissions.
- Expanded Electron main-process smoke test to create an appointment, replay the same submission key, update status and verify persistence/audit.
- Windows CI for migration 0004 and appointment UI is pending.
- Review map: `docs/windows-offline/APPOINTMENT-PARITY.md`.

## Appointment vertical slice — Windows CI passed

- Successful Windows workflow: https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48040411039
- **32/32 Node tests passed**.
- Appointment tests verified clinic-scoped booking, idempotent submission, India timezone parsing, supported durations, role permissions, dentist overlap rejection, back-to-back appointments, cancellation slot release and audit events.
- Actual Electron main-process smoke test now creates a clinic, patient, clinical note and appointment through the real preload IPC; replays the appointment submission key, updates status and verifies all records/audit events after shutdown/reopen.
- Renderer smoke, encrypted SQLite native addon and Windows DPAPI tests passed.
- The first appointment E2E attempt exposed a missing AppointmentService initialization in main startup and a test harness exit-code issue; both were fixed before this passing run.

## Manual SQL audit progress

- Migrations **0013–0024** have now been read and documented in `SQL-SEMANTIC-REVIEW-0013-0024.md`.
- Reviewed branch/practice/appointment read grants, lab transition verification, dentist overlap exclusion, appointment idempotency, secure verified-email staff invitations, FDI surface item code sets/roles/lifecycle, and chart-to-treatment/invoice source links.
- Remaining manual SQL review: migrations **0025–0038**, especially dated chart sessions/signatures, radiograph/RVG storage authorization, lifecycle/security-definer hardening and later laboratory changes.

## Complete SQL migration semantic review — 2026-12-08

- All checked-in migrations **0001–0038** have now been manually reviewed and recorded across the three SQL semantic review documents.
- Migrations 0025–0038 review covers private RVG bucket/storage authorization, radiograph retention, append-only FDI surface event history, dated OPEN/SIGNED chart sessions, copy-forward and signing RPCs, session-bound RVG immutability, treatment/invoice chart-source guards, invoice initial-balance rules, membership read grants, narrow SECURITY DEFINER trigger guards and multi-work-type laboratory orders.
- Phase 0 migration review is complete for the checked-in SQL files. Remaining Phase 0 work: source-level call-site coverage, service behavior matrix, and conversion of all DB invariants into local parity tests.

## FDI chart vertical slice implementation — 2026-12-08

- Added migration `0005_fdi_chart_sessions_and_history.sql`: dated OPEN/SIGNED sessions, surface items, append-only event snapshots, same-patient session references and lifecycle/signature triggers.
- Added FDI service for adult/primary tooth code validation, surface anatomy, finding codes, lifecycle transitions, copy-forward and session signing.
- Added main-process/preload IPC for chart sessions and findings.
- Added patient detail chart UI: examination selector, create/copy-forward, tooth/surface/finding/lifecycle editor, finding list and sign/freeze.
- Added tests for FDI validation, lifecycle, immutable event history, signing, copy-forward and assistant read-only role.
- Expanded actual Electron main-process smoke test to create a chart, save a finding, sign the source session, copy it forward and verify persisted events after shutdown.
- Windows CI for this chart increment is pending.
- Review map: `docs/windows-offline/FDI-CHART-PARITY.md`.


## Current implementation checkpoint — 2026-12-08 (supersedes earlier initial-audit status)

- Windows desktop branch contains an Electron shell that stages and loads the actual Next.js web build at a dedicated `/desktop` route. It is not the Android/Kotlin application. The `/desktop` route is currently a local-first pilot workspace; the existing full web routes still rely on Supabase and have not all been adapted to local storage.
- Local services/UI are present for owner bootstrap/login, patient register/search/edit/archive, appointments, clinical notes, FDI chart sessions/surfaces, RVG vault, treatment plans, invoices/payments, laboratory orders, inventory, dashboard reports, team, clinic/branch settings, encrypted patient demographics transfer and encrypted clinic backup/restore.
- Appointment work now includes rescheduling with dentist conflict validation and a per-appointment audit timeline. Static syntax and UI/IPC contract checks passed for the latest changes; runtime tests are pending.
- GitHub Actions PR jobs are currently failing before any steps are created (`steps: null`, no job logs). Do not infer a source-code test failure or success from these runs.
- No Windows `.exe` installer has been produced or verified. Full offline parity, scheduled backup automation, cloud sync, licensing/trial, signed updates and final security review remain outstanding.
- PR #12 remains draft/open/unmerged. PWA, Android and production/staging databases have not been modified by this workstream.
