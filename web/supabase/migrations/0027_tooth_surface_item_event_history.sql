-- Durable append-only history for FDI tooth-surface chart changes.
-- The current tooth_surface_items row remains the current-state projection.

create table if not exists public.tooth_surface_item_events (
  id uuid primary key default gen_random_uuid(),
  -- Snapshot identifiers intentionally have no foreign keys: deleting or archiving a patient,
  -- practice, or auth user must not erase or be blocked by immutable clinical history.
  practice_id uuid not null,
  patient_id uuid not null,
  surface_item_id uuid not null,
  actor_user_id uuid,
  event_type text not null check (event_type in ('CREATED','UPDATED')),
  old_dentition_type text,
  new_dentition_type text not null check (new_dentition_type in ('ADULT','PRIMARY')),
  old_fdi_code text,
  new_fdi_code text not null,
  old_surface_code text,
  new_surface_code text not null,
  old_finding_code text,
  new_finding_code text not null,
  old_lifecycle_state text,
  new_lifecycle_state text not null,
  old_notes text,
  new_notes text not null,
  occurred_at timestamptz not null default now()
);

create index if not exists tooth_surface_item_events_patient_time_idx
  on public.tooth_surface_item_events(practice_id, patient_id, occurred_at desc, id desc);
create index if not exists tooth_surface_item_events_source_idx
  on public.tooth_surface_item_events(practice_id, surface_item_id, occurred_at desc);

alter table public.tooth_surface_item_events enable row level security;
create policy "clinical team read tooth surface item history"
  on public.tooth_surface_item_events
  for select to authenticated
  using (public.has_practice_role(practice_id, array['owner','admin','dentist','assistant']));

revoke all on public.tooth_surface_item_events from public, anon, authenticated, service_role;
grant select on public.tooth_surface_item_events to authenticated;

-- Defense in depth: reject mutation attempts even if a privileged application
-- role is accidentally granted table DML in a later permission change.
create or replace function public.reject_tooth_surface_event_mutation()
returns trigger
language plpgsql
set search_path = public
as $func$
begin
  raise exception 'Tooth surface history is append-only; UPDATE and DELETE are prohibited.';
end;
$func$;

revoke all on function public.reject_tooth_surface_event_mutation() from public, anon, authenticated, service_role;
drop trigger if exists tooth_surface_item_events_immutable on public.tooth_surface_item_events;
create trigger tooth_surface_item_events_immutable
before update or delete on public.tooth_surface_item_events
for each row execute function public.reject_tooth_surface_event_mutation();

create trigger tooth_surface_item_events_no_truncate
before truncate on public.tooth_surface_item_events
for each statement execute function public.reject_tooth_surface_event_mutation();

-- Completed work cannot be silently moved backwards. A future correction flow
-- must create an explicit, separately authorized correction event.
create or replace function public.guard_tooth_surface_lifecycle()
returns trigger
language plpgsql
set search_path = public
as $func$
begin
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

revoke all on function public.guard_tooth_surface_lifecycle() from public, anon, authenticated;
drop trigger if exists tooth_surface_items_guard_lifecycle on public.tooth_surface_items;
create trigger tooth_surface_items_guard_lifecycle
before update on public.tooth_surface_items
for each row execute function public.guard_tooth_surface_lifecycle();

-- SECURITY DEFINER is limited to this trigger path. End users receive no direct
-- insert/update/delete privileges on the immutable history table.
create or replace function public.record_tooth_surface_item_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $func$
begin
  insert into public.tooth_surface_item_events (
    practice_id, patient_id, surface_item_id, actor_user_id, event_type,
    old_dentition_type, new_dentition_type, old_fdi_code, new_fdi_code,
    old_surface_code, new_surface_code, old_finding_code, new_finding_code,
    old_lifecycle_state, new_lifecycle_state, old_notes, new_notes
  ) values (
    new.practice_id,
    new.patient_id,
    new.id,
    coalesce(auth.uid(), case when tg_op = 'INSERT' then new.created_by else new.updated_by end),
    case when tg_op = 'INSERT' then 'CREATED' else 'UPDATED' end,
    case when tg_op = 'UPDATE' then old.dentition_type else null end,
    new.dentition_type,
    case when tg_op = 'UPDATE' then old.fdi_code else null end,
    new.fdi_code,
    case when tg_op = 'UPDATE' then old.surface_code else null end,
    new.surface_code,
    case when tg_op = 'UPDATE' then old.finding_code else null end,
    new.finding_code,
    case when tg_op = 'UPDATE' then old.lifecycle_state else null end,
    new.lifecycle_state,
    case when tg_op = 'UPDATE' then old.notes else null end,
    coalesce(new.notes,'')
  );
  return new;
end;
$func$;

revoke all on function public.record_tooth_surface_item_event() from public, anon, authenticated;
drop trigger if exists tooth_surface_items_record_event on public.tooth_surface_items;
create trigger tooth_surface_items_record_event
after insert or update on public.tooth_surface_items
for each row execute function public.record_tooth_surface_item_event();
