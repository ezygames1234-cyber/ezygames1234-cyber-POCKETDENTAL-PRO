-- Allow billing roles to validate an FDI completion link without granting chart read access.
create or replace function public.can_invoice_completed_surface_item(
  target_item_id uuid,
  target_patient_id uuid,
  target_practice_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $func$
  select
    public.has_practice_role(
      target_practice_id,
      array['owner','admin','receptionist','accountant']
    )
    and exists (
      select 1
      from public.tooth_surface_items item
      where item.id = target_item_id
        and item.patient_id = target_patient_id
        and item.practice_id = target_practice_id
        and item.lifecycle_state = 'COMPLETED'
    );
$func$;

revoke all on function public.can_invoice_completed_surface_item(uuid,uuid,uuid) from public;
grant execute on function public.can_invoice_completed_surface_item(uuid,uuid,uuid) to authenticated;
