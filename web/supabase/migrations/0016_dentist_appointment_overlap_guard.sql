-- POCKETDENTAL PRO: enforce dentist schedule exclusivity in PostgreSQL.
-- Half-open time ranges allow back-to-back appointments (end == next start).
-- Cancelled and no-show appointments do not reserve dentist time.
create extension if not exists btree_gist;

do $$
begin
  if exists (
    select 1
    from public.appointments a
    join public.appointments b
      on a.id < b.id
     and a.practice_id = b.practice_id
     and a.dentist_user_id = b.dentist_user_id
     and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(b.starts_at, b.ends_at, '[)')
    where a.dentist_user_id is not null
      and a.status not in ('cancelled', 'no_show')
      and b.status not in ('cancelled', 'no_show')
  ) then
    raise exception 'Existing dentist appointment overlaps must be resolved before applying migration 0016.';
  end if;
end $$;

alter table public.appointments
  add constraint appointments_dentist_no_overlap
  exclude using gist (
    practice_id with =,
    dentist_user_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  )
  where (
    dentist_user_id is not null
    and status not in ('cancelled', 'no_show')
  );
