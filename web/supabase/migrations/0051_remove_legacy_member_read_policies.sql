-- POCKETDENTAL PRO: remove legacy member-wide clinical record read policies.
-- PostgreSQL combines permissive RLS policies with OR. The role-specific policies
-- introduced in 0002 therefore cannot restrict access while these older policies
-- from 0001 remain present.
drop policy if exists "members read own patients" on public.patients;
drop policy if exists "members read own appointments" on public.appointments;
