-- Prescription identity and reusable brand catalogue, kept separate from stock inventory.
create table if not exists public.practice_prescription_clinics (
  practice_id uuid primary key references public.practices(id) on delete cascade,
  clinic_address text not null default '',
  clinic_phone text not null default '',
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

create table if not exists public.practice_prescription_doctors (
  practice_id uuid not null references public.practices(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  doctor_name text not null default '',
  qualification text not null default '',
  registration_number text not null default '',
  updated_at timestamptz not null default now(),
  primary key (practice_id, user_id)
);

create table if not exists public.practice_prescription_brands (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid not null references public.practices(id) on delete cascade,
  brand_name text not null check (char_length(trim(brand_name)) between 1 and 120),
  strength text not null check (char_length(trim(strength)) between 1 and 80),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique (practice_id, brand_name, strength)
);
create index if not exists practice_prescription_brands_clinic_idx
  on public.practice_prescription_brands(practice_id, brand_name);

alter table public.practice_prescription_clinics enable row level security;
alter table public.practice_prescription_doctors enable row level security;
alter table public.practice_prescription_brands enable row level security;

create policy "clinic members read prescription clinic details"
  on public.practice_prescription_clinics for select to authenticated
  using (public.is_practice_member(practice_id));
create policy "clinic managers manage prescription clinic details"
  on public.practice_prescription_clinics for all to authenticated
  using (public.has_practice_role(practice_id, array['owner','admin']))
  with check (public.has_practice_role(practice_id, array['owner','admin']));

create policy "doctors read own prescription profile"
  on public.practice_prescription_doctors for select to authenticated
  using (user_id = auth.uid() and public.is_practice_member(practice_id));
create policy "doctors manage own prescription profile"
  on public.practice_prescription_doctors for all to authenticated
  using (user_id = auth.uid() and public.has_practice_role(practice_id, array['owner','admin','dentist']))
  with check (user_id = auth.uid() and public.has_practice_role(practice_id, array['owner','admin','dentist']));

create policy "clinic members read prescription brands"
  on public.practice_prescription_brands for select to authenticated
  using (public.is_practice_member(practice_id));
create policy "clinical staff add prescription brands"
  on public.practice_prescription_brands for insert to authenticated
  with check (created_by = auth.uid() and public.has_practice_role(practice_id, array['owner','admin','dentist']));
create policy "clinical staff update prescription brands"
  on public.practice_prescription_brands for update to authenticated
  using (public.has_practice_role(practice_id, array['owner','admin','dentist']))
  with check (public.has_practice_role(practice_id, array['owner','admin','dentist']));
create policy "clinical staff remove prescription brands"
  on public.practice_prescription_brands for delete to authenticated
  using (public.has_practice_role(practice_id, array['owner','admin','dentist']));

grant select, insert, update on public.practice_prescription_clinics to authenticated;
grant select, insert, update on public.practice_prescription_doctors to authenticated;
grant select, insert, update, delete on public.practice_prescription_brands to authenticated;

alter table public.patient_prescriptions
  add column if not exists clinic_address text not null default '',
  add column if not exists clinic_phone text not null default '';
