# Appointment parity — Windows offline POC

**Reviewed against:** `web/src/app/appointments/actions.ts`, `web/src/app/appointments/page.tsx`, and migrations `0016_dentist_appointment_overlap_guard.sql`, `0017_appointment_write_grants.sql`, `0018_appointment_submission_idempotency.sql`.  
**Local implementation:** `desktop/migrations/0004_appointments.sql`, `src/appointment-service.cjs`.

## Implemented

- Clinic-scoped patient, branch and optional dentist references.
- Booking roles match the web action: owner, admin, dentist and receptionist.
- Appointment schedule can be read by all active clinic roles; write controls are restricted to the booking roles.
- Duration options: 15, 20, 30, 45, 60 and 90 minutes.
- `datetime-local` is interpreted in Asia/Kolkata (UTC+05:30); past times beyond the five-minute tolerance are rejected.
- Status values: scheduled, arrived, in_treatment, completed, no_show and cancelled.
- Submission UUID is unique per clinic. Repeated form submission returns the original appointment instead of duplicating it.
- Dentist must be an active dentist membership in the same clinic.
- Half-open overlap rule rejects intersecting dentist appointments; back-to-back appointments are allowed. Cancelled and no-show appointments release the slot.
- Overlap is checked inside an immediate SQLite transaction and again by database triggers.
- Patient/branch/dentist same-clinic checks are database-enforced.
- Appointment create/status changes and their audit entries are one transaction.

## Current UI

- Booking form with patient, branch, optional dentist, India-local date/time, duration and reason.
- Upcoming/recent schedule with patient, branch, dentist, duration and status.
- Role-aware read-only schedule for non-managers; booking/status controls are hidden for those roles.

## Remaining appointment parity

- Calendar/day/week views, search/filter and patient detail appointment history.
- Appointment edit/reschedule and cancellation workflows beyond status changes.
- Staff provisioning so local dentist accounts can be assigned from the Team module.
- Reminders/WhatsApp integration and appointment notifications.
- Full role matrix tests against all current RLS policies and migration behavior.

All test appointments use synthetic clinic records.

## Latest verification

Windows CI [48040411039](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48040411039) passed 32/32 tests. The actual Electron main-process smoke test created and persisted a clinic, patient, clinical note and appointment, verified idempotent booking replay and appointment status update, and checked the encrypted database/audit records after shutdown.
