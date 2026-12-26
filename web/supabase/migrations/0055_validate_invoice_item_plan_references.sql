-- Ensure treatment-plan references embedded in invoice items belong to
-- the same patient and clinic as the invoice. The immutable shape/amount
-- validator is kept separate from this relational check.

create or replace function public.guard_invoice_item_plan_references()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_item jsonb;
  v_plan_id uuid;
  v_seen_plan_ids uuid[] := array[]::uuid[];
begin
  if new.items_json is null or jsonb_typeof(new.items_json) <> 'array' then
    raise exception 'Invoice items must be a JSON array';
  end if;

  for v_item in
    select value from jsonb_array_elements(new.items_json)
  loop
    if jsonb_typeof(v_item) <> 'object'
       or not (v_item ? 'plan_id') then
      raise exception 'Invoice item is missing its treatment-plan reference field';
    end if;

    if jsonb_typeof(v_item->'plan_id') = 'null' then
      continue;
    end if;

    if jsonb_typeof(v_item->'plan_id') <> 'string'
       or (v_item->>'plan_id') !~
         '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Invoice item contains an invalid treatment-plan reference';
    end if;

    v_plan_id := (v_item->>'plan_id')::uuid;

    if v_plan_id = any(v_seen_plan_ids) then
      raise exception 'A treatment plan cannot be referenced more than once on an invoice';
    end if;
    v_seen_plan_ids := array_append(v_seen_plan_ids, v_plan_id);

    if not exists (
      select 1
        from public.treatment_plans tp
       where tp.id = v_plan_id
         and tp.practice_id = new.practice_id
         and tp.patient_id = new.patient_id
    ) then
      raise exception 'Every referenced treatment plan must belong to the invoice patient and clinic';
    end if;
  end loop;

  return new;
end;
$$;

revoke all on function public.guard_invoice_item_plan_references()
from public, anon, authenticated;

drop trigger if exists invoices_guard_item_plan_references
  on public.invoices;

create trigger invoices_guard_item_plan_references
before insert or update of items_json, practice_id, patient_id
on public.invoices
for each row
execute function public.guard_invoice_item_plan_references();
