-- POCKETDENTAL PRO: enforce appointment status lifecycle at the database boundary.
-- Same-status updates remain allowed; terminal states cannot be reopened.

create or replace function public.guard_appointment_status_transition()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  if not (
    (old.status = 'scheduled' and new.status in ('arrived', 'no_show', 'cancelled'))
    or
    (old.status = 'arrived' and new.status in ('in_treatment', 'no_show', 'cancelled'))
    or
    (old.status = 'in_treatment' and new.status = 'completed')
  ) then
    raise exception 'Invalid appointment status transition: % -> %', old.status, new.status
      using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_appointment_status_transition()
from public, anon, authenticated;

drop trigger if exists appointments_guard_status_transition
on public.appointments;

create trigger appointments_guard_status_transition
before update of status
on public.appointments
for each row
execute function public.guard_appointment_status_transition();
