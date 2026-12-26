-- POCKETDENTAL PRO: make consent activation and sitting progress database-controlled.
-- Direct table UPDATE is removed; the SECURITY DEFINER RPC validates role and state
-- while locking the plan row, so concurrent submissions cannot skip or duplicate sittings.

revoke update on table public.treatment_plans from public, anon, authenticated;
-- Column-level grants are independent of table-level grants and must be revoked too.
revoke update (
  sittings_completed,
  status,
  consent_signed_by,
  consent_signed_at,
  updated_at
) on table public.treatment_plans from public, anon, authenticated;


-- Inserts may create a proposed plan only. Consent and ACTIVE status must be
-- established through transition_treatment_plan(), never by direct INSERT.
create or replace function public.guard_treatment_plan_initial_state()
returns trigger
language plpgsql
security definer
set search_path = public
as $
begin
  if new.status <> 'PROPOSED'
     or new.sittings_completed <> 0
     or new.consent_signed_by <> ''
     or new.consent_signed_at is not null then
    raise exception 'New treatment plans must begin as proposed with no recorded consent or completed sittings';
  end if;
  return new;
end;
$;

revoke all on function public.guard_treatment_plan_initial_state() from public, anon, authenticated;
drop trigger if exists treatment_plans_guard_initial_state on public.treatment_plans;
create trigger treatment_plans_guard_initial_state
before insert on public.treatment_plans
for each row
execute function public.guard_treatment_plan_initial_state();

create or replace function public.transition_treatment_plan(
  target_plan_id uuid,
  transition_action text,
  consent_signer text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan public.treatment_plans%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required';
  end if;

  select *
    into v_plan
    from public.treatment_plans
   where id = target_plan_id
   for update;

  if not found then
    raise exception 'Treatment plan not found';
  end if;

  if not public.has_practice_role(
    v_plan.practice_id,
    array['owner','admin','dentist']
  ) then
    raise exception 'Your clinic role cannot change treatment progress';
  end if;

  if transition_action = 'activate' then
    if v_plan.status <> 'PROPOSED'
       or v_plan.consent_signed_by <> ''
       or v_plan.consent_signed_at is not null then
      raise exception 'Only a proposed plan without recorded consent can be activated';
    end if;

    if consent_signer is null
       or char_length(btrim(consent_signer)) < 1
       or char_length(btrim(consent_signer)) > 120 then
      raise exception 'A valid patient or guardian consent signer is required';
    end if;

    update public.treatment_plans
       set consent_signed_by = btrim(consent_signer),
           consent_signed_at = now(),
           status = 'ACTIVE',
           updated_at = now()
     where id = target_plan_id
     returning * into v_plan;

  elsif transition_action = 'advance' then
    if v_plan.status <> 'ACTIVE'
       or v_plan.consent_signed_by = ''
       or v_plan.consent_signed_at is null then
      raise exception 'Treatment must be active with recorded consent before a sitting can be completed';
    end if;

    if v_plan.sittings_completed >= v_plan.sittings_planned then
      raise exception 'All planned treatment sittings are already completed';
    end if;

    update public.treatment_plans
       set sittings_completed = v_plan.sittings_completed + 1,
           status = case
             when v_plan.sittings_completed + 1 >= v_plan.sittings_planned then 'COMPLETED'
             else 'ACTIVE'
           end,
           updated_at = now()
     where id = target_plan_id
     returning * into v_plan;

  else
    raise exception 'Unsupported treatment plan transition';
  end if;

  return jsonb_build_object(
    'id', v_plan.id,
    'practice_id', v_plan.practice_id,
    'patient_id', v_plan.patient_id,
    'status', v_plan.status,
    'sittings_completed', v_plan.sittings_completed,
    'sittings_planned', v_plan.sittings_planned,
    'consent_signed_by', v_plan.consent_signed_by
  );
end;
$$;

revoke all on function public.transition_treatment_plan(uuid,text,text) from public, anon;
grant execute on function public.transition_treatment_plan(uuid,text,text) to authenticated;
