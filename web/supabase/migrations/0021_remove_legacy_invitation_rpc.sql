-- Remove the legacy no-argument invitation acceptance RPC.
-- All acceptance must go through the verified-email, exact-invitation-ID function
-- introduced in migration 0020.
drop function if exists public.accept_practice_invitation();
