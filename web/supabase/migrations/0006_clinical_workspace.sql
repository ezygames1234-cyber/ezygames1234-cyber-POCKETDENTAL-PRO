-- POCKETDENTAL PRO: tenant-scoped clinical chart and append-only clinical notes.
create table if not exists public.tooth_states (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid not null references public.practices(id) on delete cascade,
  patient_id uuid not null,
  dentition_type text not null check (dentition_type in ('ADULT','PRIMARY')),
  fdi_code text not null,
  condition_code text not null default 'HEALTHY'
    check (condition_code in ('HEALTHY','CARIES','RCT','CROWN','FILLING','EXTRACTED','IMPLANT','WATCH')),
  surface_notes text not null default '',
  updated_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tooth_states_patient_same_practice_fk
    foreign key (patient_id, practice_id) references public.patients(id, practice_id) on delete cascade,
  constraint tooth_states_fdi_code_valid check (
    (dentition_type = 'ADULT' and fdi_code ~ '^(1[1-8]|2[1-8]|3[1-8]|4[1-8])$')
    or
    (dentition_type = 'PRIMARY' and fdi_code ~ '^(5[1-5]|6[1-5]|7[1-5]|8[1-5])$')
  ),
  unique (patient_id, dentition_type, fdi_code)
);
create index if not exists tooth_states_practice_patient_idx on public.tooth_states(practice_id, patient_id);

create table if not exists public.clinical_notes (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid not null references public.practices(id) on delete cascade,
  patient_id uuid not null,
  author_user_id uuid not null references auth.users(id),
  subjective text not null default '',
  objective text not null default '',
  assessment text not null default '',
  plan_text text not null default '',
  prescription_summary text not null default '',
  signed boolean not null default false,
  created_at timestamptz not null default now(),
  constraint clinical_notes_patient_same_practice_fk
    foreign key (patient_id, practice_id) references public.patients(id, practice_id) on delete cascade,
  constraint clinical_notes_content_present check (
    length(btrim(subjective || objective || assessment || plan_text || prescription_summary)) > 0
  )
);
create index if not exists clinical_notes_patient_time_idx on public.clinical_notes(practice_id, patient_id, created_at desc);

alter table public.tooth_states enable row level security;
alter table public.clinical_notes enable row level security;

create policy "clinical team read tooth states" on public.tooth_states
for select to authenticated
using (public.has_practice_role(practice_id, array['owner','admin','dentist','assistant']));
create policy "dentists update tooth states" on public.tooth_states
for insert to authenticated
with check (updated_by = auth.uid() and public.has_practice_role(practice_id, array['owner','admin','dentist']));
create policy "dentists amend tooth states" on public.tooth_states
for update to authenticated
using (public.has_practice_role(practice_id, array['owner','admin','dentist']))
with check (updated_by = auth.uid() and public.has_practice_role(practice_id, array['owner','admin','dentist']));

create policy "clinical team read notes" on public.clinical_notes
for select to authenticated
using (public.has_practice_role(practice_id, array['owner','admin','dentist','assistant']));
create policy "clinical team add notes" on public.clinical_notes
for insert to authenticated
with check (author_user_id = auth.uid() and public.has_practice_role(practice_id, array['owner','admin','dentist','assistant']));

grant select, insert, update on public.tooth_states to authenticated;
grant select, insert on public.clinical_notes to authenticated;
-- Notes are intentionally append-only: no update or delete policy is provided.
