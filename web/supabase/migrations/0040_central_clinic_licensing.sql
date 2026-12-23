-- Central PocketDental PRO clinic licensing.
-- Existing staging clinics are grandfathered as legacy-active; new clinics must receive
-- a term licence from the trusted platform administrator.
create table if not exists public.practice_licenses (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid not null unique references public.practices(id) on delete cascade,
  plan_months integer check (plan_months in (3, 6, 9, 12)),
  status text not null default 'active' check (status in ('active', 'suspended')),
  starts_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  check (
    (plan_months is null and starts_at is null and expires_at is null)
    or
    (plan_months is not null and starts_at is not null and expires_at is not null and expires_at > starts_at)
  )
);

create index if not exists practice_licenses_status_expiry_idx
  on public.practice_licenses(status, expires_at);

-- Preserve access to already-provisioned clinics in the existing staging database.
insert into public.practice_licenses(practice_id, plan_months, status, starts_at, expires_at)
select p.id, null, 'active', null, null
from public.practices p
on conflict (practice_id) do nothing;

alter table public.practice_licenses enable row level security;
revoke all on public.practice_licenses from anon, authenticated;
grant all on public.practice_licenses to service_role;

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
      and (l.starts_at is null or l.starts_at <= now())
  );
$$;

create or replace function public.is_practice_member(target_practice uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_practice_license_active(target_practice)
    and exists (
      select 1 from public.practice_members pm
      where pm.practice_id = target_practice
        and pm.user_id = auth.uid()
        and pm.is_active = true
    );
$$;

create or replace function public.has_practice_role(target_practice uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_practice_member(target_practice)
    and exists (
      select 1 from public.practice_members pm
      where pm.practice_id = target_practice
        and pm.user_id = auth.uid()
        and pm.is_active = true
        and pm.role = any(allowed_roles)
    );
$$;

revoke all on function public.is_practice_license_active(uuid) from public, anon;
revoke all on function public.is_practice_member(uuid) from public, anon;
revoke all on function public.has_practice_role(uuid, text[]) from public, anon;
grant execute on function public.is_practice_license_active(uuid) to authenticated, service_role;
grant execute on function public.is_practice_member(uuid) to authenticated, service_role;
grant execute on function public.has_practice_role(uuid, text[]) to authenticated, service_role;

-- Platform provisioning uses owner invitations; clinic staff cannot self-assign ownership.
alter table public.practice_invitations
  drop constraint if exists practice_invitations_role_check;
alter table public.practice_invitations
  add constraint practice_invitations_role_check
  check (role in ('owner','admin','dentist','receptionist','assistant','accountant'));

comment on table public.practice_licenses is
  'One independently enforced PocketDental PRO licence per clinic. Managed only by trusted platform administration.';
comment on function public.is_practice_license_active(uuid) is
  'RLS-safe licence check. Expired and suspended clinics are denied tenant access.';
