# Shared clinic data audit — 2026-12-07

## Scope and safety

This is a source-code audit only. It does not connect to the live Supabase project, inspect production patient rows, export data, run migrations, or change either backend. No patient records were read, copied, changed, or deleted.

Canonical PWA reference supplied by the product owner:
- `https://pocketdental-pro-preview.ezygames1234.workers.dev/`
- The query string `utm_source=chatgpt.com` is only a tracking parameter.

The staging deployment workflow on `feature/visual-clinical-workflow-guide` pins its build to that same branch and enforces the supplied Worker hostname. It injects `STAGING_SUPABASE_URL` and `STAGING_SUPABASE_PUBLISHABLE_KEY` from GitHub environment secrets. Secret values are intentionally not accessible in source and must never be copied into this document or Android source.

## Verified architecture

### Web/PWA
- Next.js app under `web/`.
- Browser and server clients use `@supabase/ssr`.
- Runtime config is `NEXT_PUBLIC_SUPABASE_URL` plus `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (legacy anon-key fallback exists).
- The PWA login uses Supabase `signInWithPassword` (email + password); access is invitation-only and new clinic accounts are provisioned by the platform administrator. Forgot-password flow is present. No Google Sign-In is required by this login page.
- Clinic tenancy is represented by `public.practices` and `public.practice_members`; membership links a Supabase `auth.users.id` to a practice and role.
- Database migrations: 38 files, `0001_initial_schema.sql` through `0038_lab_multiple_work_types.sql`.
- Core tables identified from migrations include `practices`, `practice_members`, `branches`, `patients`, `appointments`, `tooth_states`, `clinical_notes`, `treatment_plans`, `invoices`, `invoice_payments`, `inventory_items`, `inventory_suppliers`, `inventory_movements`, `lab_orders`, `lab_order_events`, `tooth_surface_items`, `tooth_surface_item_events`, `tooth_chart_sessions`, and `patient_radiographs`, plus audit and invitation structures.
- RLS policies and security-definer functions enforce practice membership and role permissions. These rules must be preserved; a client must not receive service-role credentials.

### Android
- Native Jetpack Compose UI and Firebase Authentication + Cloud Firestore.
- Current repository stores clinic data under `users/{firebaseUid}` and subcollections beneath that user document.
- The Android session manager uses Firebase anonymous authentication. The current data access guard reads the Firebase UID.
- This is a different identity namespace from Supabase `auth.users.id`. A Firebase anonymous UID cannot be assumed to equal a Supabase user UUID.
- Android model types include patients, appointments, tooth states, clinical notes, treatment plans, payments, lab cases, inventory, files, branches/profile, staff roles and audit data. The Firestore model shapes and enum values are not one-to-one with the SQL schema.

## Preliminary mapping — not yet migration-ready

| Android Firestore concept | Supabase target | Important differences / work required |
|---|---|---|
| `users/{uid}` practice profile | `practices` + `practice_members` + `branches` | Requires explicit identity and practice mapping; Android profile currently embeds branch and role defaults. |
| `patients` | `patients` | Firestore uses `primaryPhone`, `ageYears`, `balanceDuePaise`; SQL uses `phone`, `date_of_birth`, and invoice/payment-derived balances. Do not infer DOB from age or copy a cached balance as source of truth. |
| `appointments` | `appointments` | Android uses epoch milliseconds, doctor/chair names and duration; SQL uses start/end timestamps and optional dentist auth UUID. Resolve staff identities and timezone conversion. |
| `toothStates` | `tooth_states` | Map FDI and condition enums; validate primary/adult tooth ranges and preserve update authorship. |
| `clinicalNotes` | `clinical_notes` | SQL notes require an author Supabase UUID and are append-oriented; preserve signed status, note timestamps and authorship. |
| `treatmentPlans` | `treatment_plans` | Paise and consent fields are similar, but SQL has stricter consent/status constraints and creator identity. |
| `payments` / payment records | `invoices` + `invoice_payments` | Not a direct one-row mapping. SQL derives totals/tax and records receipts separately; reversals and legacy partial payments need explicit reconciliation. |
| `labCases` | `lab_orders` + `lab_order_events` | SQL requires order numbers, practice/branch/patient references, work types and event history. |
| `inventory` | `inventory_items` + `inventory_movements` + suppliers | Current stock alone is insufficient; preserve movement history and supplier links. |
| `patientFiles` | `patient_radiographs` + private Storage bucket (for supported radiographs) | File bytes and metadata need separate migration; supported MIME types/size limits and storage paths differ. |
| audit records | `audit_logs` and module event tables | Preserve original actor/time; never fabricate missing authorship or timestamps. |

This table is only a starting point. Full field-by-field mapping requires reviewing every Android model and all 38 SQL migrations, then validating the live staging schema.

## Blocking issues before Android can use the PWA data

1. **Identity:** Android currently signs in anonymously to Firebase, while the PWA signs in with invitation-only Supabase email/password accounts. To use the same clinic workspace, Android should authenticate with the same Supabase email/password account (no Google login) and resolve its active `practice_members` row. Existing Firebase anonymous UIDs and Firestore data must be preserved and separately reconciled; never assume the Firebase UID equals the Supabase Auth UUID.
2. **Authorization:** Android must authenticate as a Supabase user who is an active member of the correct practice. All reads/writes must pass existing RLS; never embed a Supabase secret/service-role key in the APK.
3. **Tenant selection:** Resolve one authoritative `practice_id` and branch membership for the signed-in user; do not silently create another practice or seed demo records.
4. **Schema compatibility:** Map statuses, timestamps/timezones, paise, generated invoice totals, chart sessions/surfaces, immutable payment/lab/inventory events, radiograph Storage objects, and audit metadata.
5. **Legacy data:** Existing Firestore records need a read-only inventory, backup, deterministic ID mapping, dry-run import, row counts/checksums, rejected-row report, and rollback plan before any write.
6. **Clinical parity:** Every Android workflow must be checked against the PWA's actual tables, actions, RLS policies, and constraints. A successful patient-list read alone is not parity.

## Safe implementation sequence

- [x] Identify the PWA hostname supplied by the product owner.
- [x] Confirm the staging workflow is configured to build `feature/visual-clinical-workflow-guide` and the matching Worker hostname.
- [x] Confirm the Web Supabase client uses publishable/anon public credentials, not a service-role key.
- [x] Inventory top-level SQL entities and establish preliminary Android-to-Supabase mapping.
- [ ] Read-only inspect the deployed staging auth flow and actual project/schema identity with an authorized non-production test account.
- [ ] Complete field-level model and migration/RLS audit.
- [x] Confirm the PWA account flow is invitation-only Supabase email/password; Google login is not required.
- [ ] Implement Android Supabase email/password authentication using the same PWA account, while preserving the Firestore data for read-only migration/reconciliation.
- [ ] Add a Supabase-backed Android repository behind an interface while retaining the Firestore repository for rollback.
- [ ] Build a read-only comparison and migration dry-run for existing Firestore records.
- [ ] Test a synthetic patient and related appointment/chart/billing/lab/inventory data bidirectionally in staging.
- [ ] Only after explicit owner approval, migrate production records and switch Android's active repository.

## Release gate

PR #8 must remain unmerged and no production deploy or data migration may occur until identity, RLS, schema compatibility, backup/rollback, and bidirectional staging acceptance tests pass. The native Android UI remains the intended app; a WebView replacement is not the selected architecture.


## Additional security and Android compatibility findings

A targeted read of migrations 0001–0004 confirms that the initial SQL schema is explicitly described as a fresh-project foundation using synthetic/demo data. It must not be assumed to represent the live clinic database until the deployed Supabase project and applied migration history are verified.

- Migration 0001 creates practice membership and tenant-scoped patient/appointment tables with baseline membership RLS. Its own comments call out remaining production hardening: role-specific policies, immutable audit enforcement, trusted tenant provisioning, backups, and independent security testing.
- Migration 0002 narrows patient and appointment access by role, keeps membership writes reserved for trusted provisioning, and adds composite foreign keys to prevent cross-practice branch/patient links. It does not grant ordinary authenticated clients the ability to add or change practice memberships.
- Migration 0004 adds patient registration fields and explicitly grants authenticated select/insert/update on the patients table; the effective policy outcome depends on the complete applied policy set, not grants alone.
- The current Android module has minSdk = 24. Its active dependencies include Firebase Auth/Firestore and coroutines; the Supabase Kotlin SDK is not currently installed. The version catalog lists OkHttp/Retrofit entries but the app currently comments those dependencies out.
- Therefore, do not add a Supabase SDK or raise minSdk as an incidental change. First select and test an Android-compatible client/auth approach against API 24, refresh-token persistence, secure token storage, network failure handling, and RLS. If the selected SDK requires a higher API level, document the device impact and obtain approval before changing the minimum.
- The live staging project URL, schema version, active migration history, and actual RLS behavior have not been inspected through authenticated access. GitHub secret names do not prove which Supabase project is deployed or which migrations have been applied.

### Immediate implementation decision

Do not yet switch Android sign-in or point any native repository at Supabase. The safe next code change is to introduce a backend abstraction and contract tests only after the Android model inventory and Supabase schema/RLS matrix are complete. A partial patient-only implementation would risk splitting clinical data across two backends and bypassing workflow-specific permissions.


## Android model-level reconciliation risks

The Android model source `ClinicModels.kt` confirms additional fields that must be treated explicitly in the migration contract:

- `Patient.ageYears` is an integer age, not a date of birth. Do not manufacture a DOB during migration.
- `Appointment` stores `startsAtEpochMs` plus `durationMinutes`, and includes free-text doctor/chair names. SQL stores start/end timestamps and an optional Supabase dentist UUID; the name-to-user mapping is not automatic.
- `ToothState` stores FDI code, dentition type, condition code, surface notes and a free-text `updatedBy`. Preserve the exact FDI/condition values and map the author only when a verified staff identity exists.
- `ClinicalNote` stores subjective/objective/assessment/plan text, prescription summary, signed flag and parent-note link. Preserve note lineage and signing metadata; do not flatten revisions into one note.
- `PaymentRecord` combines invoice totals, multiple tender amounts, due date and reversal metadata. It must be decomposed into invoice and payment rows with explicit reconciliation of partial payments and reversals.
- `LabCase` stores vendor/work type/shade and sent/due timestamps; `InventoryItem` stores current quantity and threshold but not a complete stock ledger. Historical movements cannot be reconstructed from a current balance.
- `PatientFile.localUri` may be a device-local URI rather than a portable cloud object. A file metadata row alone does not migrate the underlying image/document bytes.
- Several Kotlin model constructor defaults contain sample clinic/doctor names and sample contact/tax values. For absent legacy fields, default deserialization can therefore make records appear to have values that were never explicitly saved. The migration must distinguish absent fields from stored values and must not export constructor defaults as source facts.
- Android `StaffRole` values (`OWNER`, `RECEPTION`, `DENTIST`, `ASSISTANT`, `ACCOUNTANT`) do not exactly match the PWA role strings (`owner`, `admin`, `dentist`, `receptionist`, `assistant`, `accountant`). A reviewed role mapping is required; in particular, `OWNER` must not silently become an `admin` or vice versa without a policy decision.

These findings reinforce the decision to keep the Android Firestore repository intact while a complete, loss-aware migration contract is built. No Android model or patient data was changed by this audit.


## Complete SQL migration and permission audit — migrations 0001–0038

All 38 migration files in `web/supabase/migrations/` were read from the PR branch. This is a static source audit, not proof that the same migrations are applied to the deployed staging or production database.

### Schema evolution and field-level implications

| Migration range | SQL objects / changes verified | Android integration and migration consequence |
|---|---|---|
| 0001–0005 | `practices`, `practice_members`, `branches`, `patients`, `appointments`, `audit_logs`; membership/role helpers; patient registration/contact fields; branch contact fields | Patient DOB is nullable and is not interchangeable with Android age. Phone/address/emergency/WhatsApp preference require explicit mapping. Clinic/branch IDs are UUIDs and must be resolved, not guessed from Android branch labels. |
| 0006 | `tooth_states`, `clinical_notes`; FDI and dentition checks; notes append-only at policy level | Map FDI and condition enums exactly. Notes require a Supabase author UUID and preserve SOAP fields, prescription, signed state and timestamps. |
| 0007–0008 | `treatment_plans`, consent consistency, fees/tax/sittings/status, source submission idempotency key | Keep paise and GST basis points; validate SQL status/consent rules. Preserve submission keys to avoid duplicate plans. |
| 0009 | `invoices`, `invoice_payments`, payment trigger, generated tax/total values | Invoice totals are database-generated; each receipt is a separate append-only payment row. New invoices must start unpaid. Legacy reversals have no direct matching primitive in this schema and need an explicit reviewed representation. |
| 0010 | `manage_practice_member` security-definer RPC and audit trail | Staff role changes must use the controlled RPC. Membership provisioning is not a client-side table insert. Owner/admin distinctions are enforced. |
| 0011 | `inventory_items`, `inventory_suppliers`, `inventory_movements`, stock trigger | Current stock is a projection updated by immutable movement inserts. Android's current quantity alone cannot reconstruct purchase/usage/adjustment history. |
| 0012–0014 | `lab_orders`, `lab_order_events`, guarded transition RPC, append-only lab event history | Use the transition RPC and valid state progression. Preserve vendor, work types, shade, due date, notes and each event; later migration allows work_type up to 500 characters. |
| 0015–0018 | Appointment read/write grants, dentist overlap exclusion, booking submission key | Appointment writes must respect RLS, dentist identity, timezone conversion, overlap rules and idempotency. SQL start/end are timezone-aware timestamps. |
| 0019–0022 | `practice_invitations`, verified-email exact-invitation acceptance, legacy RPC removal, practice read grant | Staff invitation acceptance requires a verified matching Supabase email and invitation UUID. Do not recreate the removed no-argument acceptance RPC or allow Android to self-provision memberships. |
| 0023–0024 | `tooth_surface_items`, surface/finding/lifecycle enums, event creator preservation, links to treatment plans and invoices | Android whole-tooth state is not equivalent to the richer surface chart. Preserve each surface/finding/lifecycle and its creator/updater. Treatment-plan and invoice links must keep same-practice/patient constraints. |
| 0025–0028 | Private `patient_radiographs`, Storage bucket `pocketdental-rvg`, Storage path authorization, invoice/chart validation, append-only surface event history, patient-delete restriction when radiographs exist | Local Android URIs are not Storage objects. Upload actual file bytes, preserve MIME/size/name/path and authorization. Surface history is immutable. Patient hard-delete is restricted while radiograph metadata exists. |
| 0029–0030 | Dated `tooth_chart_sessions`, signed/open lifecycle, copy-forward and sign RPCs, radiograph-to-examination link | Examination date is mandatory for new sessions; historical chart rows are explicitly labelled import-date sessions where original date is unknown. Never invent original examination dates. Signed sessions freeze chart edits; radiograph links must target open sessions. |
| 0031–0034 | Billing-only invoice chart context RPC, immutable clinical-source guards, invoice initial-balance guard | Billing roles receive limited chart context through RPC rather than general clinical chart access. Invoice source must be a completed finding; treatment plan source must be a planned finding for same patient/practice and matching FDI tooth. |
| 0035–0038 | Membership read SQL grant; trigger-only SECURITY DEFINER lifecycle/radiograph guards; lab work type length expanded | Membership SELECT still passes RLS. Trigger guards require owner privileges for narrow row locks and are revoked for direct client invocation. |

### Verified authorization model and critical rules

- Practice membership is the tenant boundary. The SQL helper checks `auth.uid()`, active membership and role. Every Android request must use the same Supabase Auth identity as the PWA and the correct `practice_id`.
- Role values in SQL are lowercase strings: `owner`, `admin`, `dentist`, `receptionist`, `assistant`, `accountant`. Permissions differ by module; for example, accountants can read billing but not general clinical chart rows, and assistants cannot create or sign treatment plans.
- `practice_members` has no ordinary client insert/update/delete policy. The controlled staff-management function cannot let a user change their own access, cannot change an owner, and restricts admin management to the owner.
- Clinical notes, invoice payments, inventory movements, lab events and tooth-surface event history are designed as append-only or trigger-maintained records. Do not implement broad generic CRUD that would bypass their invariants.
- Invoice payment insertion locks the invoice row, rejects void invoices and over-collection, then updates the paid balance/status. Do not write `paid_paise` or invoice status directly as a shortcut.
- Inventory movement insertion locks the item row, computes the stock delta and rejects negative stock. Do not directly overwrite stock to simulate history.
- Lab status transitions are constrained to DRAFT → SENT → RECEIVED → FITTED, with cancellation allowed from permitted intermediate states. Use `transition_lab_order` and retain generated events.
- Dentist appointments have a database exclusion constraint preventing overlapping active appointments for the same dentist/practice. Cancelled and no-show rows do not reserve time.
- Tooth-surface findings have FDI/surface/finding/lifecycle validation. Completed work cannot be silently moved backwards; signed examination sessions are read-only. Session creation and signing use dedicated RPCs.
- Radiographs use a private Storage bucket and tenant-scoped Storage policies. A path must resolve to an active patient in the practice and an allowed clinical role. A radiograph attached to a signed/unavailable session is immutable.
- Invoice and treatment-plan chart links are guarded at the database boundary. A client-side pre-check alone is insufficient.
- Security-definer functions use a fixed `search_path` in the reviewed definitions; sensitive RPCs revoke public execution and grant only authenticated execution. Trigger-only functions in 0036–0037 explicitly revoke direct client invocation.
- Migration 0016 can fail if existing overlapping appointments are present; this is a staging migration precondition to verify, not a reason to alter production data blindly.
- Migration 0029 backfills chart sessions using the migration date while explicitly marking original exam dates unavailable; existing surface event snapshots remain unassigned. The Android migration must preserve this distinction.

### Complete Android model mapping status

The 38 SQL migrations are now reviewed, but the mapping is still **not migration-ready**. The Android model fields have been inventoried at a high level; a generated field-by-field matrix must still be written for every Kotlin data class and Firestore serializer, including nullability, defaults, units, enum translation, IDs, timestamps, author identity, immutable history and file bytes. In particular:

- Patient: `ageYears` cannot populate `date_of_birth`; `balanceDuePaise` must be reconciled against invoices/payments rather than copied as authoritative.
- Appointment: `doctorName`/chair text must be reconciled to a Supabase dentist UUID and any chair/branch metadata; compute end time from start plus duration using the original timezone semantics.
- Tooth chart: whole-tooth state and surface-level items are distinct; do not flatten them. Preserve dated sessions and signed state only where source facts support them.
- Notes: retain note IDs, parent lineage, authorship, signed state and chronology; SQL does not provide an ordinary update/delete path for clinical notes.
- Treatment plans and invoices: preserve source surface IDs, status/consent, generated tax math and submission idempotency. Do not infer a clinical source link when none was stored.
- Payments: reconcile every receipt/tender separately, including reversals and partial receipts, before creating invoice payment rows.
- Lab: preserve order state transitions and event history, not just current status.
- Inventory: no movement history can be derived from a lone current-stock balance.
- Patient files: migrate file bytes to private Storage and verify metadata/path access; a local URI is not a cloud file.
- Audit: do not manufacture Supabase user UUIDs for historical free-text actor names. Retain original actor text/time in a documented legacy metadata field or import report if identity cannot be verified.

### Staging workflow configuration review

The staging workflow on this branch checks that `STAGING_SUPABASE_URL`, `STAGING_SUPABASE_PUBLISHABLE_KEY` and `STAGING_SITE_URL` secrets are present, then injects them into the Next.js preview build. The workflow pins checkout to `feature/visual-clinical-workflow-guide` and deploys the preview Worker. Secret values are not exposed by this source review; their names do not identify the actual Supabase project, and this review does not prove which SQL migrations are applied in that project.

### Audit completion and remaining gates

- [x] Read all 38 SQL migration files from the PR branch.
- [x] Review table/column additions, checks, composite tenant foreign keys, indexes, triggers, RLS policies, grants, RPCs and private Storage rules present in those migrations.
- [x] Inspect the staging workflow's secret names and branch/hostname pinning without exposing secret values.
- [ ] Generate the complete Kotlin property ↔ Firestore field ↔ Supabase column/RPC mapping from all Android model and serialization code.
- [ ] Verify actual staging Supabase project identity and applied migration history with an authorized non-production account.
- [ ] Execute RLS/role tests against staging for each module and test API 24-compatible Android authentication/session handling.
- [ ] Implement a read-only comparison and migration dry-run with stable IDs, row counts, checksums, rejected-row report and rollback.
- [ ] Run synthetic end-to-end bidirectional tests across patients, appointments, chart sessions, notes, plans, invoices/payments, lab, inventory, radiographs, audit and staff roles.

**Decision:** retain the current Android Firebase/Firestore path and native Compose UI until the remaining mapping, staging authorization and acceptance gates pass. Do not merge PR #8, switch Android auth, run SQL migrations, migrate/delete patient records or deploy production as part of this audit.


## Detailed Android field map

The property-by-property Android Firestore → Supabase mapping is maintained in [`ANDROID_SUPABASE_FIELD_MAPPING.md`](./ANDROID_SUPABASE_FIELD_MAPPING.md). It covers the practice profile and all ten Firestore subcollections, field-level direct/transform/no-target decisions, UUID crosswalk requirements, missing-vs-default handling, timestamps, role mapping, immutable history, file bytes, and the explicit schema gaps that must be resolved before any writer is implemented.
