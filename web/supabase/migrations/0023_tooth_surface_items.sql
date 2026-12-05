-- Surface-level FDI chart entries with baseline / planned / completed lifecycle.
-- Existing tooth_states rows remain unchanged and continue to provide whole-tooth history.
create table if not exists public.tooth_surface_items (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid not null references public.practices(id) on delete cascade,
  patient_id uuid not null,
  dentition_type text not null check (dentition_type in ('ADULT','PRIMARY')),
  fdi_code text not null,
  surface_code text not null check (surface_code in ('M','D','O','I','B','F','L','P','WHOLE')),
  finding_code text not null check (finding_code in ('CARIES','RESTORATION','FRACTURE','SEALANT','RCT','CROWN','EXTRACTION','IMPLANT','OTHER')),
  lifecycle_state text not null check (lifecycle_state in ('BASELINE','PLANNED','COMPLETED')),
  notes text not null default '',
  created_by uuid not null references auth.users(id),
  updated_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tooth_surface_items_patient_same_practice_fk
    foreign key (patient_id, practice_id) references public.patients(id, practice_id) on delete cascade,
  constraint tooth_surface_items_fdi_valid check (
    (dentition_type = 'ADULT' and fdi_code ~ '^(1[1-8]|2[1-8]|3[1-8]|4[1-8])$')
    or (dentition_type = 'PRIMARY' and fdi_code ~ '^(5[1-5]|6[1-5]|7[1-5]|8[1-5])$')
  ),
  constraint tooth_surface_items_notes_length check (char_length(notes) <= 1500),
  unique (patient_id, dentition_type, fdi_code, surface_code, finding_code, lifecycle_state)
);
create index if not exists tooth_surface_items_patient_idx
  on public.tooth_surface_items(practice_id, patient_id, fdi_code);

alter table public.tooth_surface_items enable row level security;
create policy "clinical team read tooth surface items" on public.tooth_surface_items
  for select to authenticated
  using (public.has_practice_role(practice_id, array['owner','admin','dentist','assistant']));
create policy "dentists add tooth surface items" on public.tooth_surface_items
  for insert to authenticated
  with check (created_by = auth.uid() and public.has_practice_role(practice_id, array['owner','admin','dentist']));
create or replace function public.preserve_tooth_surface_creator()
returns trigger language plpgsql set search_path = public
as $func$
begin
  new.created_by := old.created_by;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$func$;
create trigger tooth_surface_items_preserve_creator
before update on public.tooth_surface_items
for each row execute function public.preserve_tooth_surface_creator();

create policy "dentists update tooth surface items" on public.tooth_surface_items
  for update to authenticated
  using (public.has_practice_role(practice_id, array['owner','admin','dentist']))
  with check (updated_by = auth.uid() and public.has_practice_role(practice_id, array['owner','admin','dentist']));
grant select, insert, update on public.tooth_surface_items to authenticated;
grant execute on function public.preserve_tooth_surface_creator() to authenticated;
