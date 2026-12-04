-- POCKETDENTAL PRO: role-based tenant access hardening.
-- Apply after 0001_initial_schema.sql. No clinic member can grant themselves a role.
-- Membership writes are deliberately reserved for trusted platform provisioning.

create or replace function public.has_practice_role(target_practice uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.practice_members pm
    where pm.practice_id = target_practice
      and pm.user_id = auth.uid()
      and pm.is_active = true
      and pm.role = any(allowed_roles)
  );
$$;

revoke all on function public.has_practice_role(uuid, text[]) from public;
grant execute on function public.has_practice_role(uuid, text[]) to authenticated;

-- Enforce that linked branch and patient records belong to the same clinic.
create unique index if not exists branches_id_practice_uidx on public.branches(id, practice_id);
create unique index if not exists patients_id_practice_uidx on public.patients(id, practice_id);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'patients_branch_same_practice_fk') then
    alter table public.patients
      add constraint patients_branch_same_practice_fk
      foreign key (branch_id, practice_id)
      references public.branches(id, practice_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'appointments_patient_same_practice_fk') then
    alter table public.appointments
      add constraint appointments_patient_same_practice_fk
      foreign key (patient_id, practice_id)
      references public.patients(id, practice_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'appointments_branch_same_practice_fk') then
    alter table public.appointments
      add constraint appointments_branch_same_practice_fk
      foreign key (branch_id, practice_id)
      references public.branches(id, practice_id);
  end if;
end $$;

-- Remove broad member-level write permissions from the initial foundation.
drop policy if exists "members insert own patients" on public.patients;
drop policy if exists "members update own patients" on public.patients;
drop policy if exists "members manage own appointments" on public.appointments;
drop policy if exists "members read own audit logs" on public.audit_logs;
drop policy if exists "members append own audit logs" on public.audit_logs;

-- Patient records are visible to clinical and front-desk roles, but not accounting.
create policy "clinical and front desk read patients" on public.patients
for select to authenticated
using (public.has_practice_role(practice_id, array['owner','admin','dentist','assistant','receptionist']));

create policy "authorized staff register patients" on public.patients
for insert to authenticated
with check (public.has_practice_role(practice_id, array['owner','admin','dentist','assistant','receptionist']));

create policy "authorized staff update patients" on public.patients
for update to authenticated
using (public.has_practice_role(practice_id, array['owner','admin','dentist','assistant','receptionist']))
with check (public.has_practice_role(practice_id, array['owner','admin','dentist','assistant','receptionist']));

-- Accountants can see appointment schedule metadata only if later granted a dedicated
-- view; base appointment rows are limited to clinical/front-desk and clinic admins.
create policy "authorized staff read appointments" on public.appointments
for select to authenticated
using (public.has_practice_role(practice_id, array['owner','admin','dentist','assistant','receptionist']));

create policy "authorized staff create appointments" on public.appointments
for insert to authenticated
with check (public.has_practice_role(practice_id, array['owner','admin','dentist','receptionist']));

create policy "authorized staff update appointments" on public.appointments
for update to authenticated
using (public.has_practice_role(practice_id, array['owner','admin','dentist','receptionist']))
with check (public.has_practice_role(practice_id, array['owner','admin','dentist','receptionist']));

create policy "authorized staff cancel appointments" on public.appointments
for delete to authenticated
using (public.has_practice_role(practice_id, array['owner','admin']));

-- Audit history is readable only by clinic owners/admins. Authenticated members may
-- append entries for their own user ID; there are intentionally no update/delete policies.
create policy "owners and admins read audit logs" on public.audit_logs
for select to authenticated
using (public.has_practice_role(practice_id, array['owner','admin']));

create policy "members append own audit logs" on public.audit_logs
for insert to authenticated
with check (
  actor_user_id = auth.uid()
  and public.is_practice_member(practice_id)
);

-- practice_members remains read-only to authenticated clients. Do not add INSERT,
-- UPDATE or DELETE policies: membership/role changes must use trusted provisioning.
