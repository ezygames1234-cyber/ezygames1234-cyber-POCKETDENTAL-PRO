# Web workflow → offline service dependency map

**Source:** checked-in `web/src/app` at the Windows-offline branch snapshot reviewed on 2026-12-08.  
**Purpose:** identify the seams where current Next.js/Supabase workflows must be moved behind domain services. This is a first source pass, not a guarantee that every dynamic/indirect call has been discovered.

## Current application boundary

- Server actions/pages construct the Supabase server client and call Auth, PostgREST tables, RPCs and Storage directly.
- `dashboard-client.tsx` creates a browser Supabase client for sign-out. This is a separate client-side dependency to remove from the desktop renderer.
- Next.js redirects, revalidation and FormData are web interaction concerns; they must not leak into the domain service API.
- Recommended target: UI/form adapters → typed use cases → repository ports → Supabase adapter (PWA) or SQLite/filesystem adapter (Windows). Electron renderer calls a narrow allow-listed IPC API; it never receives database credentials or arbitrary SQL access.

## Command and query map

| Domain | Current entry points / actions | Current persistence dependencies | Offline use-case boundary |
|---|---|---|---|
| Authentication / clinic context | login, forgot/reset password, middleware, setup, dashboard sign-out | Supabase Auth, `practice_members`, `practices`, `branches` | `AuthenticateLocalUser`, `SignOut`, `GetActiveClinicContext`, `ProvisionLocalClinic`; no Google provider |
| Patients | `registerPatient`, patient list/detail pages | `patients`, `practice_members`, `branches`, `audit_logs` | `RegisterPatient`, `SearchPatients`, `GetPatientWorkspace`, `ArchivePatient`; clinic-scoped duplicate check and patient-code allocation |
| Appointments | `createAppointment`, `updateAppointmentStatus`, appointments page | `appointments`, `patients`, `branches`, `practice_members`, `audit_logs` | `BookAppointment`, `ChangeAppointmentStatus`, `ListAppointments`; stable submission key, dentist overlap, clinic timezone |
| Whole-tooth chart | `saveToothState` | `tooth_states`, `practice_members`, `patients`, `audit_logs` | `UpsertWholeToothState`; FDI/dentition vocabulary and clinician authorization |
| Surface FDI chart | `saveToothSurfaceItem` | `tooth_surface_items`, `tooth_surface_item_events`, `tooth_chart_sessions`, `practice_members`, `patients`, audit log | `SaveSurfaceFinding`; anatomy validation, session lock, lifecycle guard, immutable event append |
| Dated chart sessions | `createToothChartSession`, `signToothChartSession` | `tooth_chart_sessions`, `tooth_surface_items`, `audit_logs` | `CreateExamination`, `CopyForwardExamination`, `SignExamination`; atomic copy and signed freeze |
| Clinical notes | `addClinicalNote`, clinical-records page | `clinical_notes`, `patients`, `practice_members`, `audit_logs` | `AppendClinicalNote`, `ListClinicalNotes`; append-only and clinical role matrix |
| Radiographs / RVG | `uploadPatientRadiograph`, patient detail page | `patient_radiographs`, `tooth_chart_sessions`, private `pocketdental-rvg` storage, `audit_logs` | `ImportRadiograph`, `ListRadiographs`, `ReadRadiograph`, explicit retention; file validation and crash-safe metadata/file consistency |
| Treatment plans | `createTreatmentPlan`, `advanceTreatmentSitting` | `treatment_plans`, `tooth_surface_items`, `patients`, `practice_members`, `audit_logs` | `CreateTreatmentPlan`, `RecordTreatmentSitting`; idempotency, PLANNED-source match, consent, compare-and-set |
| Billing | `createInvoice`, `recordInvoicePayment`, billing page | `invoices`, `invoice_payments`, `patients`, chart-source RPC, `audit_logs` | `IssueInvoice`, `ReceivePayment`, `GetInvoiceChartContext`; integer paise, atomic payment, immutable source, no overpayment |
| Inventory | `createInventoryItem`, `createInventorySupplier`, `recordInventoryMovement` | `inventory_items`, `inventory_suppliers`, `inventory_movements`, `audit_logs` | `CreateStockItem`, `CreateSupplier`, `RecordStockMovement`; three-decimal quantity and serialized stock ledger |
| Laboratory | `createLabOrder`, `updateLabOrderStatus`, laboratory page | `lab_orders`, `lab_order_events`, `patients`, `branches`, `audit_logs` | `CreateLabOrder`, `TransitionLabOrder`; multi-work-type text, explicit state graph, immutable event |
| Team and access | `inviteTeamMember`, `updateTeamMember`, team page | `practice_members`, `practice_invitations`, Supabase Auth Admin, `audit_logs` | `CreateLocalStaffUser`, `ChangeLocalStaffRole`, `DeactivateLocalStaff`; owner/admin restrictions and audit |
| Settings | `updateClinicName`, `addBranch` | `practices`, `branches`, `practice_members`, `audit_logs` | `UpdateClinicProfile`, `CreateBranch`; owner/admin authorization |
| Reports | reports page | domain tables and aggregates | `BuildOperationalReports`; deterministic local queries and India-time reporting |
| Dashboard | dashboard server page + client | patients, appointments, memberships, Supabase Auth sign-out | `GetDashboardSummary`, `SignOut`; offline counts and schedules |

## Specific implementation hazards found in current source

1. **Client-side Supabase use:** dashboard sign-out calls `createClient().auth.signOut()` in the browser. Desktop renderer should call a narrow local sign-out IPC command instead.
2. **Audit writes are often separate requests:** patient registration, appointment changes, invoice creation/payment, stock movement and other actions commonly perform the domain write then a separate audit insert. Local edition should commit audit and domain change in the same SQLite transaction.
3. **Pre-checks are not the final guard:** appointments, invoice payments, chart-source links, stock movements and treatment progression perform application checks. Preserve database-level invariants in local transactions; do not rely on these pre-checks alone.
4. **Appointment conflict check is race-prone by itself:** the SQL exclusion constraint is authoritative. Local booking needs a serialized transaction or equivalent uniqueness/overlap guard.
5. **Payment pre-read is race-prone by itself:** the SQL payment trigger locks invoice and applies receipt atomically. Local implementation must do the same.
6. **Treatment sitting uses compare-and-set:** current action predicates update on expected status, completed count and consent. Keep stale-form protection.
7. **Radiograph upload spans two systems:** upload object first, then metadata; cleanup is attempted on metadata failure and can itself fail. Local import must use a staging filename + atomic rename/transaction journal and recovery scan.
8. **Signed URLs are a hosted-storage mechanism:** local edition should use authorized file handles/IPC streams, not leak arbitrary filesystem paths into renderer.
9. **Multi-clinic assumptions:** some actions use first active membership; others accept explicit practice ID and search up to 100 memberships. Initial Windows release is one PC per clinic, but local context must still bind every command to the selected clinic and avoid accidental cross-clinic operations.
10. **Next.js-specific control flow:** `redirect`, `revalidatePath`, `FormData` and server components must be replaced by presentation-neutral typed result/error contracts; they are not part of the offline domain layer.

## Service/API design rule

Every command should accept a typed input, derive the current actor from trusted local session state (never from a renderer-supplied actor ID), validate clinic membership and role, perform one transaction, append audit/history events, and return a typed result. Query APIs should accept clinic-scoped filters and enforce authorization internally.

Suggested shared interfaces:
- `AuthRepository`, `ClinicRepository`, `PatientRepository`, `AppointmentRepository`
- `ClinicalChartRepository`, `ClinicalNoteRepository`, `RadiographRepository`
- `TreatmentPlanRepository`, `BillingRepository`, `InventoryRepository`, `LaboratoryRepository`
- `AuditRepository`, `BackupRepository`, `SyncOutboxRepository`, `LicenceRepository`

Do not implement the SQLite schema by mechanically translating Supabase tables. First define transaction boundaries, actor/role rules, immutable events, local file metadata and sync semantics, then freeze the schema and migrations.
