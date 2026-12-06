-- Enforce completed FDI source integrity at the database boundary.
-- The action-level RPC is useful feedback, but a separate check followed by an
-- invoice INSERT is not atomic. This trigger serializes invoice creation against
-- concurrent chart-item updates and also protects direct authenticated inserts.

create or replace function public.guard_invoice_chart_source()
returns trigger
language plpgsql
security definer
set search_path = public
as $func$
declare
  v_lifecycle_state text;
begin
  if new.source_surface_item_id is null then
    if tg_op = 'UPDATE'
       and old.source_surface_item_id is not null
       and new.source_surface_item_id is distinct from old.source_surface_item_id then
      raise exception 'An issued invoice clinical source cannot be removed or replaced.';
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE'
     and old.source_surface_item_id is not null
     and new.source_surface_item_id is distinct from old.source_surface_item_id then
    raise exception 'An issued invoice clinical source cannot be replaced.';
  end if;

  select item.lifecycle_state
    into v_lifecycle_state
    from public.tooth_surface_items item
    join public.patients patient
      on patient.id = item.patient_id
     and patient.practice_id = item.practice_id
   where item.id = new.source_surface_item_id
     and item.patient_id = new.patient_id
     and item.practice_id = new.practice_id
     and patient.archived_at is null
   for share of item, patient;

  if not found or v_lifecycle_state <> 'COMPLETED' then
    raise exception 'An invoice can only reference a completed FDI chart procedure for the same active patient and clinic.';
  end if;

  return new;
end;
$func$;

revoke all on function public.guard_invoice_chart_source() from public, anon, authenticated;

drop trigger if exists invoices_guard_chart_source on public.invoices;
create trigger invoices_guard_chart_source
before insert or update of source_surface_item_id, patient_id, practice_id
on public.invoices
for each row
execute function public.guard_invoice_chart_source();
