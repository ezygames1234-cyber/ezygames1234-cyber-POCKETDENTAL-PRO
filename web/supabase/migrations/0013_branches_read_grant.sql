-- POCKETDENTAL PRO: grant authenticated clinic members SQL-level read access to branches.
-- Existing RLS policy "members read own branches" continues to enforce tenant isolation.
grant select on table public.branches to authenticated;
