-- Enforce that every newly issued invoice starts unpaid.
-- Subsequent balance changes are performed only by the invoice payment trigger.
create or replace function public.guard_new_invoice_balance()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.paid_paise <> 0 or new.status <> 'ISSUED' then
    raise exception 'A new invoice must start with zero paid balance and ISSUED status; record receipts separately.';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_new_invoice_balance() from public, anon, authenticated;

drop trigger if exists invoice_initial_balance_guard on public.invoices;
create trigger invoice_initial_balance_guard
before insert on public.invoices
for each row execute function public.guard_new_invoice_balance();
