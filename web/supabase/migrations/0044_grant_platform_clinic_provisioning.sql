-- Permit the server-only platform licence controller to provision clinics.
-- These grants are limited to service_role; clinic users receive no additional privileges.
-- DELETE on practices is required only for the action's compensating rollback.
grant insert, delete on table public.practices to service_role;
grant insert on table public.practice_members to service_role;
grant insert on table public.audit_logs to service_role;
