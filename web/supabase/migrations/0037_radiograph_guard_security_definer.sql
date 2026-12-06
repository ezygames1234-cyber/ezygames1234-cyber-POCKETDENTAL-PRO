-- Allow authenticated RVG uploads to pass the examination-link lifecycle guard.
-- The trigger takes row locks on the examination and patient rows; run that
-- guarded lookup with the function owner's privileges, not the caller's.
-- The function remains trigger-only and cannot be invoked directly by clients.
create or replace function public.guard_patient_radiograph_chart_session()
returns trigger
language plpgsql
security definer
set search_path = public
as $func$
declare v_status text;
begin
  if tg_op = 'UPDATE' or tg_op = 'DELETE' then
    if old.tooth_chart_session_id is not null then
      select status into v_status
      from public.tooth_chart_sessions
      where id = old.tooth_chart_session_id
        and practice_id = old.practice_id
        and patient_id = old.patient_id
      for share;
      if v_status is distinct from 'OPEN' then
        raise exception 'A radiograph attached to a signed or unavailable examination is immutable.';
      end if;
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  if new.tooth_chart_session_id is not null then
    select s.status into v_status
    from public.tooth_chart_sessions s
    join public.patients p
      on p.id = s.patient_id
     and p.practice_id = s.practice_id
    where s.id = new.tooth_chart_session_id
      and s.practice_id = new.practice_id
      and s.patient_id = new.patient_id
      and p.archived_at is null
    for share of s, p;

    if v_status is distinct from 'OPEN' then
      raise exception 'A radiograph can only be linked to an open examination for an active patient in this clinic.';
    end if;
  end if;

  return new;
end;
$func$;

revoke all on function public.guard_patient_radiograph_chart_session()
  from public, anon, authenticated, service_role;
