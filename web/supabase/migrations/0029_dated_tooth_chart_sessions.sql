-- Dated, immutable examination snapshots for the FDI surface chart.
-- This migration is additive and must be validated on staging before deployment.
-- Existing chart rows are preserved and assigned to an explicitly labelled import session;
-- their original clinical examination dates are unknown and are NOT fabricated.

create table public.tooth_chart_sessions (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid not null references public.practices(id) on delete cascade,
  patient_id uuid not null,
  examination_date date not null,
  title text not null default '',
  status text not null default 'OPEN' check (status in ('OPEN','SIGNED')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  signed_by uuid references auth.users(id),
  signed_at timestamptz,
  copied_from_session_id uuid,
  constraint tooth_chart_sessions_patient_same_practice_fk
    foreign key (patient_id,practice_id) references public.patients(id,practice_id) on delete cascade,
  constraint tooth_chart_sessions_id_practice_patient_unique unique (id,practice_id,patient_id),
  constraint tooth_chart_sessions_signing_consistency check (
    (status='OPEN' and signed_by is null and signed_at is null)
    or (status='SIGNED' and signed_by is not null and signed_at is not null)
  ),
  constraint tooth_chart_sessions_title_length check (char_length(title)<=160),
  constraint tooth_chart_sessions_copy_source_same_patient_fk
    foreign key (copied_from_session_id,practice_id,patient_id)
    references public.tooth_chart_sessions(id,practice_id,patient_id)
);
create index tooth_chart_sessions_patient_date_idx
  on public.tooth_chart_sessions(practice_id,patient_id,examination_date desc,created_at desc);

alter table public.tooth_chart_sessions enable row level security;
create policy "clinical team read tooth chart sessions" on public.tooth_chart_sessions
  for select to authenticated
  using (public.has_practice_role(practice_id,array['owner','admin','dentist','assistant']));
grant select on public.tooth_chart_sessions to authenticated;

-- Backfill one explicitly dated-at-import session per patient with existing surface rows.
-- The date records the migration/import date, not a claimed historical examination date.
insert into public.tooth_chart_sessions
  (practice_id,patient_id,examination_date,title,status,created_by)
select practice_id,patient_id,(now() at time zone 'Asia/Kolkata')::date,'Legacy chart import — original examination date unavailable','OPEN',
       (array_agg(created_by order by created_at,id))[1]
from public.tooth_surface_items
group by practice_id,patient_id;

alter table public.tooth_surface_items add column session_id uuid;
update public.tooth_surface_items item
set session_id=session.id
from public.tooth_chart_sessions session
where session.practice_id=item.practice_id and session.patient_id=item.patient_id
  and session.title='Legacy chart import — original examination date unavailable';
alter table public.tooth_surface_items alter column session_id set not null;
alter table public.tooth_surface_items
  add constraint tooth_surface_items_session_same_patient_fk
  foreign key (session_id,practice_id,patient_id)
  references public.tooth_chart_sessions(id,practice_id,patient_id);

-- Replace patient-level uniqueness with examination-specific uniqueness.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid='public.tooth_surface_items'::regclass and contype='u'
      and pg_get_constraintdef(oid) like 'UNIQUE (patient_id, dentition_type, fdi_code, surface_code, finding_code)%'
  loop
    execute format('alter table public.tooth_surface_items drop constraint %I',c.conname);
  end loop;
end $$;
alter table public.tooth_surface_items
  add constraint tooth_surface_items_session_finding_unique
  unique (session_id,dentition_type,fdi_code,surface_code,finding_code);
create index tooth_surface_items_session_idx
  on public.tooth_surface_items(practice_id,patient_id,session_id,fdi_code);

-- Existing event snapshots remain untouched and unassigned. New events record their session.
alter table public.tooth_surface_item_events
  add column session_id uuid;
-- Event rows are immutable snapshots and deliberately remain independent of
-- patient/session foreign keys so retention or patient deletion does not erase
-- history or become unexpectedly blocked by a session relationship.
create index tooth_surface_item_events_session_idx
  on public.tooth_surface_item_events(practice_id,patient_id,session_id,occurred_at desc)
  where session_id is not null;

create or replace function public.guard_tooth_surface_lifecycle()
returns trigger language plpgsql set search_path=public
as $func$
declare v_status text;
begin
  if tg_op='INSERT' then
    select status into v_status from public.tooth_chart_sessions
    where id=new.session_id and practice_id=new.practice_id and patient_id=new.patient_id
    for share;
    if v_status is distinct from 'OPEN' then
      raise exception 'New findings can only be added to an open examination session.';
    end if;
    return new;
  end if;

  if new.session_id is distinct from old.session_id then
    raise exception 'A chart finding cannot be moved between examination sessions.';
  end if;
  select status into v_status from public.tooth_chart_sessions
  where id=old.session_id and practice_id=old.practice_id and patient_id=old.patient_id
  for share;
  if v_status is distinct from 'OPEN' then
    raise exception 'Signed or unavailable examination sessions are read-only.';
  end if;
  if old.lifecycle_state='COMPLETED' and new.lifecycle_state<>'COMPLETED' then
    raise exception 'Completed clinical work cannot be moved backwards; use the correction workflow.';
  end if;
  if old.lifecycle_state='PLANNED' and new.lifecycle_state='BASELINE' then
    raise exception 'Planned clinical work cannot be reset to baseline.';
  end if;
  return new;
end;
$func$;

-- The prior migration attached this guard to UPDATE only. Rebind it for INSERT too,
-- otherwise a direct authenticated insert could bypass the signed-session check.
drop trigger if exists tooth_surface_items_guard_lifecycle on public.tooth_surface_items;
create trigger tooth_surface_items_guard_lifecycle
before insert or update on public.tooth_surface_items
for each row execute function public.guard_tooth_surface_lifecycle();

create or replace function public.record_tooth_surface_item_event()
returns trigger language plpgsql security definer set search_path=public
as $func$
begin
  insert into public.tooth_surface_item_events (
    practice_id,patient_id,surface_item_id,session_id,actor_user_id,event_type,
    old_dentition_type,new_dentition_type,old_fdi_code,new_fdi_code,
    old_surface_code,new_surface_code,old_finding_code,new_finding_code,
    old_lifecycle_state,new_lifecycle_state,old_notes,new_notes
  ) values (
    new.practice_id,new.patient_id,new.id,new.session_id,
    coalesce(auth.uid(),case when tg_op='INSERT' then new.created_by else new.updated_by end),
    case when tg_op='INSERT' then 'CREATED' else 'UPDATED' end,
    case when tg_op='UPDATE' then old.dentition_type else null end,new.dentition_type,
    case when tg_op='UPDATE' then old.fdi_code else null end,new.fdi_code,
    case when tg_op='UPDATE' then old.surface_code else null end,new.surface_code,
    case when tg_op='UPDATE' then old.finding_code else null end,new.finding_code,
    case when tg_op='UPDATE' then old.lifecycle_state else null end,new.lifecycle_state,
    case when tg_op='UPDATE' then old.notes else null end,coalesce(new.notes,'')
  );
  return new;
end;
$func$;

-- Atomic session creation and optional copy-forward. The source examination is never modified.
create or replace function public.create_tooth_chart_session(
  target_patient uuid,
  target_examination_date date,
  target_title text default '',
  source_session uuid default null
) returns uuid
language plpgsql security definer set search_path=public
as $func$
declare
  v_user uuid := auth.uid();
  v_practice uuid;
  v_session uuid;
  v_source public.tooth_chart_sessions%rowtype;
begin
  if v_user is null then raise exception 'Authentication is required.'; end if;
  if target_examination_date is null or target_examination_date>(now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Enter a valid examination date that is not in the future.';
  end if;
  if char_length(coalesce(target_title,''))>160 then raise exception 'Session title is too long.'; end if;

  select p.practice_id into v_practice
  from public.patients p
  where p.id=target_patient and p.archived_at is null
    and public.has_practice_role(p.practice_id,array['owner','admin','dentist'])
  limit 1
  for share of p;
  if v_practice is null then raise exception 'You are not authorized to create an examination for this patient.'; end if;

  if source_session is not null then
    select * into v_source from public.tooth_chart_sessions
    where id=source_session and patient_id=target_patient and practice_id=v_practice
    for update;
    if not found then raise exception 'The selected source examination does not belong to this patient.'; end if;
  end if;

  insert into public.tooth_chart_sessions
    (practice_id,patient_id,examination_date,title,status,created_by,copied_from_session_id)
  values
    (v_practice,target_patient,target_examination_date,btrim(coalesce(target_title,'')),'OPEN',v_user,source_session)
  returning id into v_session;

  if source_session is not null then
    insert into public.tooth_surface_items
      (practice_id,patient_id,session_id,dentition_type,fdi_code,surface_code,finding_code,
       lifecycle_state,notes,created_by,updated_by)
    select practice_id,patient_id,v_session,dentition_type,fdi_code,surface_code,finding_code,
           lifecycle_state,notes,v_user,v_user
    from public.tooth_surface_items
    where practice_id=v_practice and patient_id=target_patient and session_id=source_session;
  end if;

  insert into public.audit_logs(practice_id,actor_user_id,action,entity_type,entity_id,details)
  values(v_practice,v_user,'tooth_chart_session_created','patient',target_patient,
    jsonb_build_object('session_id',v_session,'examination_date',target_examination_date,
      'copied_from_session_id',source_session));
  return v_session;
end;
$func$;

revoke all on function public.create_tooth_chart_session(uuid,date,text,uuid) from public,anon;
grant execute on function public.create_tooth_chart_session(uuid,date,text,uuid) to authenticated;

-- Direct client inserts remain unavailable: session creation must use the atomic RPC.
revoke insert,update,delete on public.tooth_chart_sessions from authenticated;
-- Existing item writes are temporarily constrained by session_id and the immutable-session
-- trigger. The application action is updated in the companion code change before rollout.

-- Clinician sign-off freezes the examination. Corrections require a separate
-- auditable workflow; ordinary chart edits cannot reopen a signed session.
create or replace function public.sign_tooth_chart_session(target_session uuid)
returns void
language plpgsql security definer set search_path=public
as $func$
declare v_practice uuid; v_patient uuid; v_status text; v_user uuid:=auth.uid();
begin
  if v_user is null then raise exception 'Authentication is required.'; end if;
  select s.practice_id,s.patient_id,s.status into v_practice,v_patient,v_status
  from public.tooth_chart_sessions s
  join public.patients p on p.id=s.patient_id and p.practice_id=s.practice_id and p.archived_at is null
  where s.id=target_session
  for update of s
  for share of p;
  if not found or not public.has_practice_role(v_practice,array['owner','admin','dentist']) then
    raise exception 'You are not authorized to sign this examination.';
  end if;
  if v_status<>'OPEN' then raise exception 'Only an open examination can be signed.'; end if;
  update public.tooth_chart_sessions
    set status='SIGNED',signed_by=v_user,signed_at=now()
    where id=target_session and status='OPEN';
  if not found then raise exception 'The examination changed while signing. Refresh and retry.'; end if;
  insert into public.audit_logs(practice_id,actor_user_id,action,entity_type,entity_id,details)
  values(v_practice,v_user,'tooth_chart_session_signed','patient',v_patient,
    jsonb_build_object('session_id',target_session));
end;
$func$;
revoke all on function public.sign_tooth_chart_session(uuid) from public,anon;
grant execute on function public.sign_tooth_chart_session(uuid) to authenticated;
