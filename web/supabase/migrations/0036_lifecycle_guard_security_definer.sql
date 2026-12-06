-- POCKETDENTAL PRO: allow the lifecycle guard to lock its examination row
-- without granting authenticated clinic users UPDATE privileges on sessions.
--
-- PostgreSQL requires UPDATE privilege for SELECT ... FOR SHARE. The chart
-- session table intentionally denies that privilege to authenticated users,
-- so this narrowly scoped trigger function must perform the lock as its owner.
-- It only reads/locks the exact matching session and never changes it.

create or replace function public.guard_tooth_surface_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = public
as $func$
declare
  v_status text;
begin
  if tg_op = 'INSERT' then
    select status
      into v_status
      from public.tooth_chart_sessions
     where id = new.session_id
       and practice_id = new.practice_id
       and patient_id = new.patient_id
     for share;

    if v_status is distinct from 'OPEN' then
      raise exception 'New findings can only be added to an open examination session.';
    end if;
    return new;
  end if;

  if new.session_id is distinct from old.session_id then
    raise exception 'A chart finding cannot be moved between examination sessions.';
  end if;

  select status
    into v_status
    from public.tooth_chart_sessions
   where id = old.session_id
     and practice_id = old.practice_id
     and patient_id = old.patient_id
   for share;

  if v_status is distinct from 'OPEN' then
    raise exception 'Signed or unavailable examination sessions are read-only.';
  end if;

  if old.lifecycle_state = 'COMPLETED'
     and new.lifecycle_state <> 'COMPLETED' then
    raise exception 'Completed clinical work cannot be moved backwards; use the correction workflow.';
  end if;

  if old.lifecycle_state = 'PLANNED'
     and new.lifecycle_state = 'BASELINE' then
    raise exception 'Planned clinical work cannot be reset to baseline.';
  end if;

  return new;
end;
$func$;

-- Keep direct invocation unavailable to application roles. PostgreSQL invokes
-- the function through the already-installed trigger.
revoke all on function public.guard_tooth_surface_lifecycle()
  from public, anon, authenticated, service_role;
