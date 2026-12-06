-- Optional examination association for patient radiographs.
-- Existing images remain unassigned; no historical exam relationship is inferred.
alter table public.patient_radiographs
  add column tooth_chart_session_id uuid;

alter table public.patient_radiographs
  add constraint patient_radiographs_chart_session_same_patient_fk
  foreign key (tooth_chart_session_id,practice_id,patient_id)
  references public.tooth_chart_sessions(id,practice_id,patient_id);

create index patient_radiographs_chart_session_idx
  on public.patient_radiographs(practice_id,patient_id,tooth_chart_session_id,created_at desc)
  where tooth_chart_session_id is not null;

-- A radiograph may be attached only while its examination is open.
-- Existing unassigned radiographs remain valid; signed examinations stay frozen.
-- Protect both sides of a radiograph association. Once an image belongs to a
-- signed examination, its metadata/link cannot be changed or deleted through
-- ordinary client writes. Unassigned legacy images remain unaffected.
create or replace function public.guard_patient_radiograph_chart_session()
returns trigger
language plpgsql
set search_path=public
as $func$
declare v_status text;
begin
  if tg_op='UPDATE' or tg_op='DELETE' then
    if old.tooth_chart_session_id is not null then
      select status into v_status
      from public.tooth_chart_sessions
      where id=old.tooth_chart_session_id
        and practice_id=old.practice_id
        and patient_id=old.patient_id
      for share;
      if v_status is distinct from 'OPEN' then
        raise exception 'A radiograph attached to a signed or unavailable examination is immutable.';
      end if;
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  if new.tooth_chart_session_id is not null then
    select s.status into v_status
    from public.tooth_chart_sessions s
    join public.patients p
      on p.id=s.patient_id
     and p.practice_id=s.practice_id
    where s.id=new.tooth_chart_session_id
      and s.practice_id=new.practice_id
      and s.patient_id=new.patient_id
      and p.archived_at is null
    for share of s, p;
    if v_status is distinct from 'OPEN' then
      raise exception 'A radiograph can only be linked to an open examination for an active patient in this clinic.';
    end if;
  end if;
  return new;
end;
$func$;

revoke all on function public.guard_patient_radiograph_chart_session() from public,anon,authenticated;
drop trigger if exists patient_radiographs_chart_session_guard on public.patient_radiographs;
create trigger patient_radiographs_chart_session_guard
before insert or update or delete on public.patient_radiographs
for each row execute function public.guard_patient_radiograph_chart_session();
