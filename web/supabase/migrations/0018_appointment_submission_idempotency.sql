-- POCKETDENTAL PRO: make appointment creation idempotent per booking form submission.
-- Existing appointments remain untouched; NULL keys are allowed for historical rows.
alter table public.appointments
  add column if not exists submission_key uuid;

create unique index if not exists appointments_practice_submission_key_uidx
  on public.appointments (practice_id, submission_key)
  where submission_key is not null;
