-- Validate persisted invoice line items in PostgreSQL, not only in the server action.
-- Empty arrays remain valid for invoices created before itemized billing was introduced.

create or replace function public.invoice_items_are_valid(
  p_items jsonb,
  p_subtotal_paise bigint
)
returns boolean
language plpgsql
immutable
set search_path = pg_catalog
as $$
declare
  v_item jsonb;
  v_description text;
  v_amount numeric;
  v_plan_id jsonb;
  v_sum numeric := 0;
  v_count integer;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    return false;
  end if;

  v_count := jsonb_array_length(p_items);
  if v_count > 100 then
    return false;
  end if;

  -- Legacy invoices have no line-item breakdown; preserve them unchanged.
  if v_count = 0 then
    return true;
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    if jsonb_typeof(v_item) <> 'object'
       or not (v_item ? 'description')
       or not (v_item ? 'amount_paise')
       or not (v_item ? 'plan_id') then
      return false;
    end if;

    if jsonb_typeof(v_item->'description') <> 'string'
       or jsonb_typeof(v_item->'amount_paise') <> 'number' then
      return false;
    end if;

    v_description := btrim(v_item->>'description');
    v_amount := (v_item->>'amount_paise')::numeric;
    v_plan_id := v_item->'plan_id';

    if char_length(v_description) < 2
       or char_length(v_description) > 180
       or v_amount <> trunc(v_amount)
       or v_amount < 1
       or v_amount > 1000000000 then
      return false;
    end if;

    if jsonb_typeof(v_plan_id) <> 'null'
       and (
         jsonb_typeof(v_plan_id) <> 'string'
         or (v_item->>'plan_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       ) then
      return false;
    end if;

    v_sum := v_sum + v_amount;
    if v_sum > 1000000000 then
      return false;
    end if;
  end loop;

  return v_sum = p_subtotal_paise;
end;
$$;

revoke all on function public.invoice_items_are_valid(jsonb,bigint)
from public, anon;

-- CHECK constraints execute as the inserting role, so authenticated needs EXECUTE.
-- The function is immutable and only validates its supplied JSON/amount values.
grant execute on function public.invoice_items_are_valid(jsonb,bigint)
to authenticated;

alter table public.invoices
  drop constraint if exists invoices_items_json_array;

alter table public.invoices
  add constraint invoices_items_json_valid
  check (public.invoice_items_are_valid(items_json, subtotal_paise));
