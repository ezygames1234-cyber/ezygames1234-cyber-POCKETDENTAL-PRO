-- POCKETDENTAL PRO: initial multi-tenant foundation.
-- Apply in a fresh Supabase project. Uses synthetic/demo data only.
create extension if not exists pgcrypto;

create table if not exists public.practices (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.practice_members (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid not null references public.practices(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','dentist','receptionist','assistant','accountant')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (practice_id, user_id)
);
create index if not exists practice_members_user_idx on public.practice_members(user_id);

create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid not null references public.practices(id) on delete cascade,
  name text not null,
  address text,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists branches_practice_idx on public.branches(practice_id);

create table if not exists public.patients (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid not null references public.practices(id) on delete cascade,
  branch_id uuid references public.branches(id),
  patient_code text,
  full_name text not null,
  phone text,
  date_of_birth date,
  gender text,
  medical_alerts text[] not null default '{}',
  notes text,
  created_at timestamptz not null default now(),
  archived_at timestamptz
);
create index if not exists patients_practice_name_idx on public.patients(practice_id, full_name);
create index if not exists patients_practice_phone_idx on public.patients(practice_id, phone);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid not null references public.practices(id) on delete cascade,
  branch_id uuid references public.branches(id),
  patient_id uuid not null references public.patients(id),
  dentist_user_id uuid references auth.users(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled','arrived','in_treatment','completed','no_show','cancelled')),
  reason text,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists appointments_practice_start_idx on public.appointments(practice_id, starts_at);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  practice_id uuid not null references public.practices(id) on delete cascade,
  actor_user_id uuid references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_practice_time_idx on public.audit_logs(practice_id, created_at desc);

create or replace function public.is_practice_member(target_practice uuid)
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.practice_members pm
    where pm.practice_id = target_practice
      and pm.user_id = auth.uid()
      and pm.is_active = true
  );
$$;

alter table public.practices enable row level security;
alter table public.practice_members enable row level security;
alter table public.branches enable row level security;
alter table public.patients enable row level security;
alter table public.appointments enable row level security;
alter table public.audit_logs enable row level security;

create policy "members read own practices" on public.practices
for select to authenticated using (public.is_practice_member(id));

create policy "members read own memberships" on public.practice_members
for select to authenticated using (public.is_practice_member(practice_id));

create policy "members read own branches" on public.branches
for select to authenticated using (public.is_practice_member(practice_id));

create policy "members read own patients" on public.patients
for select to authenticated using (public.is_practice_member(practice_id));
create policy "members insert own patients" on public.patients
for insert to authenticated with check (public.is_practice_member(practice_id));
create policy "members update own patients" on public.patients
for update to authenticated using (public.is_practice_member(practice_id))
with check (public.is_practice_member(practice_id));

create policy "members read own appointments" on public.appointments
for select to authenticated using (public.is_practice_member(practice_id));
create policy "members manage own appointments" on public.appointments
for all to authenticated using (public.is_practice_member(practice_id))
with check (public.is_practice_member(practice_id));

create policy "members read own audit logs" on public.audit_logs
for select to authenticated using (public.is_practice_member(practice_id));
create policy "members append own audit logs" on public.audit_logs
for insert to authenticated with check (public.is_practice_member(practice_id));

revoke all on function public.is_practice_member(uuid) from public;
grant execute on function public.is_practice_member(uuid) to authenticated;

-- Production hardening still required: role-specific policies, immutable audit enforcement,
-- server-side tenant provisioning, backups, and independent security testing.
