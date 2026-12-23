-- Early renewal stacks the next paid term after the current expiry.
-- The future starts_at is the start of that next term, not a reason to block
-- the clinic during the still-paid current term.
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
      and (l.expires_at is null or l.expires_at > now())
  );
$$;

comment on function public.is_practice_license_active(uuid) is
  'RLS-safe licence check. Access requires active status and an unexpired term; starts_at records term metadata and does not interrupt access during an early renewal.';
