-- Expose only the clinical source context attached to invoices to billing roles.
-- Billing staff do not receive general read access to the clinical chart tables.
create or replace function public.get_invoice_chart_context(
  target_invoice_ids uuid[],
  target_practice_id uuid
)
returns table (
  invoice_id uuid,
  source_surface_item_id uuid,
  patient_id uuid,
  dentition_type text,
  fdi_code text,
  surface_code text,
  finding_code text,
  examination_date date,
  examination_title text
)
language plpgsql
stable
security definer
set search_path = public
as $func$
begin
  if not public.has_practice_role(
    target_practice_id,
    array['owner','admin','receptionist','accountant']
  ) then
    raise exception 'Your clinic role cannot view invoice chart context.';
  end if;

  return query
    select
      invoice.id,
      invoice.source_surface_item_id,
      item.patient_id,
      item.dentition_type,
      item.fdi_code,
      item.surface_code,
      item.finding_code,
      session.examination_date,
      session.title
    from public.invoices invoice
    join public.tooth_surface_items item
      on item.id = invoice.source_surface_item_id
     and item.practice_id = invoice.practice_id
    left join public.tooth_chart_sessions session
      on session.id = item.session_id
     and session.practice_id = item.practice_id
     and session.patient_id = item.patient_id
    where invoice.practice_id = target_practice_id
      and invoice.id = any(coalesce(target_invoice_ids, array[]::uuid[]))
      and invoice.source_surface_item_id is not null;
end;
$func$;

revoke all on function public.get_invoice_chart_context(uuid[],uuid) from public;
grant execute on function public.get_invoice_chart_context(uuid[],uuid) to authenticated;
