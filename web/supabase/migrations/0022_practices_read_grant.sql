-- POCKETDENTAL PRO: allow authenticated clinic members to read their practice profile.
-- The existing RLS policy "members read own practices" continues to enforce tenant isolation.
grant select on table public.practices to authenticated;
