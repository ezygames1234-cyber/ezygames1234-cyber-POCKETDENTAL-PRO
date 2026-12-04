-- POCKETDENTAL PRO: grant appointment writes to signed-in clinic staff.
-- RLS remains the authorization boundary: existing insert/update policies
-- restrict these operations to the permitted clinic roles and practice.
grant insert, update on table public.appointments to authenticated;
