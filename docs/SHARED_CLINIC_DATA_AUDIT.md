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
