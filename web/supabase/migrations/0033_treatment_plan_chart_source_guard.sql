-- Enforce the FDI treatment-plan handoff at the database boundary.
-- The server action validates a PLANNED source before inserting a plan, but that
-- read and insert are separate requests. This trigger makes the check atomic with
-- respect to chart-item edits and prevents bypass through direct table inserts.

create or replace function public.guard_treatment_plan_chart_source()
returns trigger
language plpgsql
security definer
set search_path = public
as $func$
declare
  v_lifecycle_state text;
  v_source_fdi_code text;
begin
  if new.source_surface_item_id is null then
    if tg_op = 'UPDATE'
       and old.source_surface_item_id is not null
       and new.source_surface_item_id is distinct from old.source_surface_item_id then
      raise exception 'A treatment plan clinical source cannot be removed or replaced.';
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE'
     and old.source_surface_item_id is not null
     and new.source_surface_item_id is distinct from old.source_surface_item_id then
    raise exception 'A treatment plan clinical source cannot be replaced.';
  end if;

  select item.lifecycle_state, item.fdi_code
    into v_lifecycle_state, v_source_fdi_code
    from public.tooth_surface_items item
    join public.patients patient
      on patient.id = item.patient_id
     and patient.practice_id = item.practice_id
   where item.id = new.source_surface_item_id
     and item.patient_id = new.patient_id
     and item.practice_id = new.practice_id
     and patient.archived_at is null
   for share of item, patient;

  if not found or v_lifecycle_state <> 'PLANNED' or v_source_fdi_code is distinct from new.fdi_code then
    raise exception 'A treatment plan can only reference a planned FDI finding for the same active patient, clinic and FDI tooth.';
  end if;

  return new;
end;
$func$;

revoke all on function public.guard_treatment_plan_chart_source() from public, anon, authenticated;

drop trigger if exists treatment_plans_guard_chart_source on public.treatment_plans;
create trigger treatment_plans_guard_chart_source
before insert or update of source_surface_item_id, patient_id, practice_id
on public.treatment_plans
for each row
execute function public.guard_treatment_plan_chart_source();
