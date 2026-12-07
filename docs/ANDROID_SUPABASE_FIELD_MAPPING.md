# Android Firestore → Supabase field mapping (source audit)

Date: 2026-12-07  
Branch: `feature/android-shared-workspace`  
Scope: static source review of Android `ClinicModels.kt`, `ClinicRepository.kt`, Firebase session manager and the 38 SQL migrations. No live backend, user record, Storage object or database row was accessed or modified.

## 1. Source identity and collection layout

Android currently authenticates through Firebase anonymous auth. Its Firestore root is:

`users/{firebaseUid}`

Profile document: `users/{firebaseUid}`

Subcollections observed in `ClinicRepository`:
- `patients`
- `appointments`
- `toothStates`
- `treatmentPlans`
- `clinicalNotes`
- `payments`
- `labCases`
- `inventoryItems`
- `patientFiles`
- `auditLogs`

The Firebase UID is not a Supabase Auth UUID. SQL uses UUID primary keys and `practice_id` tenancy; most Firestore document IDs are prefixed random strings (for example `pat_`, `appt_`, `plan_`, `note_`, `pay_`, `lab_`). IDs cannot be copied into UUID primary-key columns. A stable old-ID → new-UUID crosswalk and source metadata are required for every entity and relationship. Do not derive UUIDs from names or phone numbers.

## 2. Property-level mapping

Legend:
- **Direct**: semantic match exists; still validate nullability, ID and role constraints.
- **Transform**: requires a deterministic conversion or reconciliation.
- **No target**: no equivalent target column identified in the reviewed schema; retain in a reviewed extension/legacy crosswalk, not silently discard.
- **Do not infer**: the source value is insufficient to populate the SQL field.

### PracticeProfile → practices + practice_members + branches

| Android property | Supabase destination | Rule |
|---|---|---|
| `id` / Firestore profile document ID | No direct target | This is currently the Firebase UID document key, not the practice UUID. Resolve/create the correct practice only through trusted provisioning. |
| `userId` | `practice_members.user_id` | Transform only after Firebase identity is linked to the same verified Supabase user. Never equate the two UIDs. |
| `clinicName` | `practices.name` | Direct text after explicit confirmation; model constructor has a demo default, so distinguish absent from stored. |
| `activeBranchId` | `branches.id` | No direct mapping: Android uses slug-like text, SQL uses UUID. Use a crosswalk. |
| `activeBranchName` | `branches.name` | Candidate text match only; disambiguate duplicate branch names within a practice. |
| `branches: List<String>` | multiple `branches` rows | Transform each branch into a row with practice UUID and preserve source list order in migration metadata if relevant. |
| `activeRole` | `practice_members.role` | Explicit reviewed mapping required. Android OWNER must not silently map to owner/admin; RECEPTION→receptionist, DENTIST→dentist, ASSISTANT→assistant, ACCOUNTANT→accountant only after confirming authority semantics. |
| `upiId` | No destination in reviewed `practices` schema | Preserve only in an approved extension/config store; do not put it in an unrelated field. |
| `gstin` | No destination in reviewed `practices` schema | Same: explicit schema extension or retain in legacy export. |
| `seeded` | No business-data target | Internal initialization marker; do not migrate as clinic data. |
| `createdAt`, `updatedAt` | `practices.created_at`; branch/member timestamps where available | Timestamp conversion only when source value is genuinely stored. SQL may use server defaults; preserve original timestamps in migration metadata if exact history matters. |

### Patient → patients

| Android property | Supabase column | Rule |
|---|---|---|
| `id` | `patients.id` | Transform prefixed Firestore ID to UUID and record crosswalk. |
| `userId` | `practice_id` via membership | Not a direct field. Resolve tenant from a verified member/practice link. |
| `branchId` | `branch_id` | Slug-to-UUID crosswalk; nullable SQL branch only if source branch is genuinely absent. |
| `clinicCode` | `patient_code` | Direct candidate; enforce uniqueness policy and preserve original code. |
| `fullName` | `full_name` | Direct. |
| `primaryPhone` | `phone` | Direct after normalization; preserve original representation if normalization changes it. |
| `phoneRelationLabel` | No target | Retain in a reviewed extension/legacy metadata; do not overwrite phone. |
| `ageYears` | No direct target | **Do not infer `date_of_birth` from age.** Keep age as legacy source data unless a dedicated age-at-registration field is added. |
| `gender` | `gender` | Direct text only after accepted-value review. |
| `address` | No column in reviewed initial patients table | Requires explicit schema extension or legacy metadata; do not store in notes without approval. |
| `emergencyContact` | No column in reviewed initial patients table | Requires explicit schema extension/legacy metadata. |
| `medicalAlerts` | `medical_alerts` text[] | Direct list after validation. |
| `whatsappOptOut` | No column identified | Must be preserved in an explicit extension; it is a consent/preference and must not be dropped. |
| `balanceDuePaise` | Derived from `invoices.paid_paise` and receipts, not a patients column | Reconcile against all invoices and payments; never copy cached balance as authoritative. |
| `createdAt` | `patients.created_at` | Preserve if source timestamp exists; otherwise report unknown and allow documented server import timestamp. |
| `updatedAt` | No `patients.updated_at` in the reviewed base schema | No direct target; add reviewed column or preserve source timestamp in migration metadata. |

### Appointment → appointments

| Android property | Supabase column | Rule |
|---|---|---|
| `id` | `appointments.id` | UUID crosswalk. |
| `userId` | `practice_id` via verified membership | Not a direct field. |
| `branchId` | `branch_id` | Resolve slug to branch UUID. |
| `patientId` | `patient_id` | Resolve patient UUID using crosswalk; enforce same practice. |
| `patientName`, `patientPhone` | No appointment columns in base schema | Denormalized snapshots; compare with linked patient and retain only in legacy metadata if values differ. |
| `doctorName` | `dentist_user_id` plus no guaranteed name snapshot | Requires explicit mapping to a verified Supabase auth user. Do not create staff identities from text names. |
| `chairName` | No column in base appointments table | Requires reviewed schema extension or preserve as legacy metadata. |
| `startsAtEpochMs` | `starts_at` | Convert milliseconds to timezone-aware timestamp, preserving intended clinic timezone and offset. |
| `durationMinutes` | `ends_at` derived from start + duration | Calculate end deterministically; validate positive duration and dentist overlap constraints. |
| `status` | `status` | Map uppercase Android values to lowercase SQL check values: SCHEDULED→scheduled, ARRIVED→arrived, IN_TREATMENT→in_treatment, COMPLETED→completed, NO_SHOW→no_show, CANCELLED→cancelled. |
| `arrivedAtEpochMs` | No column in base schema | Add explicit column or retain in migration metadata; zero means unset, not Unix epoch. |
| `chiefComplaint` | `reason` | Direct semantic mapping after length validation. |
| `conflictOverrideReason` | No column in base schema | Preserve in explicit extension/legacy metadata; don't discard audit context. |
| `notes` | No column in base schema | Requires extension or explicit documented retention. |
| `createdAt` | `created_at` | Preserve original timestamp when present. |
| `updatedAt` | No `appointments.updated_at` in initial schema | Extension or migration metadata required. |

### ToothState → tooth_states (not surface chart)

| Android property | Supabase column | Rule |
|---|---|---|
| `id` | `tooth_states.id` | UUID crosswalk; Firestore deterministic document ID is not a UUID. |
| `userId` | `practice_id` via membership | Not a direct field. |
| `patientId` | `patient_id` | UUID crosswalk; same-practice FK. |
| `dentitionType` | `dentition_type` | Direct enum after exact FDI validation. |
| `fdiCode` | `fdi_code` | Direct string; SQL validates adult 11–48 and primary 51–85. |
| `conditionCode` | `condition_code` | Direct enum: HEALTHY/CARIES/RCT/CROWN/FILLING/EXTRACTED/IMPLANT/WATCH. |
| `surfaceNotes` | `surface_notes` | Direct text; this does not populate individual surface findings. |
| `updatedBy` | `updated_by` | Source is a free-text name; SQL requires auth UUID. Map only when verified; otherwise preserve text as legacy actor metadata and do not fabricate UUID. |
| `createdAt`, `updatedAt` | `created_at`, `updated_at` | Preserve if real source timestamps exist. |

The separate SQL `tooth_surface_items`, `tooth_surface_item_events`, and `tooth_chart_sessions` are richer than Android's one-row-per-tooth `ToothState`. Do not manufacture surfaces, findings, examination sessions, event history, or signed states from a whole-tooth condition.

### TreatmentPlan → treatment_plans

| Android property | Supabase column | Rule |
|---|---|---|
| `id` | `id` | UUID crosswalk. |
| `userId` | `practice_id` via membership | Resolve verified tenant. |
| `branchId` | `branch_id` | UUID crosswalk. |
| `patientId` | `patient_id` | UUID crosswalk. |
| `patientName` | No column | Redundant snapshot; reconcile with patient and retain differing legacy value in metadata. |
| `doctorName` | `doctor_name` | Direct text candidate; preserve text, no auth identity field exists here. |
| `title` | `title` | Direct, SQL length 2–160. |
| `fdiCode` | `fdi_code` | Direct only when valid; Android fallback "Full" is not a valid tooth code and needs a documented non-tooth representation or rejection report. |
| `procedureName` | `procedure_name` | Direct, SQL length 2–120. |
| `unitFeePaise` | `unit_fee_paise` | Direct integer paise, bounded by SQL check. |
| `gstBps` | `gst_bps` | Direct basis points, bounded 0–2800. |
| `sittingsPlanned` | `sittings_planned` | Direct, 1–50. |
| `sittingsCompleted` | `sittings_completed` | Direct, must not exceed planned. |
| `status` | `status` | Direct enum PROPOSED/ACTIVE/COMPLETED; consent consistency must be validated. |
| `consentSignedBy` | `consent_signed_by` | Direct text; preserve only explicit value. |
| `consentSignedAtEpochMs` | `consent_signed_at` | Convert milliseconds to timestamptz; 0 means unset/null, not epoch. |
| `createdAt` | `created_at` | Direct timestamp if present. |
| `updatedAt` | `updated_at` | Direct timestamp if present. |
| derived `gstPaise`, `totalWithGstPaise` | No stored columns; SQL derives billing totals separately | Do not duplicate derived properties as independent facts. |
 
SQL additionally requires `created_by` auth UUID, which has no direct Android property. Resolve only through verified actor identity; otherwise quarantine for review.

### ClinicalNote → clinical_notes

| Android property | Supabase column | Rule |
|---|---|---|
| `id` | `id` | UUID crosswalk. |
| `userId` | `practice_id` via membership | Tenant resolution only. |
| `patientId` | `patient_id` | UUID crosswalk. |
| `appointmentId` | No `appointment_id` column in reviewed clinical_notes table | Preserve relationship in an approved extension or legacy crosswalk; do not silently discard. |
| `authorName` | `author_user_id` | Not directly mappable: SQL requires auth UUID; text name is insufficient. Preserve original name as legacy actor metadata. |
| `subjective`, `objective`, `assessment`, `planText` | same snake_case columns | Direct content mapping. |
| `rxSummary` | `prescription_summary` | Direct. |
| `signed` | `signed` | Direct boolean, but confirm signing timestamp/identity are not available in this Android model. |
| `parentNoteId` | No parent-note column in reviewed SQL schema | Preserve lineage in a reviewed extension/crosswalk; do not flatten addenda. |
| `createdAt` | `created_at` | Direct timestamp if present. |
| `updatedAt` | No `updated_at` in append-only SQL notes table | Preserve in migration metadata; notes are append-only. |

SQL requires `author_user_id` and at least one non-empty clinical content field. Existing Android notes with all text blank or unknown author must be quarantined/reconciled, not inserted with a fake author.

### PaymentRecord → invoices + invoice_payments (not one-to-one)

| Android property | Supabase destination | Rule |
|---|---|---|
| `id` | invoice ID and receipt mapping | One Android document combines invoice and tender data; create stable crosswalk(s) for invoice UUID and each receipt UUID. |
| `userId` | `practice_id` via membership | Resolve verified tenant. |
| `branchId` | `invoices.branch_id` | UUID crosswalk. |
| `patientId` | `invoices.patient_id` | UUID crosswalk. |
| `patientName` | No SQL invoice column | Redundant snapshot; reconcile with patient. |
| `invoiceNumber` | `invoices.invoice_number` | Direct candidate; enforce unique per practice and 3–40 char constraint. |
| `receiptNumber` | No dedicated receipt-number column | Preserve in an approved receipt metadata extension or external crosswalk. |
| `description` | `invoices.description` | Direct; SQL 2–300 chars. |
| `subtotalPaise` | `invoices.subtotal_paise` | Android code subtracts discount before computing tax; reconstruct SQL subtotal as taxable base only if verified semantics are consistent, otherwise record discount separately in an extension. Do not double-subtract. |
| `discountPaise` | No column in reviewed invoices schema | Requires approved schema extension/metadata. |
| `gstPaise` | `invoices.tax_paise` (generated) | Recompute via SQL formula from subtotal and GST basis points; compare to source value and report any rounding discrepancy. Never insert generated column. |
| `totalPaise` | `invoices.total_paise` (generated) | Generated from subtotal and GST; compare source total; do not insert. |
| `cashPaise`, `upiPaise`, `cardPaise` | one or more `invoice_payments.amount_paise/method` rows | Split into separate tender rows. Preserve UPI reference; methods CASH/UPI/CARD. |
| `upiRef` | `invoice_payments.reference` | Apply to UPI receipt row only. |
| `status` | invoice status and payment rows | Map DUE/PARTIAL/PAID carefully to ISSUED/PARTIALLY_PAID/PAID after recomputing actual balance. REVERSED has no direct invoice status equivalent. |
| `dueDateEpochMs` | `invoices.due_date` | Convert to date in intended clinic timezone; zero/unset means NULL. |
| `collectedBy` | `invoice_payments.received_by` | Free-text name is not an auth UUID. Verify identity or quarantine actor mapping; preserve original label in metadata. |
| `reversed`, `reversesPaymentId`, `reversalReason` | No direct reversal table/columns identified | Must design and approve a reversal/credit-note ledger before migrating reversed records. Do not erase or simulate reversals as zero payments. |
| `createdAt` | invoice and receipt timestamps | One combined Firestore timestamp cannot prove separate receipt times for multiple tenders; preserve source timestamp and document granularity limitation. |
| `updatedAt` | No invoice updated_at in base schema | Preserve in migration metadata or reviewed extension. |

Critical: SQL requires each invoice to start with `paid_paise=0` and status `ISSUED`; receipt rows trigger balance/status updates. A direct invoice insert with copied paid balance is rejected. SQL disallows over-collection and payments against VOID invoices. Discount, receipt number and reversal handling remain schema gaps.

### LabCase → lab_orders + lab_order_events

| Android property | Supabase destination | Rule |
|---|---|---|
| `id` | `lab_orders.id` | UUID crosswalk. |
| `userId` | `practice_id` via membership | Resolve verified tenant. |
| `branchId` | `branch_id` | UUID crosswalk. |
| `patientId` | `patient_id` | UUID crosswalk. |
| `patientName` | No column | Reconcile with linked patient; preserve snapshot if it differs. |
| `fdiCode` | `tooth_code` | Direct candidate; SQL max length 12; validate actual FDI semantics. |
| `vendorName` | `lab_name` | Direct. |
| `workType` | `work_type` | Direct; current SQL allows 2–500 characters after migration 0038. |
| `shade` | `shade` | Direct. |
| `sentAtEpochMs` | No exact sent_at column in base lab_orders | `created_at` is not necessarily sent time; preserve separately in extension/event metadata. |
| `dueAtEpochMs` | `due_date` | Convert to date in clinic timezone; source time-of-day is lost by SQL date. |
| `status` | `status` | Android has SENT/RECEIVED/FITTED only; SQL also supports DRAFT/CANCELLED. Map current state; create historical events only when source history exists. |
| `notes` | `notes` | Direct after length validation. |
| `createdAt`, `updatedAt` | same columns | Direct if source values exist. |

SQL requires `order_number`, `created_by` and a valid status. Android has no explicit order number/creator UUID; derive an order number only under a documented deterministic import policy, and do not fabricate creator identity. SQL event rows are append-only and status changes must use `transition_lab_order`.

### InventoryItem → inventory_items (+ inventory_movements)

| Android property | Supabase column | Rule |
|---|---|---|
| `id` | `inventory_items.id` | UUID crosswalk. |
| `userId` | `practice_id` via membership | Resolve verified tenant. |
| `branchId` | `branch_id` | UUID crosswalk. |
| `name` | `item_name` | Direct. |
| `category` | `category` | Direct after SQL length checks; Android default category may be synthetic if field absent. |
| `unit` | `unit` | Direct after SQL length checks. |
| `currentQty` | `current_stock` | Numeric transform; Android integer quantity cannot represent fractional units. Seed initial stock only with a clearly labelled opening-balance movement and explicit actor/approval; do not invent purchases. |
| `minThresholdQty` | `reorder_level` | Numeric transform; SQL supports 3 decimal places. |
| `createdAt`, `updatedAt` | `created_at`; no updated_at in base inventory_items | Preserve source updated time in extension/metadata if required. |

SQL inventory changes flow through immutable `inventory_movements` with type, positive quantity, optional unit cost, supplier, reference, notes and actor UUID. Android's `adjustInventoryQty` overwrites current quantity and writes audit text, not movement detail. The exact movement type, quantity, unit cost and supplier cannot be reconstructed from a current quantity delta unless source audit data proves it. Do not manufacture detailed movement history.

### PatientFile → patient_radiographs + private Storage

| Android property | Supabase destination | Rule |
|---|---|---|
| `id` | `patient_radiographs.id` | UUID crosswalk. |
| `userId` | `practice_id` via membership | Resolve verified tenant. |
| `patientId` | `patient_id` | UUID crosswalk. |
| `fileName` | storage object metadata / radiograph metadata | Preserve original filename; validate allowed type and naming. |
| `fileType` | radiograph kind/type | Map INTRAORAL/OPG_XRAY/RVG only if SQL accepted type matches; CONSENT is not a radiograph and needs a separate consent document design. |
| `localUri` | private Storage object bytes/path | Not directly portable. Resolve access to the actual bytes on source device; a missing local file blocks migration. |
| `sizeBytes` | object metadata / storage size | Verify uploaded byte count, not only declared metadata. |
| `notes` | metadata notes if supported | Verify exact target column and length in deployed schema. |
| `createdAt`, `updatedAt` | metadata timestamps | Preserve if real source timestamps exist. |

The reviewed migrations create private bucket `pocketdental-rvg` and tenant-scoped policies. Uploads must follow the expected practice/patient path and access policies. Do not expose public URLs. Patient hard-delete restrictions and examination-session linkage must be preserved.

### AuditLog → audit_logs

| Android property | Supabase destination | Rule |
|---|---|---|
| `id` | No direct match | Android string ID vs SQL generated bigint identity. Preserve source ID in `details` or an approved migration crosswalk. |
| `userId` | `practice_id` via membership | Resolve verified tenant. |
| `branchId` | No branch column in base `audit_logs` | Retain in `details` or reviewed extension. |
| `actorRole` | `details` metadata | SQL audit actor is a Supabase auth UUID, not role text. |
| `action` | `action` | Direct after normalization/length review. |
| `entityType` | `entity_type` | Direct. |
| `entityId` | `entity_id` UUID | Firestore prefixed IDs cannot be cast; map through crosswalk or keep source ID in details. |
| `summary`, `reason` | `details` JSONB | Preserve as structured metadata. |
| `createdAt` | `created_at` | Preserve source time; do not replace with import time. |

SQL audit `actor_user_id` is nullable but must not be assigned an invented identity. Existing source free-text actor names/roles belong in details when identity is unverified.

## 3. Cross-cutting data integrity gates

1. **Missing-vs-default:** Kotlin model constructors supply defaults such as sample clinic/doctor names, age 30, gender Female, chair 1, shade A2, category Consumables, minimum stock 5, and actor labels. Firestore deserialization can apply these when fields are absent. The migration must inspect raw Firestore document field presence, not just deserialized Kotlin objects. Never treat a constructor default as a source fact.
2. **Timestamps:** Firestore `Timestamp` fields and integer epoch-millisecond fields are distinct. Preserve exact source precision/timezone where available. Zero epoch values are unset sentinels in several fields, not actual dates.
3. **IDs and relationships:** Preserve every source ID in a crosswalk; generate new UUIDs once and reuse them for all foreign keys. Keep practice and branch references within the same practice.
4. **Roles:** Android UI role booleans are not the SQL authorization policy. Supabase RLS is authoritative. Require a reviewed OWNER mapping and test each PWA role against each module.
5. **History:** Clinical notes, payments, lab transitions, inventory movements, tooth-surface events and audit data cannot be flattened to latest-state rows.
6. **Storage:** Local URIs must be checked for accessible bytes. Metadata without bytes is not a successful migration.
7. **Financial reconciliation:** Recompute invoices and payment balances from itemized receipts; preserve discount, partial tender, UPI reference and reversal facts. Stop on any mismatch.
8. **No live writes:** All transformations first run in a deterministic offline dry-run with counts, checksums, row-level rejects and rollback plan.

## 4. Explicit schema gaps to resolve before coding a writer

- Practice GSTIN and UPI ID.
- Patient address, emergency contact, phone relation label, WhatsApp opt-out, age-only legacy value, and patient updated timestamp.
- Appointment chair, arrived timestamp, override reason, notes and updated timestamp.
- Clinical note appointment link, parent note lineage, free-text author name and updated timestamp.
- Invoice discount, receipt number, reversal linkage/reason, collector label and invoice updated timestamp.
- Lab sent timestamp/time-of-day and verified creator/order number.
- Inventory opening balance and historical movement details/supplier/cost/actor.
- Consent files (currently mixed into Android PatientFile types).
- Legacy actor identity mapping for tooth-state and audit rows.
- Stable source ID crosswalk for every Firestore document.

These gaps require either explicit reviewed SQL extensions, a dedicated legacy-import metadata table, or a documented export-only disposition. Do not repurpose unrelated columns.

## 5. Recommended next engineering step

Implement a **read-only migration planner** that:
- Reads raw Firestore documents and checks field presence (not Kotlin constructor defaults).
- Resolves a verified practice/member/branch mapping.
- Produces proposed UUID crosswalks deterministically and reuses them on rerun.
- Emits one mapping result per entity with `READY`, `REVIEW_REQUIRED`, or `REJECTED`.
- Reports missing required SQL values, role/auth identity gaps, schema gaps, invalid enums, date/amount mismatches and unavailable file bytes.
- Computes per-collection counts and content checksums.
- Does not call Supabase insert/update/delete, does not upload files, and cannot modify Firestore.
- Has fixture tests for empty fields, missing fields/defaults, duplicate IDs, cross-practice links, partial payments, reversals, invalid FDI, missing author UUID, and absent file bytes.

Only after the read-only planner is validated should the team design the reviewed schema extensions and authenticated staging writer. No production migration or backend switch is authorized by this document.


## Identity, membership and staff attribution reconciliation

The Android application currently uses Firebase anonymous authentication. The Firebase UID on PracticeProfile and the userId fields in Firestore documents are not Supabase auth.users UUIDs. No identity equivalence or cross-provider account linking is assumed.

The offline planner now requires an explicit Firebase UID → Supabase Auth UUID crosswalk for any populated owner/actor field. Each mapping must be a valid UUID, have a trusted membership-verification marker and a non-empty verification reference. Duplicate Supabase UUID assignments are rejected. This is an input review gate only; it does not query Supabase or prove a live membership.

The Android PracticeProfile.activeRole is a UI role string. Supabase practice_members.role is a separate tenant membership authorization. A reviewed explicit role mapping is required; OWNER is not automatically interpreted as SQL owner or admin. Actual membership creation/role management remains subject to trusted provisioning and the controlled SQL/RPC model.

Display labels such as doctorName, authorName, updatedBy and collectedBy are not Auth identities. They cannot populate appointments.dentist_user_id, clinical author IDs, invoice created_by, lab created_by or inventory created_by without a verified identity match. The Android source has no staff membership subcollection in its current model; staff identities and their active membership state therefore remain an explicit migration dependency.
