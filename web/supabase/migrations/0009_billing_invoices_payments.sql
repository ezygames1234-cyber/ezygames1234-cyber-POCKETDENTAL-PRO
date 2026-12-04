-- POCKETDENTAL PRO: tenant-scoped invoices and append-only payment receipts.
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid not null references public.practices(id) on delete cascade,
  branch_id uuid,
  patient_id uuid not null,
  invoice_number text not null,
  description text not null,
  subtotal_paise bigint not null check (subtotal_paise between 1 and 1000000000),
  gst_bps integer not null default 0 check (gst_bps between 0 and 2800),
  tax_paise bigint generated always as (round(subtotal_paise * gst_bps / 10000.0)::bigint) stored,
  total_paise bigint generated always as (subtotal_paise + round(subtotal_paise * gst_bps / 10000.0)::bigint) stored,
  paid_paise bigint not null default 0 check (paid_paise >= 0),
  status text not null default 'ISSUED' check (status in ('ISSUED','PARTIALLY_PAID','PAID','VOID')),
  issue_date date not null default current_date,
  due_date date,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  constraint invoices_patient_same_practice_fk foreign key(patient_id,practice_id) references public.patients(id,practice_id),
  constraint invoices_branch_same_practice_fk foreign key(branch_id,practice_id) references public.branches(id,practice_id),
  constraint invoices_number_length check (char_length(invoice_number) between 3 and 40),
  constraint invoices_description_length check (char_length(btrim(description)) between 2 and 300),
  constraint invoices_paid_not_over_total check (paid_paise <= subtotal_paise + round(subtotal_paise * gst_bps / 10000.0)::bigint),
  unique (practice_id, invoice_number),
  unique (id, practice_id)
);
create index if not exists invoices_practice_date_idx on public.invoices(practice_id, issue_date desc, created_at desc);
create index if not exists invoices_practice_patient_idx on public.invoices(practice_id, patient_id);

create table if not exists public.invoice_payments (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid not null references public.practices(id) on delete cascade,
  invoice_id uuid not null,
  amount_paise bigint not null check (amount_paise > 0 and amount_paise <= 1000000000),
  method text not null check (method in ('CASH','UPI','CARD','BANK_TRANSFER','OTHER')),
  reference text not null default '',
  received_at timestamptz not null default now(),
  received_by uuid not null references auth.users(id),
  constraint invoice_payments_invoice_same_practice_fk foreign key(invoice_id,practice_id) references public.invoices(id,practice_id),
  constraint invoice_payments_reference_length check (char_length(reference) <= 120)
);
create index if not exists invoice_payments_invoice_time_idx on public.invoice_payments(practice_id,invoice_id,received_at desc);

-- Serialize receipts against the invoice row so concurrent payments cannot over-collect.
create or replace function public.apply_invoice_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total bigint;
  v_paid bigint;
  v_status text;
begin
  select total_paise, paid_paise, status
    into v_total, v_paid, v_status
    from public.invoices
    where id = new.invoice_id and practice_id = new.practice_id
    for update;
  if not found then
    raise exception 'Invoice not found in this clinic';
  end if;
  if v_status = 'VOID' then
    raise exception 'Payments cannot be recorded against a void invoice';
  end if;
  if new.amount_paise > v_total - v_paid then
    raise exception 'Payment exceeds the outstanding invoice balance';
  end if;
  update public.invoices
    set paid_paise = v_paid + new.amount_paise,
        status = case when v_paid + new.amount_paise = v_total then 'PAID' else 'PARTIALLY_PAID' end
    where id = new.invoice_id and practice_id = new.practice_id;
  return new;
end;
$$;
drop trigger if exists invoice_payment_apply on public.invoice_payments;
create trigger invoice_payment_apply
before insert on public.invoice_payments
for each row execute function public.apply_invoice_payment();

alter table public.invoices enable row level security;
alter table public.invoice_payments enable row level security;
create policy "clinic team read invoices" on public.invoices
for select to authenticated
using (public.has_practice_role(practice_id,array['owner','admin','dentist','receptionist','accountant']));
create policy "billing roles create invoices" on public.invoices
for insert to authenticated
with check (created_by=auth.uid() and public.has_practice_role(practice_id,array['owner','admin','receptionist','accountant']));
create policy "clinic team read invoice payments" on public.invoice_payments
for select to authenticated
using (public.has_practice_role(practice_id,array['owner','admin','dentist','receptionist','accountant']));
create policy "billing roles record invoice payments" on public.invoice_payments
for insert to authenticated
with check (received_by=auth.uid() and public.has_practice_role(practice_id,array['owner','admin','receptionist','accountant']));
grant select, insert on public.invoices to authenticated;
grant select, insert on public.invoice_payments to authenticated;
