# Patient registration parity — Windows offline POC

**Reviewed against:** `web/supabase/migrations/0004_patient_registration.sql` and `web/src/app/patients/actions.ts`.  
**Local implementation:** `desktop/migrations/0001_local_foundation.sql`, `0002_patient_registration_parity.sql`, `src/patient-service.cjs`.

## Field mapping

| Existing web field | Windows local field | POC behavior |
|---|---|---|
| `full_name` | `patients.full_name` | Required, trimmed, whitespace-normalized |
| `phone` | `patients.phone`, `phone_normalized` | Digits only, 10–13 digits |
| `date_of_birth` | `patients.date_of_birth` | Optional ISO date; invalid/future dates rejected |
| `gender` | `patients.gender` | Required: Male, Female, Other, Prefer not to say |
| `address` | `patients.address` | Optional, max 500 chars |
| `emergency_contact` | `patients.emergency_contact` | Optional, max 120 chars |
| `phone_relation_label` | `patients.phone_relation_label` | Defaults to Self, max 40 chars |
| `branch_id` | `patients.branch_id` | Validated against an active branch in the current clinic |
| `medical_alerts` | `patients.medical_alerts_json` | JSON array; max 20 alerts |
| `whatsapp_opt_out` | `patients.whatsapp_opt_out` | Local opt-out checkbox; defaults false |
| generated `patient_code` | `patients.patient_code` | Clinic-scoped `PD-XXXXXXXX` code |
| `archived_at` | `patients.archived_at` | Schema field exists; archive UI/service not yet implemented |

## Authorization and duplicate safeguards

- Registration roles mirror the current server action: owner, admin, dentist, assistant and receptionist.
- The local session determines the single active clinic; renderer input cannot select another clinic.
- The default clinic bootstrap creates a Main Branch. The PWA allows an unassigned branch; the POC currently defaults to Main Branch unless a branch is explicitly selected.
- Duplicate detection matches same clinic + normalized full name + normalized phone. Different family-member names may share a phone number.
- A partial unique index protects against concurrent duplicate submissions; an insert trigger verifies that the branch is active and belongs to the same clinic.
- Patient row and `PATIENT_REGISTERED` audit event commit in one SQLite transaction.

## Remaining patient parity work

- Edit patient, archive/restore, patient detail page and search/filter.
- Full import/export and migration from existing Supabase clinics.
- Branch management, branch transfer and historical branch attribution.
- Duplicate warning UX that can open the existing record instead of only showing an error.
- Audit history UI and field-level change history.
- Compare exact date parsing/timezone and all validation edge cases with the web app.
- Automated PWA regression test remains separate; the PWA itself is not modified by this branch.

All Windows tests use synthetic clinic and patient fixtures. Do not enter real patient information into the POC.
