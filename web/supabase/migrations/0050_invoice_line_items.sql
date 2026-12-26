-- Persist editable invoice line items without changing existing invoice/payment records.
alter table public.invoices
  add column if not exists items_json jsonb not null default '[]'::jsonb;

alter table public.invoices
  drop constraint if exists invoices_items_json_array;
alter table public.invoices
  add constraint invoices_items_json_array
  check (jsonb_typeof(items_json) = 'array' and jsonb_array_length(items_json) <= 100);
