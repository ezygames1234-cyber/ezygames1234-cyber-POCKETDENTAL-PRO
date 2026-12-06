-- POCKETDENTAL PRO: allow authenticated users to read their own clinic membership rows.
-- The existing RLS policy "members read own memberships" remains the tenant boundary.
-- This is the missing SQL table privilege required before PostgREST can evaluate that policy.
grant select on table public.practice_members to authenticated;
