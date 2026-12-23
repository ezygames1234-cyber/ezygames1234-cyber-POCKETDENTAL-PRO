-- Allow the trusted server-side platform licence controller to resolve clinic names.
-- This is a read-only grant for service_role; it does not grant access to anon or
-- authenticated clinic users and does not change any row-level security policies.
grant select on table public.practices to service_role;

comment on table public.practices is
  'Clinic tenant records. Platform licence listing may read clinic names using the server-only service_role.';
