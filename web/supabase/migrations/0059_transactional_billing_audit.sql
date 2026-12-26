-- POCKETDENTAL PRO: write billing audit events atomically with invoice/receipt inserts.
-- If an audit row cannot be written, the originating billing transaction fails too.

create or replace function public.audit_invoice_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.audit_logs (
    practice_id, actor_user_id, action, entity_type, entity_id, details
  ) values (
    new.practice_id,
    new.created_by,
    'invoice_created',
    'invoice',
    new.id,
    jsonb_build_object(
      'invoice_number', new.invoice_number,
      'total_paise', new.total_paise
    )
  );
  return new;
end;
$$;

create or replace function public.audit_invoice_payment_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.audit_logs (
    practice_id, actor_user_id, action, entity_type, entity_id, details
  ) values (
    new.practice_id,
    new.received_by,
    'invoice_payment_received',
    'invoice',
    new.invoice_id,
    jsonb_build_object(
      'payment_id', new.id,
      'amount_paise', new.amount_paise,
      'method', new.method
    )
  );
  return new;
end;
$$;

revoke all on function public.audit_invoice_insert() from public, anon, authenticated;
revoke all on function public.audit_invoice_payment_insert() from public, anon, authenticated;

drop trigger if exists invoices_audit_insert on public.invoices;
create trigger invoices_audit_insert
after insert on public.invoices
for each row execute function public.audit_invoice_insert();

drop trigger if exists invoice_payments_audit_insert on public.invoice_payments;
create trigger invoice_payments_audit_insert
after insert on public.invoice_payments
for each row execute function public.audit_invoice_payment_insert();
