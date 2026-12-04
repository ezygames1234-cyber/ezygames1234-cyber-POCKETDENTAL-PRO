-- Idempotency key prevents duplicate treatment plans when a form is submitted twice.
alter table public.treatment_plans
  add column if not exists submission_key uuid;

create unique index if not exists treatment_plans_practice_submission_key_uidx
  on public.treatment_plans(practice_id, submission_key)
  where submission_key is not null;

grant insert(submission_key) on public.treatment_plans to authenticated;
