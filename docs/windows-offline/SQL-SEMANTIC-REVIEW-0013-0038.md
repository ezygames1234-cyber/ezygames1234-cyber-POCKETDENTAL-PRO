# SQL semantic review — migrations 0013–0038

**Status:** Manual source review of migrations 0013–0038 on `feature/windows-offline-desktop`. Together with `SQL-SEMANTIC-REVIEW-0001-0012.md`, this completes a first-pass review of all 38 checked-in migrations. It is not yet a tested parity implementation or live-database schema certification.  
**Boundary:** No Supabase connection, production/staging schema, secrets or patient data were accessed.

## 0013–0022 — grants, appointments and invitations

### Grants (0013, 0015, 0022)
- SQL table privileges are separate from RLS. Local implementation must model the effective policy, not simply mirror the grant.
- Branch and practice reads remain clinic-member scoped; appointment reads are subject to the existing authorized-staff policy.
- This highlights a required local permission model with both operation grants and row-level clinic/role checks.

### Laboratory transition hardening (0014)
- Transition RPC authenticates actor, checks allowed target states and note length (max 500), locks the order row, validates clinic role, verifies the update result, and writes the supplied note through a transaction-local setting.
- Allowed graph remains DRAFT→SENT/CANCELLED, SENT→RECEIVED/CANCELLED, RECEIVED→FITTED/CANCELLED; FITTED/CANCELLED terminal.
- Local command must atomically update status and append event with the exact supplied note and actor; do not implement a generic status setter.

### Dentist appointment overlap (0016)
- Uses PostgreSQL `btree_gist` exclusion constraint on clinic + dentist + half-open timestamp range `[start,end)`.
- Null dentist assignments are not constrained. Cancelled/no-show rows do not reserve time. Back-to-back appointments are valid.
- Existing overlaps are checked before adding the constraint; a clean import/migration must detect and report conflicts rather than silently discard or reschedule.
- Local equivalent needs transaction serialization/locking for concurrent bookings, timezone-aware instants, and exact half-open overlap semantics. A UI-only precheck is insufficient.

### Appointment write grants and idempotency (0017–0018)
- Authenticated INSERT/UPDATE still depend on the existing RLS policies for role and tenant authorization.
- `submission_key` is nullable for legacy rows; a partial unique index scopes non-null keys by practice.
- Local appointment create must accept a stable submission UUID, return the existing result on retry, and reject reuse across different clinic contexts. Preserve historical null keys.

### Staff invitations (0019–0021)
- Invitation role excludes owner; admin invitations require owner authorization. Invitation creator must be the current actor.
- One pending invitation per clinic/email (case-insensitive); default expiry seven days; status pending/accepted/revoked/expired.
- Acceptance requires authenticated user, verified auth email, exact invitation UUID, matching lowercased email, pending status and unexpired timestamp. The function locks the invitation row.
- Acceptance creates/reactivates membership, marks invitation accepted and writes audit log in one transaction. The legacy no-argument acceptance RPC is removed.
- Local edition should implement invitations only if a Windows multi-user/managed onboarding flow is retained; do not copy a weak “accept by email” flow. For a single-PC offline clinic, local staff provisioning must still enforce the same role restrictions and audit trail.

## 0023–0024 — FDI surface chart and billing handoff

### Surface item model (0023)
- Surface entries are scoped to practice + patient and constrained to same-clinic patient FK.
- Dentition-specific FDI validation: adult 11–18/21–28/31–38/41–48; primary 51–55/61–65/71–75/81–85.
- Surface codes: M,D,O,I,B,F,L,P,WHOLE. Finding codes include CARIES, RESTORATION, FRACTURE, SEALANT, RCT, CROWN, EXTRACTION, IMPLANT, OTHER. Lifecycle BASELINE/PLANNED/COMPLETED.
- Unique key at this stage is patient/dentition/tooth/surface/finding (later migrated to session-level uniqueness).
- Notes max 1500 characters. Clinical team read includes owner/admin/dentist/assistant; create/update is owner/admin/dentist. Creator identity is preserved and updater/time refreshed by trigger.
- Local chart writes must preserve creator identity and enforce actor role in the service layer.

### Chart-to-billing handoff (0024, 0026)
- Treatment plan and invoice may each reference a source surface item, with same-practice composite FK and a unique source link (one plan and one invoice per source).
- Billing roles can validate a completed surface item without receiving general clinical chart read access; the helper checks owner/admin/receptionist/accountant.
- Later guards refine plan source to PLANNED and invoice source to COMPLETED. Local authorization must keep this separation: billing staff can view only the minimum clinical source context needed for billing.

## 0025–0030 — radiographs, immutable clinical history and dated examinations

### Private RVG metadata and storage (0025, 0028, 0030, 0037)
- Radiograph metadata is clinic/patient scoped; allowed MIME JPEG/PNG/WebP; file size 1–20 MiB; original filename 1–200 chars; notes max 1000; optional valid FDI code.
- Storage bucket `pocketdental-rvg` is private, with matching MIME and 20 MiB limits.
- Object path is validated against practice ID + patient ID + non-empty filename segment; active membership and clinical role required. Reads/uploads allow owner/admin/dentist/assistant.
- Delete is allowed only for an unregistered object from a failed upload, not for a metadata-backed image.
- Patient deletion is RESTRICTED while radiograph metadata exists because PostgreSQL cascades cannot remove private storage objects. Do not silently cascade or orphan files.
- Radiograph can optionally link to a same-clinic, same-patient examination session. Link can only be set while session is OPEN and patient active. Once linked to a signed/unavailable session, ordinary update/delete is rejected.
- Guard runs SECURITY DEFINER only to acquire necessary row locks; direct execution is revoked. Local implementation needs safe filesystem paths, private per-clinic storage, metadata/file atomicity or a recoverable two-phase upload, integrity checks, explicit audited retention/delete, and backup/restore of files plus metadata.

### Append-only tooth surface history (0027)
- Event rows are immutable snapshots with no patient/practice/user FK by design, so history survives identity deletion/retention operations.
- Events capture old/new dentition, FDI, surface, finding, lifecycle, notes, actor, session (added later), and occurrence timestamp.
- UPDATE/DELETE/TRUNCATE are rejected; end users receive SELECT only. A narrowly scoped SECURITY DEFINER trigger appends events on insert/update.
- Completed clinical work cannot move backwards; PLANNED cannot reset to BASELINE. Corrections must be a separate authorized workflow, not mutation of the historical record.
- Local write must atomically update current projection and append event. Backups and sync must preserve immutable event IDs and original actor/time.

### Dated chart sessions (0029)
- Each examination has date, title (max 160), OPEN/SIGNED state, creator/time, signer/time, and optional same-patient copied-from session.
- Signing fields must be both null for OPEN or both present for SIGNED. Session read is clinical-team only; direct client insert/update/delete is revoked.
- Atomic RPC creates a session only for an active patient and owner/admin/dentist actor; future dates rejected; optional copy-forward clones source findings into the new session without changing source; action is audited.
- Sign RPC locks session and patient, verifies active patient and owner/admin/dentist role, signs only OPEN sessions, and audits sign-off. Signed sessions become read-only through the chart guard.
- Legacy surface entries are assigned to a clearly labelled import session dated at migration time; the original clinical date is not fabricated. Existing event rows remain unassigned snapshots.
- Uniqueness changes from patient-level to session-level, permitting repeated findings across separate examinations.
- Local app must support dated exam list, title, open/signed status, copy-forward, signature attribution and immutable signed state. Never invent dates for imported historical records.

## 0031–0038 — chart context guards and hardening

### Invoice chart context (0031)
- Billing RPC exposes only invoice-linked source surface fields and examination date/title to owner/admin/receptionist/accountant.
- It intentionally avoids granting billing staff broad chart-table access. Local equivalent should return a purpose-limited projection.

### Atomic invoice source guard (0032)
- An issued invoice source must reference a COMPLETED surface item for the same active patient and clinic.
- Once set, source cannot be removed or replaced. Trigger locks the source item and patient to serialize against concurrent changes.
- New invoice without source is permitted; an existing source cannot be detached. Keep this immutable link in local billing.

### Atomic treatment-plan source guard (0033)
- Treatment plan source must be PLANNED, same active patient/clinic, and matching FDI tooth. Once set, source cannot be removed/replaced.
- Trigger locks source item and patient. Local plan creation must validate and persist the source atomically.

### New invoice balance guard (0034)
- New invoice must start with zero paid paise and ISSUED status. Receipts must be recorded separately through payment operation.
- Combined with 0009, local invoice issue and receipt are distinct transactions; only payment service updates paid balance/status.

### Membership read grant (0035)
- Authenticated SELECT grant is required before membership RLS can be evaluated. Effective access remains limited to own active clinic membership policy.
- Local app must not expose other clinics' membership records.

### SECURITY DEFINER trigger hardening (0036–0037)
- Lifecycle and radiograph-session guards need row locks on tables where authenticated clients have no UPDATE privilege. Functions are SECURITY DEFINER with fixed search_path=public and no direct execution for application roles.
- This is an intentional narrow privilege boundary, not a reason to run the entire local data layer as unrestricted administrator. Local equivalent should expose only validated commands and never let renderer code execute arbitrary SQL.

### Multiple laboratory work types (0038)
- Laboratory work type length now allows a trimmed 2–500 character string, accommodating comma-separated multiple work types. Preserve multiple selections and validate length; do not truncate to a single suggestion.

## Consolidated Windows local-first parity contract

1. **Clinic isolation:** all clinic-owned rows and files carry clinic identity; every relationship is same-clinic validated.
2. **Authorization:** owner/admin/dentist/receptionist/assistant/accountant permissions are explicit per operation. Renderer visibility is not authorization.
3. **Transactions:** appointment reservation, invitation acceptance, treatment source creation, invoice issue/payment, stock movement, lab transition, chart session creation/signing, and chart event creation are atomic.
4. **Immutable records:** clinical notes, payment receipts, lab events, tooth-surface events, signed chart sessions and linked radiographs require explicit correction/retention workflows.
5. **Idempotency:** stable keys on appointment and treatment-plan submissions; retries must not duplicate records.
6. **Clinical integrity:** exact FDI/dentition/surface/finding vocabularies, lifecycle state machine, dated examination identity and no fabricated historical dates.
7. **RVG security:** private clinic-scoped file storage, safe path mapping, MIME/size validation, integrity verification, metadata/file consistency, and patient-delete protection.
8. **Money and stock:** integer paise and GST basis points; inventory decimal precision 3; transactional ledger updates; no negative stock or invoice overpayment.
9. **Auditability:** role changes, invitations, chart-session creation/signing, chart updates, billing and other sensitive operations retain actor and timestamp.
10. **Backup/sync:** database plus RVG files form one recoverable backup set. Sync is not a backup. Signed clinical and financial history is never silently overwritten.

## Outstanding implementation/test decisions (not to guess)

- Define local correction/addendum workflow for immutable clinical records and signed chart sessions.
- Decide whether offline staff invitations are replaced by owner-managed local staff accounts on the single-PC installation.
- Specify local multi-user access boundary and whether the Windows app can be used by multiple Windows accounts on one PC.
- Specify retention/export/deletion workflow for patient radiographs and legal retention.
- Define clock trust and conflict strategy for offline events; device clock alone is not an authoritative ordering mechanism.
- Verify source code behavior against these database invariants and create automated parity tests before schema freeze.
