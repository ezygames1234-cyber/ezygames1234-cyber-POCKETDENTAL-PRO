-- Permit a practical comma-separated list of laboratory work types.
alter table public.lab_orders
  drop constraint if exists lab_orders_work_type_length;
alter table public.lab_orders
  add constraint lab_orders_work_type_length
  check (char_length(btrim(work_type)) between 2 and 500);
