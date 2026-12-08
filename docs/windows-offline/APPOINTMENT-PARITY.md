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
- Appointment create/status changes/rescheduling and their audit entries are one transaction.
- Scheduled appointments can be rescheduled with branch, active dentist, India-local date/time, duration and reason revalidated inside an immediate transaction.
- Rescheduling rejects non-scheduled records and overlapping dentist bookings; a concurrent status change cannot be reported as a successful stale update.
- Appointment event history shows create, status-change and reschedule events with actor/time/details from clinic-scoped immutable audit records.

## Current UI

- Booking form with patient, branch, optional dentist, India-local date/time, duration and reason.
- Upcoming/recent schedule with patient, branch, dentist, duration and status.
- Reschedule form for scheduled appointments.
- Per-appointment audit timeline with actor and event details.
- Schedule filters for India-local inclusive date range, status, branch and patient ID/name/mobile (including +91/leading-zero formats), dentist or reason text.
- Quick Today, This week, This month and All dates windows; schedule entries are grouped by India-local calendar day.
- Interactive month grid with previous/next navigation, appointment counts and first two patient/time previews per day. Selecting a date opens that day's schedule.
- Role-aware read-only schedule for non-managers; booking/status controls are hidden for those roles.

## Remaining appointment parity

- Patient-detail appointment history.

- Staff provisioning so local dentist accounts can be assigned from the Team module.
- Reminders/WhatsApp integration and appointment notifications.
- Full role matrix tests against all current RLS policies and migration behavior.

All test appointments use synthetic clinic records.

## Latest verification

- Appointment service, test, Electron IPC, preload, bridge typing and desktop UI passed static JavaScript/contract checks at the latest change, including the interactive month grid and filter contract assertions.
- Added synthetic test cases for rescheduling success, dentist-overlap rejection, non-scheduled appointment rejection, event-history retrieval, date/status/branch/text filtering and invalid filter rejection.
- Added static UI/IPC contract checks for schedule filter controls, quick date windows and interactive month calendar.
- The latest PR GitHub Actions runs failed before steps were created (`steps: null`, no job logs); therefore the new runtime tests have not been executed and no Windows runtime pass is claimed.
- Historical run [48040411039](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48040411039) passed the earlier 32-test appointment smoke-test baseline; it predates rescheduling/history.
