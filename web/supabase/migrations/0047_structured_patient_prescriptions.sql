-- Structured, append-only dental prescriptions, scoped to the clinic and patient.
create table if not exists public.patient_prescriptions (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid not null references public.practices(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  issued_by uuid not null references auth.users(id),
  doctor_name text not null,
  doctor_qualification text,
  registration_number text,
  clinic_name text not null,
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 30),
  instructions text not null default '',
  next_visit_date date,
  created_at timestamptz not null default now()
);
create index if not exists patient_prescriptions_patient_time_idx
  on public.patient_prescriptions(practice_id, patient_id, created_at desc);
alter table public.patient_prescriptions enable row level security;
create policy "clinic members read patient prescriptions"
  on public.patient_prescriptions for select to authenticated
  using (public.is_practice_member(practice_id));
create policy "clinical staff create patient prescriptions"
  on public.patient_prescriptions for insert to authenticated
  with check (
    public.is_practice_member(practice_id)
    and issued_by = auth.uid()
    and exists (
      select 1 from public.practice_members pm
      where pm.practice_id = patient_prescriptions.practice_id
        and pm.user_id = auth.uid()
        and pm.is_active = true
        and pm.role in ('owner','admin','dentist')
    )
    and exists (
      select 1 from public.patients p
      where p.id = patient_prescriptions.patient_id
        and p.practice_id = patient_prescriptions.practice_id
        and p.archived_at is null
    )
  );
comment on table public.patient_prescriptions is
  'Append-only structured prescriptions issued by authorised clinical users; never overwrites earlier prescriptions.';
