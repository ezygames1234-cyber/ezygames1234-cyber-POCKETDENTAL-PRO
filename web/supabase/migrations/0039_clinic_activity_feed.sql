-- Safe, clinic-member activity feed over the existing append-only audit log.
-- Raw audit details remain restricted to owners/admins; this view deliberately
-- exposes only event metadata and verifies membership for every requested row.
create or replace view public.clinic_activity
with (security_barrier = true)
as
select
  id,
  practice_id,
  actor_user_id,
  action,
  entity_type,
  entity_id,
  created_at
from public.audit_logs
where public.is_practice_member(practice_id);

comment on view public.clinic_activity is
  'Sanitized activity feed for active clinic members; excludes audit details and patient data.';

revoke all on public.clinic_activity from public, anon;
grant select on public.clinic_activity to authenticated;

create index if not exists audit_logs_practice_created_id_idx
  on public.audit_logs(practice_id, created_at desc, id desc);
