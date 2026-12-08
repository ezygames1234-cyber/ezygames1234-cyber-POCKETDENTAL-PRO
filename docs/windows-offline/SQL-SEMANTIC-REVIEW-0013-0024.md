# SQL semantic review — migrations 0013–0024

**Status:** Manually reviewed from the checked-in SQL source on `feature/windows-offline-desktop`.  
**Scope:** Migrations 0013–0024. No live Supabase connection or patient data was accessed.

## 0013, 0015 and 0022 — authenticated read grants

- Branches, appointments and practices receive SQL SELECT grants to authenticated users.
- Existing RLS policies remain the actual tenant/role boundary. A local implementation must not interpret the SQL GRANT as permission for every clinic user.
- The local service adapter must preserve clinic scoping and the module-specific read role matrix.

## 0014 — verifiable laboratory transitions

- The lab event trigger now records a supplied transition note from transaction-local setting `app.lab_order_event_note`; otherwise it writes a generated status note.
- `transition_lab_order` requires an authenticated user and owner/admin/dentist/receptionist role.
- It locks the order row, validates the status transition, limits notes to 500 characters, updates status and verifies the returned status.
- The existing state machine is DRAFT→SENT/CANCELLED, SENT→RECEIVED/CANCELLED, RECEIVED→FITTED/CANCELLED; FITTED and CANCELLED are terminal.
- Offline lab service must use a serialized transaction, explicit transition validation and an immutable event containing the supplied note. A direct status field update is insufficient.

## 0016–0018 — appointment schedule safety

- Migration 0016 uses `btree_gist` and an exclusion constraint on clinic + dentist + half-open timestamp range `[)`.
- Back-to-back appointments are allowed; cancelled and no-show appointments do not reserve time.
- Migration refuses to apply if existing overlaps are present; a migration/restore tool should detect and report conflicts rather than silently choose a winner.
- Migration 0017 grants insert/update; existing RLS policies continue to constrain tenant and role.
- Migration 0018 adds a clinic-scoped unique submission key; NULL remains allowed for historical appointments.
- The local appointment slice mirrors half-open overlap, status exclusions, clinic-scoped idempotency, role checks and transactional write. SQLite triggers provide a database-level overlap guard in addition to service validation.

## 0019–0021 — secure staff invitations

- Invitation roles: admin, dentist, receptionist, assistant and accountant; owner is not an invitation target.
- Invitations expire after seven days and have a unique pending email per clinic (case-insensitive).
- Only owner/admin may read and create invitations; only owner may invite an admin.
- Acceptance requires a verified auth email matching the invitation and the exact invitation UUID supplied by trusted Auth invitation metadata.
- Acceptance locks the invitation row, checks pending/expiry/email, provisions or reactivates the clinic membership, marks the invitation accepted and writes an audit record.
- Migration 0021 removes the legacy no-argument acceptance RPC so the exact verified invitation ID is mandatory.
- Offline equivalent must not accept arbitrary user-supplied clinic/role claims. It needs a signed/verified invite token or an owner/admin-created local account workflow, a one-use invitation record, expiry, audit and atomic membership provisioning. Cloud invitation semantics do not automatically map to offline-only activation.

## 0023 — surface-level FDI chart

- `tooth_surface_items` records clinic, patient, dentition, FDI tooth, surface, finding, lifecycle state, notes, creator/updater and timestamps.
- Dentition: ADULT or PRIMARY. Adult FDI: 11–18, 21–28, 31–38, 41–48. Primary FDI: 51–55, 61–65, 71–75, 81–85.
- Surfaces: M, D, O, I, B, F, L, P, WHOLE.
- Findings: CARIES, RESTORATION, FRACTURE, SEALANT, RCT, CROWN, EXTRACTION, IMPLANT, OTHER.
- Lifecycle: BASELINE, PLANNED, COMPLETED.
- Notes max 1,500 characters; unique patient + dentition + FDI + surface + finding.
- Read: owner/admin/dentist/assistant. Insert/update: owner/admin/dentist. Assistant is read-only.
- Creator is preserved on update; updater and timestamp are set by trigger.
- Local chart service must implement the same FDI validation, uniqueness, lifecycle rules, immutable creator attribution and role matrix. Renderer-only checks are not sufficient.

## 0024 — chart to treatment/billing handoff

- Treatment plans and invoices can each reference a surface item only within the same clinic.
- A partial unique index permits only one treatment plan and one invoice per source surface item.
- The source-surface field is an explicitly granted insert column on treatment plans; local code must preserve the one-source/one-plan/one-invoice constraint and avoid allowing clients to forge cross-clinic references.
- The local design should keep a durable source item ID and audit links when creating a plan or invoice from the chart.

## Offline implementation consequences

1. Appointments are now implemented as a local POC vertical slice, but schedule views, rescheduling, reminders and full role-matrix parity remain.
2. Staff invitations/team provisioning are not implemented. Keep owner bootstrap as the only initial account creation path until a safe local team workflow is designed.
3. FDI surface chart and lifecycle are a priority next domain; retain all listed code sets, uniqueness, creator attribution and role constraints.
4. Treatment/invoice handoff must preserve source surface ID, clinic binding and one-to-one uniqueness.
5. Laboratory status verification and event notes must be ported with the existing lab module, not approximated by a simple status dropdown.

