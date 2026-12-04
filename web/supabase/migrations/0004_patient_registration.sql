-- Patient registration fields and clinic-scoped patient codes.
alter table public.patients
  add column if not exists address text,
  add column if not exists emergency_contact text,
  add column if not exists phone_relation_label text not null default 'Self',
  add column if not exists whatsapp_opt_out boolean not null default false;
alter table public.patients alter column patient_code set default
  ('PD-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)));
create unique index if not exists patients_practice_code_uidx
  on public.patients(practice_id, patient_code) where patient_code is not null;
grant select, insert, update on public.patients to authenticated;
