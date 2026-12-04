-- POCKETDENTAL PRO: add branch contact fields used by Clinic Settings.
-- Safe to run after migrations 0001 through 0004. Existing branch records are preserved.
alter table public.branches
  add column if not exists address text,
  add column if not exists phone text;

grant update (name, address, phone) on public.branches to authenticated;
