-- POCKETDENTAL PRO: tenant-scoped treatment plans.
create table if not exists public.treatment_plans (
 id uuid primary key default gen_random_uuid(),
 practice_id uuid not null references public.practices(id) on delete cascade,
 branch_id uuid, patient_id uuid not null,
 doctor_name text not null default '', title text not null, fdi_code text not null default '',
 procedure_name text not null,
 unit_fee_paise bigint not null default 0 check(unit_fee_paise between 0 and 1000000000),
 gst_bps integer not null default 0 check(gst_bps between 0 and 2800),
 sittings_planned integer not null default 1 check(sittings_planned between 1 and 50),
 sittings_completed integer not null default 0 check(sittings_completed between 0 and sittings_planned),
 status text not null default 'PROPOSED' check(status in ('PROPOSED','ACTIVE','COMPLETED')),
 consent_signed_by text not null default '', consent_signed_at timestamptz,
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint treatment_plans_patient_same_practice_fk foreign key(patient_id,practice_id) references public.patients(id,practice_id),
 constraint treatment_plans_branch_same_practice_fk foreign key(branch_id,practice_id) references public.branches(id,practice_id),
 constraint treatment_plans_title_length check(char_length(title) between 2 and 160),
 constraint treatment_plans_procedure_length check(char_length(procedure_name) between 2 and 120),
 constraint treatment_plans_doctor_length check(char_length(doctor_name)<=100),
 constraint treatment_plans_consent_consistency check(
  (consent_signed_by='' and consent_signed_at is null and status in ('PROPOSED','COMPLETED'))
  or (consent_signed_by<>'' and consent_signed_at is not null and status in ('ACTIVE','COMPLETED'))
 )
);
create index if not exists treatment_plans_practice_patient_idx on public.treatment_plans(practice_id,patient_id,created_at desc);
alter table public.treatment_plans enable row level security;
create policy "clinical staff read treatment plans" on public.treatment_plans for select to authenticated
 using(public.has_practice_role(practice_id,array['owner','admin','dentist','assistant','receptionist']));
create policy "clinical staff create treatment plans" on public.treatment_plans for insert to authenticated
 with check(created_by=auth.uid() and public.has_practice_role(practice_id,array['owner','admin','dentist']));
create policy "clinical staff update treatment plans" on public.treatment_plans for update to authenticated
 using(public.has_practice_role(practice_id,array['owner','admin','dentist']))
 with check(public.has_practice_role(practice_id,array['owner','admin','dentist']));
grant select on public.treatment_plans to authenticated;
grant insert(practice_id,branch_id,patient_id,doctor_name,title,fdi_code,procedure_name,unit_fee_paise,gst_bps,sittings_planned,sittings_completed,status,consent_signed_by,consent_signed_at,created_by) on public.treatment_plans to authenticated;
grant update(sittings_completed,status,consent_signed_by,consent_signed_at,updated_at) on public.treatment_plans to authenticated;
