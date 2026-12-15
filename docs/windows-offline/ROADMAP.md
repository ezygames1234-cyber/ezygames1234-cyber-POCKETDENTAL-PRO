# POCKETDENTAL PRO — Standalone Windows Offline Edition Roadmap

**Project branch:** `feature/windows-offline-desktop`
**Tracking PR:** #12 (draft, unmerged)
**Product model:** one Windows computer per clinic; offline-first; optional cloud sync when internet returns.
**Non-negotiable:** preserve the existing POCKETDENTAL PRO workflows and data semantics; never risk clinic data to enforce a licence.

## Product definition

A standalone Windows desktop product installed with a signed `.exe` installer. It must start, authenticate local clinic users, and perform core clinical and administrative work with the network physically disconnected. Data is stored locally. Cloud sync is optional and resumes safely after connectivity returns.

The web/PWA product remains a separate online deployment using its existing Supabase backend. Android remains untouched. Shared UI and domain logic may be reused through explicit adapters, but Windows must not depend on a hosted website for core operation.

## Agreed decisions

- One Windows computer per clinic for the first release.
- Offline operation is the default; no internet required for normal daily use.
- Optional cloud synchronisation when connectivity returns.
- 90-day trial per installation/device, with trial start and tamper-aware local state.
- Paid licences bound to a device fingerprint.
- Licence/trial state stored locally and protected with Windows DPAPI and digital signatures.
- Offline trial extensions use issuer-signed, device-bound extension tokens.
- Licence expiry never deletes or corrupts patient data; backup/export and activation remain available.
- Separate Git branch and draft PR; no merge without explicit user approval.
- No Google authentication. Existing PWA email/password behavior remains unchanged.

## Roadmap and completion gates

### Phase 0 — Repository, data and behavior audit (baseline documented; remaining verification in progress)
**Deliverables**
- Repository/architecture audit.
- Route/action/data dependency matrix.
- Complete migration inventory (all 38 checked-in migrations).
- SQL behavior catalogue: tables, columns, indexes, constraints, RLS policies, triggers, functions, storage policies.
- End-to-end workflow inventory and baseline screenshots/tests where available.

**Exit gate**
- Every route, server action, Supabase SDK call, SQL object and cloud storage operation has an owner, local replacement and acceptance test.
- Staging schema-only comparison is documented; no patient data is copied.

### Phase 1 — Local-first architecture and parity contract
**Deliverables**
- Typed domain/service interfaces separating UI from Supabase.
- Windows local adapter and unchanged Supabase web adapter.
- Canonical local schema, migrations and stable IDs.
- Mapping specification from Supabase entities to local tables.
- Rules for timestamps, money/currency, audit events, deleted records, signed exams and immutable financial events.

**Exit gate**
- PWA build/typecheck unchanged.
- Contract tests pass for both adapters.
- No UI code directly depends on Electron or local database APIs.

### Phase 2 — Windows desktop foundation
**Deliverables**
- Hardened Electron shell (context isolation, sandbox, no renderer Node integration, strict IPC allow-list, navigation/content security policy).
- Local service process and SQLite persistence.
- Encrypted database strategy and DPAPI-protected key material.
- Local clinic bootstrap, local user accounts, roles, session lock and audit.
- Local data directory, file permissions and diagnostics.

**Exit gate**
- Clean Windows installation launches without network.
- Local owner setup/login, logout, lock and recovery work.
- Security review of IPC and local secrets completed.

### Phase 3 — Core clinical workflows
Implement in dependency order:
1. Clinic/branch settings and patient registration/search.
2. Appointments and scheduling rules.
3. Clinical notes and records.
4. FDI chart, tooth surfaces, dated examinations, sign/lock and lifecycle/event history.
5. Treatment plans and chart handoff.
6. Radiograph/RVG import, local file store, tagging, comparison and backup.
7. Billing, invoices, payments and chart-to-invoice validation.
8. Inventory and stock movements.
9. Laboratory orders, multiple work types, transitions and event history.
10. Reports, exports and bundled PDF help.
11. Team roles/local staff management.

**Exit gate**
- Every listed workflow passes acceptance tests with Wi-Fi disabled.
- Domain parity tests cover database constraints, trigger behavior, authorization and audit events.
- Existing sample/demo data can be imported without loss.
- No production data used in test fixtures.

### Phase 4 — Local backup and recovery
**Deliverables**
- Scheduled/manual backups of database and RVG/document files.
- Consistent snapshot/transaction handling.
- Backup encryption and integrity manifest.
- Restore wizard and pre-restore backup.
- Export tools for clinic data.

**Exit gate**
- Full restore to a clean Windows machine reproduces patients, charts, billing, inventory, lab history and attachments.
- Power-loss/interrupted-write tests pass.

### Phase 5 — Optional cloud sync
**Deliverables**
- Durable local outbox committed in the same transaction as each local write.
- Device registration and scoped sync authorization.
- Idempotent upload/download protocol, stable event IDs, cursors, retry/backoff and attachment hash verification.
- Tombstone/deletion protocol and conflict inbox.
- Safe conflict policy: append-only clinical/signature/financial history; never silently overwrite.
- User-visible sync status, pause/resume and error recovery.

**Exit gate**
- Offline edits sync after reconnection without duplication or loss.
- Repeated retries, app restarts and interrupted transfers are safe.
- Conflict scenarios are explainable and resolvable.
- Cloud sync is not represented as a substitute for backups.

### Phase 6 — Trial, licence and extension system
**Deliverables**
- Device fingerprint and installation identity with hardware replacement/re-activation policy.
- 90-day first-run trial record with signed claims and rollback/tamper indicators.
- Paid licence types/expiry/lifetime claim support.
- Offline device-bound signed extension tokens with unique token IDs.
- Private key held outside the distributed app/repository; app contains verification public key only.
- DPAPI-protected local licence state and audited activation UI.
- Graceful expiry policy preserving all clinic data.

**Exit gate**
- Valid, invalid, expired, wrong-device, replayed and altered licence tests pass.
- Clock rollback and hardware-change cases have documented behavior.
- Trial cannot restart simply by reinstalling under ordinary supported scenarios.
- Issuer private key is not present in source, build artifacts or desktop package.

### Phase 7 — Installer, updates and release
**Deliverables**
- Branded POCKETDENTAL PRO Windows installer `.exe`.
- Code signing and signed update channel.
- Safe app/data migration and rollback strategy.
- Uninstaller that clearly preserves or exports clinic data.
- Versioned release notes and support/diagnostics bundle.

**Exit gate**
- Install/upgrade/rollback/uninstall tested on clean supported Windows versions.
- No data loss across application upgrades.
- Offline installation and daily workflows validated on representative low-spec clinic hardware.

### Phase 8 — Acceptance and commercial readiness
**Deliverables**
- Full offline acceptance suite.
- Sync and recovery acceptance suite.
- Security/privacy review and operational documentation.
- Licence administration and support playbook.
- Release candidate and final installer.

**Release rule**
Do not call the product feature-complete until every existing web module has a documented Windows acceptance test and the complete workflow suite passes offline. Do not distribute as a clinical production release until backup/restore and data-protection reviews pass.

## Automation strategy

- Every change goes to `feature/windows-offline-desktop` or a clearly named child branch.
- GitHub Actions runs on push/PR: formatting/lint/typecheck/tests for changed packages, SQL migration checks, dependency/security audit, and Windows packaging tests when desktop source exists.
- Build Windows artifacts on GitHub-hosted Windows runners; publish as workflow artifacts for test, not automatic public release.
- Keep CI, staging PWA deployment and Windows release workflows separate.
- Use protected environments and repository secrets for signing/sync credentials. Never put secrets in source or logs.
- Generate a machine-readable feature checklist and update roadmap completion gates as tests are added.
- Automation may run tests/builds and open draft PRs; it must not merge, deploy production, migrate live databases, issue commercial licences or publish installers without explicit authorization.

## Immediate next actions

1. Complete Phase 0 migration/function/policy inventory and static Supabase-call scan.
2. Produce a detailed parity checklist and local data model proposal.
3. Add automated audit validation and Windows CI scaffolding.
4. Review the local schema and sync contract before coding the data layer.
5. Start Phase 1 behind the same feature branch with PWA regression tests.

## Status vocabulary

- `NOT STARTED`: no implementation or verified evidence.
- `IN PROGRESS`: code/documentation exists but exit gate not met.
- `PASS`: required automated and manual acceptance evidence exists.
- `BLOCKED`: missing decision, credentials, external dependency or failed gate.

Current status: Phase 0 audit baseline **DOCUMENTED / verification ongoing**; Phase 2 desktop foundation **IMPLEMENTED IN POC / Windows verification pending**; Phase 3 core workflows **IN PROGRESS**; Phase 4 backup/recovery **INITIAL IMPLEMENTATION / full restore acceptance pending**. This roadmap is not a claim that the full offline product or installer is ready.


## Verified automation progress — 2026-12-08

- Added `.github/scripts/audit-offline-dependencies.mjs`, a read-only static scanner for the checked-in SQL migrations and web source.
- Successful GitHub Actions run: [run #48031400015](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48031400015).
- Verified scan result: **38/38** numbered migration files found; **40** web source files scanned; **32** files contain Supabase-related signals.
- CI uploads a JSON and Markdown inventory as the `windows-offline-dependency-audit` artifact (30-day retention).
- This is a static keyword inventory only. It does not prove trigger/RLS/function equivalence, and it does not build or test a Windows desktop application.
- The PR check run also completed successfully after the scanner correction. PR #12 remains draft and unmerged.

### Next audit actions
1. Review all extracted SQL objects and read complete function/trigger/policy bodies, including role and storage authorization.
2. Expand the source scan into a symbol-level route/action map, including files outside the scanned web source roots where applicable.
3. Convert each security/business invariant into a local-service requirement and automated parity test.
4. Draft the canonical SQLite schema and sync event contract only after the above mapping is reviewed.


### Manual SQL review progress

- Migrations **0001–0012** have now been read and their local invariants recorded in `docs/windows-offline/SQL-SEMANTIC-REVIEW-0001-0012.md`.
- Covered clinic tenancy/membership, branch and patient registration, FDI tooth-state rules, append-only clinical notes, treatment-plan consent/idempotency, paise/GST billing and atomic payments, team role-management restrictions, inventory stock-ledger transactions, and laboratory state transitions/event immutability.
- Migrations **0013–0038** remain for manual semantic review. Do not treat the full SQL audit as complete yet.


## Workflow checkpoint — 2026-12-08 (continued)

### Completed in this work session
- First-pass manual semantic review of all SQL migrations **0001–0038**. Documents: `SQL-SEMANTIC-REVIEW-0001-0012.md` and `SQL-SEMANTIC-REVIEW-0013-0038.md`.
- Mapped major web actions/pages to local-first use cases and repository ports in `WEB-WORKFLOW-SERVICE-MAP.md`.
- Defined minimum security, domain, crash-recovery, backup, sync, RVG and licence acceptance tests in `OFFLINE-PARITY-ACCEPTANCE-MATRIX.md`.
- Drafted a hardened local-first architecture in `WINDOWS-LOCAL-FIRST-ARCHITECTURE.md`.

### Phase 0 status
**First-pass SQL semantic review: COMPLETE.**
**Workflow/service mapping: IN PROGRESS.**
**Architecture review and schema freeze: NOT STARTED.**
Overall Phase 0 remains **IN PROGRESS** until all source dependencies are verified, architecture decisions are proven, and the canonical local schema/sync contract is reviewed.

### Next execution sequence
1. Complete route/page source inventory, including every direct Supabase call outside the initial source scan and generated/client-side helpers.
2. Build a normalized domain dictionary (fields, types, defaults, constraints, indexes, role matrix, immutable history and file dependencies).
3. Define local schema draft with stable IDs, FK constraints, append-only ledgers, outbox and schema migrations.
4. Define sync event envelope, idempotent apply contract, conflict policy and file transfer protocol.
5. Implement Electron proof-of-concept with hardened IPC and offline local DB, without touching PWA routes or production/staging.
6. Add one vertical slice and run the parity matrix before expanding modules.

No application runtime, SQLite schema, Electron shell or installer has been delivered yet. PR #12 remains draft/unmerged.


### Architecture and schema groundwork

- `WINDOWS-LOCAL-FIRST-ARCHITECTURE.md` records the proposed hardened Electron + typed IPC + SQLite + private file vault + durable outbox design, with security and licensing requirements.
- `SQLITE-SCHEMA-BLUEPRINT-DRAFT.md` records conceptual entity groups and transaction boundaries. It is explicitly **not executable SQL** and must not be applied.
- `OFFLINE-PARITY-ACCEPTANCE-MATRIX.md` establishes synthetic-only acceptance gates for every major domain and non-functional requirement.
- Next implementation gate is a proof-of-concept decision: demonstrate a hardened Windows shell can run with networking disabled and persist one patient vertical slice locally. Do not begin broad feature porting until the POC and encryption/package choices are validated.


### Expanded source inventory

- The scanner now records literal PostgREST table targets, RPC names, storage buckets and exported functions per file, in addition to signal counts.
- Successful artifact-bearing run: [48032805636](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48032805636).
- Reviewed file-level baseline is in `SOURCE-CALLSITE-INVENTORY.md`. Dynamic/indirect calls and page query semantics still need manual review.


### Phase 1 proof-of-concept started

- Created a minimal Electron shell in `desktop/`, pinned to stable Electron 45.6.1.
- Renderer is local-file based and CSP blocks network connections; main/preload/renderer boundary is restricted.
- Added static security-contract tests and a Windows GitHub Actions workflow.
- This is a shell POC only. The next gate is Windows CI green, then choose SQLite driver/encryption packaging and implement the first local patient vertical slice.

### Verified Windows shell CI

- Windows runner successfully installed Electron 45.6.1, passed JavaScript syntax checks and passed the static security contract test suite: [run 48033252699](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48033252699).
- The test does not claim an installer, database, encryption, clinical workflow or production readiness.

### Encrypted local storage POC passed

Windows CI run [48034020513](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48034020513) passed:
- Native SQLite addon loads inside Electron 45.6.1.
- Encrypted DB can be created, written, reopened and read; wrong key is rejected.
- Synthetic plaintext sentinel is absent from DB/WAL/SHM files.
- Electron safeStorage DPAPI key wrapping/recovery passed on win32.
- This remains a synthetic POC; key recovery, backups, real workflows and security review remain open.

### First local patient vertical slice added

- Local foundation migration, checksum-locked migration runner, owner bootstrap, password login, patient registration/list and atomic audit write are now implemented under `desktop/`.
- A small local UI and allow-listed IPC bridge are connected to the main-process services.
- Windows CI for this vertical slice is pending; do not treat it as accepted until the workflow passes.
- Next: fix any CI failures, then add patient-field parity, recovery/backup and the appointment domain.

### Patient vertical slice validation passed

Windows CI [48034788904](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48034788904) passed with 16/16 Node tests, Electron-native SQLite smoke test, Windows DPAPI key protection test and static security tests. First attempt found Windows file-lock cleanup ordering; corrected and re-run successfully.

### Backup/recovery proof of concept passed

Windows CI [48035300697](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48035300697) passed 18/18 tests, including encrypted backup creation, portable recovery-key envelope, SHA-256 manifest, integrity verification, wrong-passphrase rejection and tamper detection. Active-database restore is still pending.

### Full Electron vertical-slice smoke test passed

Windows workflow [48036837205](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48036837205) passed 24/24 Node tests and launched the real Electron main process/renderer. It created a synthetic clinic and owner, registered a synthetic patient through the actual preload IPC, listed it, shut down and reopened the encrypted database to verify persisted patient and audit rows. Renderer security, SQLite native addon and Windows DPAPI checks also passed. Active restore orchestration remains component-tested, not end-to-end tested.

### Patient registration field parity passed

- Added DOB, gender, address, emergency contact, phone relation, medical alerts, WhatsApp opt-out, branch selection, normalized phone/name and duplicate checks.
- Default Main Branch is created at clinic bootstrap; branch ID is validated against the active clinic.
- Successful Windows CI [48037784649](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48037784649): **26/26 tests passed**, renderer smoke passed, real Electron main-process patient IPC flow passed, SQLite and DPAPI smoke tests passed.
- Remaining patient parity: edit/archive/search/import-export, full detail and branch management. See `PATIENT-PARITY.md`.

### Clinical note vertical slice added

- Added append-only local clinical notes, atomic audit event, patient detail UI and narrow IPC.
- Windows CI is pending for migration 0003 and end-to-end note creation/readback. See `CLINICAL-NOTE-PARITY.md`.

### Clinical note vertical slice validated

Windows CI [48038612010](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48038612010) passed **28/28 tests**. Actual Electron renderer/main-process flow created a synthetic patient, added/listed an unsigned clinical note via IPC, shut down and verified persisted patient/note/audit records. Append-only guards, DPAPI and encrypted SQLite passed.

### Appointment vertical slice added

- Added local booking, schedule and status update service/UI, India timezone handling, submission idempotency and dentist overlap constraints.
- Read-only schedule is available to active clinic roles; booking and updates use the same role allow-list as the web action.
- Windows CI for migration 0004 and appointment end-to-end smoke test is pending. See `APPOINTMENT-PARITY.md`.

### Appointment vertical slice validated

Windows CI [48040411039](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48040411039) passed **32/32 tests**. The real Electron main process bootstrapped a clinic, registered a patient, created an unsigned clinical note and booked an appointment through IPC, replayed the submission key, updated status and verified persisted rows/audit events after reopening encrypted SQLite. Appointment overlap, back-to-back, cancellation and role tests passed.

### Phase 0 SQL review progress

- Migrations 0001–0012 and 0013–0024 have been manually reviewed and documented.
- Migrations 0025–0038 remain for manual semantic review. FDI surface lifecycle and RVG/storage authorization are priority review topics.

### Phase 0 migration review complete

- Manually reviewed migrations **0001–0038** and documented SQL invariants in the three semantic-review files.
- Remaining Phase 0: complete source call-site/route/action mapping and translate every security/business invariant into local service tests.
- FDI chart sessions/surface lifecycle, RVG protection and chart-to-treatment/billing handoff are the next clinical implementation priority.

### FDI chart vertical slice added

- Added dated OPEN/SIGNED sessions, FDI surface item schema, append-only history, lifecycle guards, copy-forward and signing.
- Patient detail UI now supports structured FDI tooth/surface findings and read-only signed sessions.
- Windows CI and full Electron chart smoke test are pending. See `FDI-CHART-PARITY.md`.


## Implementation checkpoint — 2026-12-08

- Phase 2 Electron shell and local encrypted SQLite foundation have been implemented as a proof-of-concept. It loads a Next.js desktop route, not the Android app. The full hosted web route set is not yet offline-capable: the current local `/desktop` workspace is a dedicated pilot, and remaining Supabase-backed screens still need explicit local adapters.
- Phase 3 pilot services now cover patients, appointments (including rescheduling and audit history), clinical notes, FDI chart sessions/surfaces, RVG, treatment plans, billing/payments, laboratory, inventory, reports, team and clinic/branch settings. Synthetic tests are checked in; latest rescheduling/history tests have not yet executed in CI.
- Encrypted clinic backup/restore and encrypted demographics-only patient transfer UI are implemented, but full clean-machine restore and RVG recovery acceptance are pending.
- Latest PR #12 Actions jobs failed before any step was created (`steps: null`); runner/workflow execution must be repaired or independently verified before runtime claims.
- No `.exe` installer has been built or verified. Trial/licensing, durable cloud-sync outbox, full web route parity and release signing remain future work.

## Current verified implementation checkpoint — 2026-12-12

This section supersedes earlier historical checkpoint statements above where they describe the Windows shell, local database, or workflows as not yet delivered. Historical entries are retained as a dated project log.

### Verified implementation now present

- Hardened Electron shell and packaged standalone Next.js web workspace.
- Encrypted local SQLite database, Windows DPAPI-backed key storage, schema migrations and local username/password authentication.
- Local domain services and Windows UI integration for patients, appointments, clinical notes, FDI chart sessions/surfaces, radiographs, treatment plans, billing/payments, laboratory orders, inventory, reports, team and clinic settings.
- Durable encrypted local sync outbox with atomic event-writer integration across the listed business domains. This is local queue persistence only; no remote sync transport is implemented.
- Encrypted backup/restore with a synthetic cross-module clean-directory restore test covering appointments, treatment plans, invoices/payments, lab orders, inventory, audit history and RVG file bytes.
- Interactive 2D FDI chart and 3D viewer for 28 adult permanent teeth. Primary teeth and third molars are not currently represented in the 3D model.
- Contextual Help and an HTML module handbook route.
- Windows CI and installer packaging workflows.

### Latest verified CI evidence

Source commit `37668cf061f3f2c6e54032b46bd0bb2f4945b9f7` passed:
- Windows Offline Project Checks — run [48926705009](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48926705009).
- Web CI — run [48926705147](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48926705147).
- Windows Installer Build and artifact upload — run [48926705063](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48926705063).

These are automated CI results. They do not replace installed Windows acceptance, physical network-disconnection testing, clean-device restore or security review. The generated installer is a test artifact, not an approved production release.

### Remaining work — execution order

1. **Offline release acceptance:** test the installed app with Wi-Fi/Ethernet disabled, including sign-in, patient search/registration, appointments, dated FDI chart, RVG, treatment, invoice/payment, lab, inventory, reports, team and settings. Verify no hidden hosted dependency.
2. **Backup/recovery:** restore the encrypted backup on a clean Windows profile/device; verify RVG hashes and all cross-module references; test interrupted backup/restore and upgrade preservation.
3. **Licensing:** implement the agreed 90-day device-bound trial, DPAPI-protected state, signed claims, tamper/clock rollback handling, issuer-signed offline extensions and graceful expiry. Keep issuer private keys outside the repository and package. No complete licensing implementation is currently present.
4. **Help PDF:** bundle the supplied 15-page PDF in the standalone web public assets and installer, then link it from contextual Help. The HTML handbook exists; the supplied PDF is not yet in the repository/package.
5. **3D anatomy:** source correctly licensed primary and third-molar assets, map and test them; do not reuse incorrect adult anatomy as a substitute.
6. **Optional cloud sync:** implement authenticated device registration, remote idempotency, background transfer, encrypted/resumable RVG transfer and conflict resolution. The local outbox must not be labelled cloud-synced.
7. **Release engineering:** signing, update channel, upgrade/rollback, uninstall/data-preservation and representative low-spec Windows acceptance.
8. **User acceptance:** provide a release candidate only after the above release-critical gates have evidence; collect and fix user test findings before final approval.

### Automation discipline

- Continue on `feature/windows-offline-desktop`; keep PR #12 open, draft and unmerged.
- Group related source changes into consolidated commits.
- Do not rerun the three passing suites above for documentation-only changes. For later code changes, run only the directly affected tests first; run broader workflows only when their coverage is affected or release-gate evidence requires it.
- Do not deploy production/staging, alter the PWA/Android branches, reset clinic data or publish a final installer without explicit approval.
