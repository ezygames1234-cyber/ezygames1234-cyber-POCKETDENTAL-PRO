-- POCKETDENTAL PRO: owner/admin clinic profile and branch management.
-- Apply after 0002_role_based_access.sql.

grant update (name) on public.practices to authenticated;
grant insert, update on public.branches to authenticated;

drop policy if exists "owners manage practice profile" on public.practices;
create policy "owners manage practice profile" on public.practices
for update to authenticated
using (public.has_practice_role(id, array['owner','admin']))
with check (public.has_practice_role(id, array['owner','admin']));

drop policy if exists "owners create branches" on public.branches;
create policy "owners create branches" on public.branches
for insert to authenticated
with check (public.has_practice_role(practice_id, array['owner','admin']));

drop policy if exists "owners update branches" on public.branches;
create policy "owners update branches" on public.branches
for update to authenticated
using (public.has_practice_role(practice_id, array['owner','admin']))
with check (public.has_practice_role(practice_id, array['owner','admin']));
