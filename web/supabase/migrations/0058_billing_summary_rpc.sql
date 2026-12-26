-- Return exact clinic-wide billing totals without loading every invoice into the page.
-- The caller must be an active billing/clinical member of the requested clinic.

create or replace function public.get_billing_summary(target_practice_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_result jsonb;
begin
  if auth.uid() is null
     or not public.has_practice_role(
       target_practice_id,
       array['owner','admin','dentist','receptionist','accountant']
     ) then
    raise exception 'Not authorized to view this clinic billing summary'
      using errcode = '42501';
  end if;

  select jsonb_build_object(
    'invoice_count', count(*)::bigint,
    'outstanding_count', count(*) filter (
      where status <> 'VOID' and total_paise > paid_paise
    )::bigint,
    'outstanding_paise', coalesce(sum(total_paise - paid_paise) filter (
      where status <> 'VOID'
    ), 0)::bigint,
    'collected_paise', coalesce(sum(paid_paise), 0)::bigint
  )
    into v_result
    from public.invoices
   where practice_id = target_practice_id;

  return v_result;
end;
$$;

revoke all on function public.get_billing_summary(uuid)
from public, anon;
grant execute on function public.get_billing_summary(uuid)
to authenticated;
