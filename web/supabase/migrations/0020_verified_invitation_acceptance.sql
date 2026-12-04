-- Tighten invitation acceptance: require a verified email and the exact invitation
-- referenced by the Auth invitation metadata. The invitation row still binds email,
-- clinic, role, expiry and status, so editable user metadata cannot grant new access.
create or replace function public.accept_practice_invitation(target_invitation uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_email text;
  v_invitation public.practice_invitations%rowtype;
begin
  if v_user is null then
    raise exception 'Sign in with the invited email address to accept this invitation.';
  end if;

  select lower(u.email) into v_email
  from auth.users u
  where u.id = v_user and u.email_confirmed_at is not null;

  if v_email is null then
    raise exception 'Verify the invited email address before accepting this invitation.';
  end if;

  select * into v_invitation
  from public.practice_invitations
  where id = target_invitation
    and lower(email) = v_email
    and status = 'pending'
    and expires_at > now()
  for update;

  if not found then
    raise exception 'This invitation is invalid, expired, already used, or belongs to another email address.';
  end if;

  insert into public.practice_members(practice_id, user_id, role, is_active)
  values (v_invitation.practice_id, v_user, v_invitation.role, true)
  on conflict (practice_id, user_id)
  do update set role = excluded.role, is_active = true;

  update public.practice_invitations
    set status = 'accepted', accepted_user_id = v_user
    where id = v_invitation.id;

  insert into public.audit_logs(practice_id, actor_user_id, action, entity_type, entity_id, details)
  values (v_invitation.practice_id, v_user, 'staff_invitation_accepted',
    'practice_invitation', v_invitation.id,
    jsonb_build_object('email', v_email, 'role', v_invitation.role));
end;
$$;
revoke all on function public.accept_practice_invitation(uuid) from public;
grant execute on function public.accept_practice_invitation(uuid) to authenticated;
