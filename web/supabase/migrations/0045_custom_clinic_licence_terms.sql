-- Allow platform administrators to assign licences from a chosen start date
-- using either fixed calendar-month terms or an exact custom number of days.
alter table public.practice_licenses
  add column if not exists plan_days integer;

alter table public.practice_licenses
  drop constraint if exists practice_licenses_plan_months_check,
  drop constraint if exists practice_licenses_check;

alter table public.practice_licenses
  add constraint practice_licenses_term_check
  check (
    (plan_months is null and plan_days is null and starts_at is null and expires_at is null)
    or
    (
      starts_at is not null
      and expires_at is not null
      and expires_at > starts_at
      and (
        (plan_months is not null and plan_months in (3, 6, 9, 12) and plan_days is null)
        or
        (plan_months is null and plan_days is not null and plan_days between 1 and 3650)
      )
    )
  );

comment on column public.practice_licenses.plan_days is
  'Custom fixed licence duration in days. Mutually exclusive with plan_months; null for legacy and month-based licences.';
