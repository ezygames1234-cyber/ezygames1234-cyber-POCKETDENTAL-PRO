-- Enforce both the active clinic context and its licence inside the privileged
-- team-management RPC. The client cannot choose another clinic by changing a
-- membership ID or calling the RPC directly.
drop function if exists public.manage_practice_member(uuid, text, boolean);

create or replace function public.manage_practice_member(
  target_member uuid,
  expected_practice uuid,
  new_role text,
  new_active boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_practice uuid;
  v_target_user uuid;
  v_old_role text;
  v_actor_role text;
begin
  if v_actor is null then
    raise exception 'Authentication required';
  end if;

  if expected_practice is null then
    raise exception 'An active clinic context is required';
  end if;

  if new_role is null or new_role not in ('admin','dentist','receptionist','assistant','accountant') then
    raise exception 'Invalid staff role';
  end if;

  select practice_id, user_id, role
    into v_practice, v_target_user, v_old_role
    from public.practice_members
    where id = target_member
    for update;

  if not found then
    raise exception 'Staff membership not found';
  end if;

  if v_practice <> expected_practice then
    raise exception 'Staff membership does not belong to the selected clinic';
  end if;

  if not public.is_practice_license_active(v_practice) then
    raise exception 'This clinic licence is expired or suspended';
  end if;

  select role into v_actor_role
    from public.practice_members
    where practice_id = v_practice
      and user_id = v_actor
      and is_active = true;

  if v_actor_role is null or v_actor_role not in ('owner','admin') then
    raise exception 'Only an active clinic owner or administrator can manage staff';
  end if;

  if v_target_user = v_actor then
    raise exception 'You cannot change or deactivate your own clinic access';
  end if;

  if v_old_role = 'owner' then
    raise exception 'Clinic ownership cannot be changed from staff management';
  end if;

  if v_actor_role = 'admin' and (v_old_role = 'admin' or new_role = 'admin') then
    raise exception 'Only the clinic owner can manage administrator access';
  end if;

  update public.practice_members
    set role = new_role,
        is_active = new_active
    where id = target_member
      and practice_id = expected_practice;

  if not found then
    raise exception 'Staff membership changed or is no longer available';
  end if;

  insert into public.audit_logs (
    practice_id, actor_user_id, action, entity_type, entity_id, details
  ) values (
    v_practice, v_actor, 'staff_membership_updated', 'practice_member', target_member,
    jsonb_build_object(
      'previous_role', v_old_role,
      'new_role', new_role,
      'active', new_active
    )
  );
end;
$$;

revoke all on function public.manage_practice_member(uuid, uuid, text, boolean)
  from public, anon;
grant execute on function public.manage_practice_member(uuid, uuid, text, boolean)
  to authenticated;
