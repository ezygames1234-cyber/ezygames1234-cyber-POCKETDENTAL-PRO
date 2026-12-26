-- POCKETDENTAL PRO: enforce that assigned dentists are active members of the same clinic.
-- The trigger protects direct authenticated writes as well as server-action submissions.

create or replace function public.guard_appointment_dentist_membership()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.dentist_user_id is null then
    return new;
  end if;

  if not exists (
    select 1
    from public.practice_members pm
    where pm.practice_id = new.practice_id
      and pm.user_id = new.dentist_user_id
      and pm.role = 'dentist'
      and pm.is_active = true
  ) then
    raise exception 'The assigned dentist must be an active dentist in this clinic';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_appointment_dentist_membership()
from public, anon, authenticated;

drop trigger if exists appointments_guard_dentist_membership
on public.appointments;

create trigger appointments_guard_dentist_membership
before insert or update of dentist_user_id, practice_id
on public.appointments
for each row
execute function public.guard_appointment_dentist_membership();
