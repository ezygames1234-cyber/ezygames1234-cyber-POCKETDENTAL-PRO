# POCKETDENTAL PRO — Windows offline desktop workstream

This branch is building a standalone Windows edition from the **actual Next.js web application**, hosted locally by Electron. It is not an Android APK and is not a browser shortcut. The desktop build stages the Next.js standalone server and static assets, then opens the local /desktop workspace inside the Electron shell.

The implementation is a growing local-first pilot, **not yet a complete offline replacement of every hosted web workflow**. The local /desktop route is the currently integrated offline workspace; other web routes that still depend on Supabase have not all been migrated to local SQLite.

## Current desktop foundation

- Electron 45.6.1, electron-builder 26.0.12 and an NSIS x64 installer target are configured.
- Conditional Next.js standalone output is enabled only for the desktop build; the existing Cloudflare/PWA build configuration is preserved.
- Electron uses context isolation, sandboxing, a restrictive preload bridge, sender-origin checks and a loopback-only local Next.js server.
- Encrypted SQLite uses the configured ChaCha20/sqleet cipher. The random database key is protected through Electron safeStorage/Windows DPAPI; there is no plaintext-key fallback.
- The local Windows edition uses its own username/password authentication. Google and hosted OAuth are not required.
- Local login lockouts persist in encrypted SQLite; a local session expires after 30 minutes of inactivity.
- Clinic settings and branch management are local, role-gated and audited.

## Local workflows integrated into /desktop

- First-owner clinic setup, local sign-in and sign-out.
- Patient registration, search, editing, archival, branch assignment and encrypted demographic import/export.
- Clinical notes and dated FDI chart sessions, surface findings, lifecycle state, signing and copy-forward.
- Appointment booking, rescheduling, status history, date/status/branch/search filters and month calendar.
- Encrypted RVG image vault with FDI association and preview.
- Treatment plans and estimates, local invoices, issue/payment recording, laboratory orders and inventory stock movements.
- Local dashboard/report summaries, team account administration, encrypted backup/verification/restore.

These modules have service, IPC, migration and/or static contract tests in the repository. The integrated Electron acceptance run on 14 December 2026 exercised the real preload/IPC path for clinic setup, patients, clinical notes, dated chart sessions and signing, appointments, RVG import/retrieval/cancellation, CSV report export, team administration and clinic/branch settings using synthetic data. The same workflow completed the automatic checks, web build and Windows installer packaging. This verifies the tested paths only; it does not establish full module parity or physical-device acceptance.

## Current limitations and release gates

- Not every hosted POCKETDENTAL PRO web route has been ported to the local SQLite adapter; full offline parity is not complete.
- Cloud sync/outbox, conflict resolution, signed 90-day trial/licensing, device binding and offline extension tokens are not implemented.
- Bulk patient transfer between branches, branch opening hours and branch-level operational settings are not implemented.
- Recovery after loss of the Windows user profile/device key is not fully designed; real patient data must not be entered.
- The NSIS x64 installer was built and uploaded as a CI artifact by workflow run [49232238950](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/49232238950). It is a build artifact, not a signed production release or a user-accepted installation on a clean Windows device.
- Code signing and production release packaging are not configured.
- Do not use real patient data until Windows runtime, backup/restore, security, migration and clinical acceptance tests pass.

## Run and build on Windows

From this directory:

```powershell
npm install
npm run check
npm test
npm start
npm run build:win
```

The first install/build needs internet access to obtain dependencies. The intended installed application runs the staged Next.js web runtime locally. The build command runs checks, tests, stages the real web application and invokes electron-builder for an NSIS x64 installer.

## Validation status

At branch commit `6567d8ad16af0279689f4e66488a8d2127f4c88e`, all three applicable GitHub Actions workflows completed successfully on 14 December 2026: [Windows Offline Project Checks — 49232239018](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/49232239018), [Windows Installer Build — 49232238950](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/49232238950), and [Web CI — 49232239041](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/49232239041). The installer job explicitly passed the integrated Electron clinic/CSV acceptance step, automatic checks, web build, installer packaging and artifact upload. Web CI passed dependency installation, report-only security audit, typecheck, Next.js build and Cloudflare OpenNext build. These are CI results using synthetic data; manual testing on a clean Windows device, full offline parity, real-world backup/restore acceptance and clinical sign-off remain release gates.

Keep PR #12 draft and unmerged. Do not merge, publish, deploy or alter PWA/Android/production resources without explicit approval.

## Verified CI checkpoint

Windows workflow [48034788904](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48034788904) passed: 16 Node tests, Electron SQLite native addon smoke test, Windows safeStorage/DPAPI smoke test, and security-contract checks. All test records are synthetic. This is not a packaged app or clinical-feature release.

## Backup POC

- Creates a consistent SQLite snapshot after a WAL checkpoint.
- Stores the encrypted clinic database and a recovery-key envelope encrypted with a user-supplied passphrase (AES-256-GCM with scrypt).
- Writes a manifest with SHA-256 checksums and schema/app versions.
- Verifies the backup by checking file hashes, decrypting the recovery key, opening a temporary copy and running SQLite integrity check.
- The UI can create and verify backups and offers an explicit restore-and-restart flow. Restore first creates a safety backup, verifies the selected backup, rewraps its database key for the current Windows profile, then swaps the clinic-data directory while retaining the previous directory. Component tests cover the portable restore and directory swap; the full UI restore flow still needs an end-to-end test.
- Backup/recovery tests use synthetic clinic and patient fixtures only.

## Backup and recovery POC — Windows CI passed

- Successful workflow: https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48035300697
- Test runner: **18 passed, 0 failed**.
- Backup creates a WAL-checkpointed encrypted SQLite snapshot, AES-256-GCM/scrypt recovery-key envelope and SHA-256 manifest.
- Verification reopens a temporary copy, checks SQLite integrity and rejects wrong recovery passphrases and file tampering.
- UI can create, verify and restore backups. Restore first creates a safety backup, verifies the selected backup, rewraps its key for the current Windows profile, swaps the clinic-data directory and restarts the application. The full UI restore flow still needs a successful end-to-end Windows test.
- No patient data was used; all fixtures are synthetic.

## End-to-end POC validation

Windows CI [48036837205](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48036837205) passed 24/24 Node tests and exercised the actual Electron main process and renderer. The test bootstrapped a synthetic clinic/owner, registered a synthetic patient via the real preload IPC, listed the patient, shut down the app, reopened the encrypted database and verified the patient plus audit event persisted. Renderer security, SQLite and DPAPI smoke tests also passed.

## Latest Windows CI

[Run 48037784649](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48037784649) passed **26/26 Node tests**. The actual Electron renderer and main process booted, created a synthetic clinic and owner, registered/listed a synthetic patient through IPC, shut down, and verified persisted patient/audit data after reopening the encrypted database. DPAPI, SQLite and backup tests also passed.

## Clinical notes POC

- Patient record detail view with demographic/contact fields and medical alerts.
- Add/list unsigned clinical notes with subjective, objective, assessment, plan and prescription-summary fields.
- Notes are append-only; SQLite rejects update/delete. Note + audit event is one transaction.
- Latest Windows CI [48038612010](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48038612010) passed 28/28 tests and an actual Electron IPC end-to-end test for patient and note persistence.

## Appointments POC

- Local booking and schedule with patient, branch, optional dentist, India-local date/time, duration and reason.
- Idempotent booking submission, dentist overlap protection, back-to-back allowance and status updates.
- Read-only schedule for other active clinic roles; booking/status controls are restricted to owner/admin/dentist/receptionist.
- Latest Windows CI [48040411039](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48040411039) passed 32/32 tests and the actual Electron main-process smoke test for patient, note and appointment persistence.


## Windows web-app build environment

The desktop build environment now includes:

- Electron 45.6.1 for the Windows desktop host.
- electron-builder 26.0.12 and an NSIS x64 installer configuration.
- A conditional Next.js standalone output mode. It is enabled only when `POCKETDENTAL_DESKTOP_BUILD=1`, so the Cloudflare/PWA build keeps its existing output mode.
- `npm run build:web` from `desktop/` installs the web dependencies, builds the real `web/` Next.js application in standalone mode, and stages the server, static assets and public assets under `desktop/build/web/`.
- Windows workflow `POCKETDENTAL PRO Windows Standalone Web Bundle` checks the desktop tests, builds the standalone web bundle and uploads a short-lived CI artifact.

### Prepare the build environment on Windows

From the repository root:

```powershell
cd desktop
npm install
npm run check
npm test
npm run build:web
```

The first run requires internet access to install dependencies. The staged standalone bundle is a build input, not yet a complete offline Windows application. Electron has not yet been switched from the existing POC renderer to the packaged Next.js server; Supabase-backed features have not yet been replaced by offline-compatible local services. Do not distribute an installer or enter real patient data at this stage.


## Electron host integration (in progress)

- Electron now detects the staged Next.js standalone bundle and starts it as a loopback-only local child process on an available 127.0.0.1 port.
- When the bundle is present, the desktop window loads the real POCKETDENTAL PRO web application instead of the separate renderer POC.
- Navigation and IPC sender checks are restricted to the selected local origin; external windows remain denied.
- The local server is stopped when Electron exits. A packaged application refuses to silently fall back to the demo renderer if its web bundle is missing.
- Unit coverage checks development/packaged bundle paths, loopback port allocation and missing-bundle handling.
- This is a web-shell integration milestone only. The existing web screens still use their current Supabase-backed data layer; local SQLite parity, offline authentication and offline sync are not yet connected to those screens.

### Windows installer command (not yet release-approved)

After the standalone web bundle has been built and the Electron host validated:

```powershell
npm run build:win
```

This command runs desktop checks and tests, builds/stages the web app, then invokes electron-builder for a Windows x64 NSIS installer. It must not be treated as a distributable release until the full local data adapter, offline acceptance, backup/restore, licensing, security and on-device tests pass.

## Current desktop integration checkpoint — 8 December 2026

The Electron web shell now opens the dedicated `/desktop` local workspace. This is a separate Windows-only route; the normal Supabase-backed PWA route is not changed.

Implemented local workflow surfaces in the desktop workspace:
- First local clinic owner setup and username/password sign-in; no Google authentication.
- Patient registration, list and patient-detail view backed by the encrypted local SQLite database.
- Append-only unsigned clinical notes with local audit records.
- Adult and primary FDI examination creation, anatomically filtered surface selection, finding entry, signing/locking and copy-forward into a new open examination.
- Local appointment booking and schedule, India-local date/time validation, optional dentist assignment, overlap protection and status updates.

The UI uses the existing main-process IPC services through the narrow preload bridge. It does not call Supabase for these pilot workflows. The FDI chart service validates FDI codes and anatomy; the appointment service validates booking roles, clinic scope, idempotency and dentist overlaps.

Still not implemented or verified: complete team/settings parity, full offline conversion of every existing web screen, cloud sync, 90-day trial/licensing, installer execution and code signing. Inventory and management-reporting pilots have since been added, but their Windows runtime tests remain pending. Do not enter real patient data or distribute this build.

PR #12 remains draft and unmerged. The branch continues to receive incremental Windows-only workflow commits.

Latest Windows workflow attempts [48064586732](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48064586732), [48064586711](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48064586711) and [48064586862](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48064586862) failed within seconds with no job steps or retrievable logs. GitHub reports no status checks for the commit. The source files pass the syntax checks performed during this work, but the Windows test suite and standalone build remain unverified. A successful Windows build and installer are still outstanding.

### Encrypted RVG image vault — implementation added, Windows test pending

- Added local `patient_radiographs` schema with clinic/patient scoping, immutable records and audit events.
- JPEG, PNG and WebP images are validated by file signature and limited to 20 MB.
- Image bytes are encrypted with AES-256-GCM using a key derived from the clinic database key (HKDF-SHA-256), then stored as BLOBs inside the encrypted SQLite database. This keeps image data included in the existing encrypted database backup/restore path.
- The desktop IPC opens a native file picker; the renderer cannot supply arbitrary local filesystem paths.
- Patient record UI can import an RVG image, associate an optional FDI tooth, list images and decrypt/view a selected image. Read/write access is limited to the local clinical roles.
- Unit tests cover encryption, patient scoping, unsupported formats, FDI validation, size limits and authenticated-decryption failure. These tests have been added but the latest Windows workflow has not yet reported test execution.

### Local treatment plans and estimates — implementation added, Windows test pending

- Added patient-scoped treatment plan and line-item tables, INR paise-based pricing and audit events.
- Local service validates procedure names, FDI tooth references, quantity, per-item fees and plan totals.
- Draft → Active → Completed or Cancelled transitions are enforced by both service logic and a database trigger. Treatment plan items and plan records cannot be deleted.
- The desktop patient view can create a draft estimate with a procedure, optional FDI tooth, quantity and unit fee, then activate, complete or cancel it.
- Treatment-plan estimates are connected to the local billing and payment ledger. GST statutory invoicing and payment gateway processing are not implemented.
- Unit tests cover totals, item counts, lifecycle transitions and database retention guards. The Windows Installer Build workflow's automatic checks passed at commit `6567d8ad`; this does not replace clinic-level acceptance of statutory invoicing or payment workflows.


### Local billing and laboratory workflows — implementation added; CI validation passed, workflow parity still open

- Billing creates local draft invoices from active/completed treatment plans, issues invoices, records partial/full payments in INR paise and calculates balances. Overpayments are blocked and payment history is append-only. GST statutory invoicing and payment gateway integration are not implemented.
- Laboratory orders support work type, material, shade, FDI tooth, lab and technician details, due date, fee, instructions and optional treatment-plan association.
- Lab order lifecycle supports draft, sent to lab, in progress, ready, delivered and cancellation transitions. Status events and audit records are retained; database triggers prevent deletion or rewriting of order history.
- The /desktop patient workspace now loads and displays local invoices and lab orders and exposes role-gated creation/status controls.
- Synthetic unit tests and static UI contract tests have been added. Source syntax has been checked, but actual SQLite migration execution, test execution, TSX compilation and Windows packaging remain pending.


### Local inventory and laboratory material consumption — implementation added, Windows test pending

- Migration `0011_local_inventory.sql` adds clinic-scoped stock items and an append-only movement ledger inside the encrypted SQLite database.
- Stock-in, stock-out and downward adjustments update on-hand quantities atomically. Database triggers reject negative stock and mismatched movement deltas; movement history cannot be edited or deleted.
- Reorder thresholds expose a low-stock indicator in the local desktop workspace. Quantities are stored as thousandths of the selected unit (PCS, G, KG, ML, L or PACK).
- Laboratory material consumption is linked to a patient and active lab order. A unique database index prevents duplicate consumption of the same inventory item against the same lab order.
- The desktop UI exposes item creation, stock movements and lab-order consumption. Supplier purchasing, batch/expiry tracking, stock valuation and vendor integration are not implemented.
- Synthetic service tests and static IPC/UI contract tests have been added. They have not yet run in a Windows environment; SQL migration execution, TSX compilation and installer build remain unverified.


### Offline dashboard and reports — implementation added, execution pending

- The desktop dashboard aggregates active/new patients, appointments by status, treatment-plan totals and statuses, laboratory orders and fees, invoices issued, collections by date, current outstanding balances, and inventory reorder alerts.
- Reports are scoped to the signed-in clinic and computed from the encrypted local SQLite database. Owner, admin, dentist and accountant roles can view them; assistant and receptionist roles are denied access to financial/clinical reporting.
- Date filters accept a maximum 367-day inclusive reporting window. Outstanding balances intentionally include all currently issued or partially paid invoices, regardless of the selected date range; billed and collected figures use the selected range.
- These are management summaries, not GST statutory reports, tax returns or audited financial statements. CSV/PDF export is not included yet.
- Synthetic report-service tests and UI/IPC contract assertions have been added. They have not yet been executed in Windows CI; TypeScript compilation, SQL execution, full test suite and installer build remain unverified.


### Local team management — implementation added, execution pending

- Owner and administrator accounts can create local staff accounts for dentist, receptionist, assistant and accountant roles. Only the owner can grant administrator access.
- Staff credentials are salted and hashed with scrypt and stored in the encrypted local database. Owners/admins can change eligible staff roles, deactivate/reactivate staff and reset staff passwords.
- Administrators cannot grant admin privileges, manage another administrator, or change their own role/password through the staff controls. The owner membership is protected by database triggers from role changes, deactivation or deletion.
- Every team creation, role change, access toggle and password reset is recorded in the immutable audit log. No Google or internet authentication is used for these local accounts.
- Synthetic tests and static IPC/UI contract checks have been added. Windows runtime, migration execution and full TSX build are still pending.


### Encrypted backup and recovery controls — UI integration added, Windows test pending

- The local workspace exposes encrypted backup creation and backup verification to clinic owners and administrators. Restore is owner-only and requires the recovery passphrase.
- Restore verifies the backup, prompts through a native confirmation dialog, creates a safety backup of the current clinic, preserves the previous data directory and restarts into the restored clinic.
- The recovery passphrase is never stored by the renderer. Keep it separately; without it, a portable backup cannot be recovered.
- Existing synthetic backup-service tests cover encryption, recovery, integrity verification, wrong passphrases and restore safety. Current schema expectations have been advanced to migration 0012. Windows execution remains pending.


## Local clinic settings and branch management — implementation added, Windows test pending

- Added migration 0013 for clinic address, phone, email, timezone and currency. Defaults are Asia/Kolkata and INR.
- Added owner-controlled clinic identity/contact settings and owner/admin branch creation, rename, deactivate and reactivate operations in the Windows local workspace.
- Branch names are unique within a clinic (case-insensitive); branches are retained rather than deleted. At least one active branch must remain.
- Branch deactivation is blocked while active patients or scheduled/arrived/in-treatment appointments still reference it. This avoids leaving active clinic workflows attached to a disabled branch.
- Clinic and branch changes are written to the immutable local audit log. All operations are scoped to the signed-in practice.
- Added service tests for clinic settings, duplicate branch prevention, role restrictions, audit entries and last-active-branch protection. Windows runtime execution and TypeScript compilation are still pending.


## Local patient register parity — implementation added, Windows runtime test pending

- Patient register now supports local search by patient name, POCKETDENTAL patient code or mobile number, with clinic scope and branch filtering support in the service.
- Patient demographics can be edited locally: name, mobile, date of birth, gender, address, emergency contact, phone relationship, medical alerts, WhatsApp opt-out and branch assignment.
- Owner/admin can view archived records and archive patients. Archiving is blocked while scheduled, arrived or in-treatment appointments remain active.
- Archiving sets the patient inactive and records an archive timestamp; it does not delete patient data or linked clinical, chart, RVG, treatment, billing, laboratory or audit history. The database now rejects direct patient deletion.
- Patient edits and archives create immutable audit events. Duplicate name/mobile pairs and inactive or cross-clinic branch assignments are rejected.
- Added migration 0014 and service/integration tests for search, edits, duplicate validation, active-appointment protection, archival visibility and retained history.
- Windows execution, the complete Node test suite and TypeScript compilation remain pending. Do not use this milestone with real patient data until those checks pass.


### Encrypted patient transfer — implementation added, Windows runtime test pending

- Owner/admin can export active patient demographics to a .pdp file through the native Windows save dialog, or import one through the native file picker.
- The transfer envelope uses scrypt-derived key material and AES-256-GCM authenticated encryption. The 12–128 character passphrase is held only for the operation and is never saved in the database or export file.
- Export includes patient demographics, contact/medical-alert fields, WhatsApp opt-out and branch name. Import maps branch names to active local branches (falling back to the clinic's first active branch) and assigns new local patient IDs/codes.
- Import is transactional: if a record is invalid or duplicates an existing patient, the entire import is rolled back. Import/export actions are owner/admin only and audited.
- The patient transfer file is limited to 25 MB and 5,000 patients. It transfers demographics only, not linked clinical notes, FDI charts, radiographs, treatment plans, invoices, laboratory orders or audit history. Use the encrypted full-clinic backup for complete clinic migration.
- Added encrypted transfer service tests for successful transfer, wrong passphrase, invalid/oversized files, atomic duplicate rejection and role restrictions. Windows runtime execution remains pending.


### Appointment rescheduling — implementation added, Windows runtime test pending

- Scheduled local appointments can be rescheduled to a new India-local date/time, duration, branch and active dentist, with the visit reason editable.
- The service revalidates clinic/patient/branch/dentist scope, supported durations, future time and dentist overlap inside a database transaction. It rejects attempts to reschedule appointments that have already arrived, entered treatment, completed, been cancelled or marked no-show.
- Rescheduling updates the existing appointment (no duplicate booking) and writes an immutable audit event containing the new schedule details. A concurrent status change is detected and prevents a stale reschedule from being reported as successful.
- Added desktop UI controls, IPC bridge typing and service tests for successful rescheduling, conflict rejection, status restrictions and audit history. Windows runtime execution remains pending.


- The appointment list also exposes its local audit timeline (created, status changes and reschedules), showing the actor and event details. The history is read from clinic-scoped immutable audit records; no event can be edited from the desktop UI.


- The Windows appointment schedule supports inclusive India-local date filtering, status and branch filters, plus search by patient name/code/mobile, dentist or visit reason. Quick date windows cover Today, This week, This month and All dates; schedule entries are grouped by local calendar day.
- Appointment calendar includes a navigable month grid with daily visit counts/previews and date selection, alongside Today/Week/Month/All date windows, date/status/branch filters and patient/dentist/reason search. Selecting a calendar day opens its appointment list. A full drag-and-drop week planner is not implemented.


## Offline sync queue foundation — not cloud sync

- Added migration 0016 and a clinic-scoped durable outbox inside encrypted SQLite.
- Events use idempotency keys and immutable payload hashes; claim batches use per-event expiring leases.
- Temporary failures can be retried, stale leases can be reclaimed after restart, and conflicts are retained for manual reconciliation.
- Owner/admin service access and bounded payload/receipt sizes are enforced.
- Synthetic tests cover queue idempotency, retries, lease recovery, stale worker rejection, conflict retention and immutable history.
- **No remote transport is connected yet.** Existing domain writes are not yet enqueued, and no Supabase/API sync worker, device registration or conflict UI exists. Do not display or assume that records are cloud-synced.
- The complete Windows SQLite test suite remains pending runner allocation.
