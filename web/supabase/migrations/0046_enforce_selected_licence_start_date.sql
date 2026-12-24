-- Enforce a selected future start date for new licences while preserving
-- access already paid for when a clinic renews before its current expiry.
alter table public.practice_licenses
  add column if not exists access_until timestamptz;

create or replace function public.is_practice_license_active(target_practice uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.practice_licenses l
    where l.practice_id = target_practice
      and l.status = 'active'
      and (
        l.starts_at is null
        or l.starts_at <= now()
        or (l.access_until is not null and l.access_until > now())
      )
      and (
        l.expires_at is null
        or l.expires_at > now()
        or (l.access_until is not null and l.access_until > now())
      )
  );
$$;

comment on column public.practice_licenses.access_until is
  'Temporary carry-forward access end when a renewal is scheduled to start after the current term. Used only to preserve the previously paid access window.';
