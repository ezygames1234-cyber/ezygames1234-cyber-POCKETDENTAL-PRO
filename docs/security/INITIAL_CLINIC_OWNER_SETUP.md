# Initial clinic-owner provisioning (platform administrator only)

This is a controlled bootstrap procedure for a new POCKETDENTAL PRO Supabase project.
It is intentionally **not** exposed as a public signup page or an authenticated-user RPC.
Only a trusted platform administrator should perform these steps.

## Prerequisites

1. Confirm `0001_initial_schema.sql` has been applied.
2. Apply `0002_role_based_access.sql` in Supabase SQL Editor. The role-based policies are not active until this migration succeeds.
3. In Supabase Dashboard → Authentication → Users, invite or create the clinic owner's account.
   - Use the clinic owner's correct email address.
   - Let Supabase send the invitation/confirmation flow.
   - Copy the resulting Auth user UUID from the Users page.
4. Do not put a Supabase service-role key in browser code, `.env.local` variables prefixed with `NEXT_PUBLIC_`, GitHub, or this SQL script.

## Create the first clinic, branch, and owner membership

Open Supabase Dashboard → SQL Editor → New query. Replace the three example values below:
- `OWNER_AUTH_USER_UUID`: the Auth user UUID copied from step 3.
- `Clinic name`: the real clinic display name.
- `Main clinic`: the initial branch name.

Run this as the trusted project administrator in the SQL Editor. The transaction verifies that the Auth user exists and is not already an active member of a clinic. It then creates the practice, first branch, and owner membership together.

```sql
begin;

do $provision$
declare
  owner_user_id uuid := 'OWNER_AUTH_USER_UUID';
  clinic_name text := 'Clinic name';
  first_branch_name text := 'Main clinic';
  new_practice_id uuid;
begin
  if not exists (select 1 from auth.users where id = owner_user_id) then
    raise exception 'The supplied owner UUID does not exist in Supabase Auth';
  end if;

  if exists (
    select 1 from public.practice_members
    where user_id = owner_user_id and is_active = true
  ) then
    raise exception 'This user already has an active clinic membership; stop and review before provisioning';
  end if;

  insert into public.practices (name)
  values (clinic_name)
  returning id into new_practice_id;

  insert into public.branches (practice_id, name)
  values (new_practice_id, first_branch_name);

  insert into public.practice_members (practice_id, user_id, role, is_active)
  values (new_practice_id, owner_user_id, 'owner', true);

  raise notice 'Clinic provisioned. Practice ID: %', new_practice_id;
end
$provision$;

commit;
```

Save the generated Practice ID in the platform's secure operational records. It is not a password or service key, but it should still be handled as internal tenant metadata.

## Verify the setup

Run this read-only query in SQL Editor, replacing the email address:

```sql
select
  p.name as clinic_name,
  p.id as practice_id,
  pm.role,
  pm.is_active,
  u.email
from public.practice_members pm
join public.practices p on p.id = pm.practice_id
join auth.users u on u.id = pm.user_id
where u.email = 'owner@example.com';
```

Expected result: one row with the clinic name, the owner's email, role `owner`, and `is_active = true`.

The owner can then sign in at the web app. The workspace route checks the authenticated user's active membership before rendering the dashboard.

## Important safety notes

- Never create a public endpoint that accepts arbitrary `practice_id` or `role` values from a browser.
- Never let a clinic user insert, update, or delete rows in `practice_members` directly.
- Staff invitations, role changes, and deactivation must be implemented through a trusted server-side provisioning path with explicit owner/admin authorization and audit logging.
- This bootstrap only creates the clinic, its first branch, and its owner membership. It does not make the demo dashboard production-ready or provision staff.
- Before real patient information is entered, complete the remaining security review, verify backup and restore procedures, configure Auth redirect URLs/email delivery, and test tenant isolation with separate test clinics and users.
