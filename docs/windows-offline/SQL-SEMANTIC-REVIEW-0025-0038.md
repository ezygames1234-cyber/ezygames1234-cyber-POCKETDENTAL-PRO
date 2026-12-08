# SQL semantic review — migrations 0025–0038

**Status:** Manually reviewed from the checked-in SQL source on `feature/windows-offline-desktop`.  
**Scope:** Migrations 0025–0038. No live Supabase connection or patient data was accessed.

## 0025 — private patient radiographs / RVG

- Metadata is clinic- and patient-scoped; file types are JPEG, PNG and WebP; file size is 1–20 MiB.
- Original filename length 1–200; notes max 1,000; FDI code may be blank or a valid adult/primary FDI tooth number.
- Clinical team read/upload roles: owner, admin, dentist and assistant.
- Storage bucket `pocketdental-rvg` is private, limited to the same MIME types and 20 MiB.
- Object path is validated as clinic ID + patient ID + non-empty file segment. Storage read/upload checks active clinic membership and patient ownership.
- Delete permission is deliberately limited to unregistered objects, allowing cleanup of a failed upload before metadata insertion. Registered radiograph metadata/object deletion is not granted through this ordinary workflow.
- Local equivalent must store files encrypted at rest, bind each file to clinic + patient + optional tooth/session, enforce MIME/size/path checks, and avoid silently deleting registered clinical images.

## 0026 — billing-only validation of completed chart work

- `can_invoice_completed_surface_item` allows owner/admin/receptionist/accountant to validate a completed surface item for the exact patient and clinic.
- Billing roles are not granted general chart read access.
- Local billing should expose only the minimal source context needed to invoice a completed procedure, not grant billing users access to the full clinical chart.

## 0027 — immutable tooth-surface event history

- Each create/update records old/new dentition, FDI, surface, finding, lifecycle and notes, plus patient/clinic/source IDs, actor and occurrence time.
- Snapshot identifiers intentionally have no foreign keys so patient/practice/auth-user deletion cannot erase or be blocked by immutable history.
- Authenticated users receive SELECT only; UPDATE/DELETE/TRUNCATE are rejected by trigger.
- Lifecycle rules prohibit COMPLETED→anything else and PLANNED→BASELINE.
- A SECURITY DEFINER trigger writes event history; end users cannot directly mutate the history table.
- Local equivalent must write the current surface projection and immutable event in the same transaction. History must survive patient archive/retention and never be edited in place.

## 0028 — preserve radiographs when deleting a patient

- Radiograph metadata FK changes to ON DELETE RESTRICT because PostgreSQL row deletion does not remove private Storage objects.
- Local app must not hard-delete patients with registered RVG files. Archive/retention workflow must preserve metadata and encrypted files, with any approved deletion explicit and audited.

## 0029 — dated chart sessions, copy-forward and signatures

- Each examination session has clinic, patient, examination date, title (max 160), OPEN/SIGNED status, creator, creation time, signer and signed time.
- OPEN requires no signer/time; SIGNED requires both.
- Session and copy source must belong to the same patient and clinic.
- Examination date cannot be in the future (Asia/Kolkata date).
- Legacy chart rows are assigned an explicitly labelled import session dated at migration time; the original examination date is unknown and is not fabricated.
- Surface items receive a required session ID; uniqueness becomes session + dentition + FDI + surface + finding, allowing the same finding in different examinations.
- Event history gains an optional session snapshot reference; older events remain unassigned and immutable.
- `create_tooth_chart_session` is an atomic SECURITY DEFINER RPC: owner/admin/dentist only, validates date/title, locks patient and source session, creates a new OPEN session, optionally copies all source findings into the new session, and writes an audit event. The source examination remains unchanged.
- Direct session inserts are revoked. Ordinary edits cannot reopen signed sessions.
- `sign_tooth_chart_session` locks the session and active patient, requires owner/admin/dentist, changes OPEN→SIGNED with signer/time and writes audit. Signed sessions become read-only.
- Local equivalent must use a transaction for session creation/copy-forward/signing; preserve original source history and never fabricate historical dates. Signing is a clinical record freeze, not a cosmetic status toggle.

## 0030 — radiograph/examination association

- Radiographs can optionally link to a session only for the same patient and clinic.
- Existing RVG files remain unassigned; no historical session is inferred.
- Attach/update is allowed only while the target session is OPEN and patient active.
- Metadata linked to a signed/unavailable session cannot be updated or deleted through ordinary writes.
- Local equivalent must freeze session association after signing and keep unassigned legacy images intact.

## 0031–0033 — chart context and source guards

- Billing roles receive a SECURITY DEFINER RPC returning only invoice-linked surface item and examination context; no broad clinical chart access.
- An invoice source must be a COMPLETED surface item for the same active patient and clinic. Once set, the source cannot be removed or replaced.
- A treatment plan source must be a PLANNED surface item for the same active patient and clinic, and its FDI code must match the plan. Once set, the source cannot be removed or replaced.
- Source checks lock the surface item and patient so concurrent changes cannot race the handoff.
- Local treatment/billing services must verify the source and commit the source reference with the financial/clinical record in one transaction. Preserve the source link permanently.

## 0034 — invoice initial balance guard

- Every newly issued invoice must start with zero paid balance and ISSUED status.
- Receipts must be recorded separately through the payment transaction/trigger.
- Local equivalent must not allow invoice creation to fabricate a receipt or start in a paid/void state. Integer paise and atomic receipt/balance updates remain mandatory.

## 0035 — membership read grant

- Adds the missing SQL SELECT grant for authenticated membership reads; existing RLS policy remains the tenant boundary.
- Local auth/session resolution must query active membership and role, not trust renderer-supplied role or clinic ID.

## 0036–0037 — narrow SECURITY DEFINER trigger guards

- Lifecycle and radiograph guards need row locks on sessions/patients; PostgreSQL otherwise requires UPDATE privilege that is intentionally not granted to authenticated users.
- The functions are SECURITY DEFINER with fixed `search_path=public`, remain trigger-only, and direct execution is revoked from public/anon/authenticated/service_role.
- Local equivalent is a trusted main-process/database service. Do not expose raw guard operations through renderer IPC.

## 0038 — multiple laboratory work types

- Lab `work_type` accepts a trimmed 2–500 character value, supporting comma-separated multiple work types in one order.
- Local lab form/service must preserve multiple work types in one field and the same max length; avoid silently truncating.

## Offline implementation priorities derived from this review

1. FDI chart sessions and surface lifecycle/signature rules are the next highest-priority clinical domain.
2. RVG private storage must be encrypted and tied to patient/session; signed-session links are immutable; archive must preserve images.
3. Treatment-plan source must be PLANNED and FDI-matched; invoice source must be COMPLETED; source links cannot be removed/replaced.
4. Invoice creation starts unpaid; payment ledger is separate and atomic.
5. Laboratory order must support multi-work-type text and verified, state-machine transitions with immutable notes/events.
6. Local team/invitation provisioning must be designed before multi-user clinic roles are considered complete.

