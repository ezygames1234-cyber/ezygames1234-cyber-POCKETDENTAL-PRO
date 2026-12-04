-- Secure clinic staff invitations. Invitation acceptance is bound to the verified auth email.
create table if not exists public.practice_invitations (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid not null references public.practices(id) on delete cascade,
  email text not null,
  role text not null check (role in ('admin','dentist','receptionist','assistant','accountant')),
  invited_by uuid not null references auth.users(id),
  status text not null default 'pending' check (status in ('pending','accepted','revoked','expired')),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_user_id uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists practice_invitations_practice_created_idx
  on public.practice_invitations(practice_id, created_at desc);
create unique index if not exists practice_invitations_one_pending_email_uidx
  on public.practice_invitations(practice_id, lower(email))
  where status = 'pending';
alter table public.practice_invitations enable row level security;
create policy "owners admins read invitations" on public.practice_invitations
  for select to authenticated
  using (public.has_practice_role(practice_id, array['owner','admin']));
create policy "owners admins create invitations" on public.practice_invitations
  for insert to authenticated
  with check (
    invited_by = auth.uid()
    and public.has_practice_role(practice_id, array['owner','admin'])
    and (role <> 'admin' or public.has_practice_role(practice_id, array['owner']))
  );
revoke all on public.practice_invitations from anon, authenticated;
grant select, insert on public.practice_invitations to authenticated;
grant all on public.practice_invitations to service_role;

create or replace function public.accept_practice_invitation()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_invitation public.practice_invitations%rowtype;
begin
  if v_user is null or v_email = '' then
    raise exception 'Sign in with the invited email address to accept this invitation.';
  end if;

  select * into v_invitation
  from public.practice_invitations
  where lower(email) = v_email
    and status = 'pending'
    and expires_at > now()
  order by created_at desc
  limit 1
  for update;

  if not found then
    raise exception 'No valid invitation was found for this email address. Ask the clinic administrator to send a new invitation.';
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
revoke all on function public.accept_practice_invitation() from public;
grant execute on function public.accept_practice_invitation() to authenticated;
