-- POCKETDENTAL PRO: allow signed-in users to query appointment rows.
-- Row Level Security remains enabled and the existing clinic-role policy
-- "authorized staff read appointments" continues to enforce tenant/role access.
grant select on table public.appointments to authenticated;
