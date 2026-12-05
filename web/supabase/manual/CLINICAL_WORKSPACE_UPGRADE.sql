-- POCKETDENTAL PRO live database upgrade bundle.
-- Run this file ONCE in the Supabase SQL Editor against the existing project.
-- Do not run this bundle if migrations 0023-0026 have already been applied individually.
-- Source-of-truth migration files remain in web/supabase/migrations/.

begin;

-- ===== 0023_tooth_surface_items.sql =====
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
  unique (patient_id, dentition_type, fdi_code, surface_code, finding_code)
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


-- ===== 0024_chart_billing_handoff.sql =====
-- Link clinical surface chart entries to reviewable estimates and invoices.
alter table public.tooth_surface_items
  add constraint tooth_surface_items_id_practice_unique unique (id, practice_id);

alter table public.treatment_plans
  add column source_surface_item_id uuid,
  add constraint treatment_plans_source_surface_same_practice_fk
    foreign key (source_surface_item_id, practice_id)
    references public.tooth_surface_items(id, practice_id);
create unique index treatment_plans_source_surface_unique
  on public.treatment_plans(source_surface_item_id)
  where source_surface_item_id is not null;
grant insert (source_surface_item_id) on public.treatment_plans to authenticated;

alter table public.invoices
  add column source_surface_item_id uuid,
  add constraint invoices_source_surface_same_practice_fk
    foreign key (source_surface_item_id, practice_id)
    references public.tooth_surface_items(id, practice_id);
create unique index invoices_source_surface_unique
  on public.invoices(source_surface_item_id)
  where source_surface_item_id is not null;



-- ===== 0025_patient_radiographs.sql =====
-- Private, tenant-scoped patient radiograph uploads (JPEG / PNG / WebP MVP).
create table if not exists public.patient_radiographs (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid not null references public.practices(id) on delete cascade,
  patient_id uuid not null,
  storage_path text not null unique,
  original_file_name text not null,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp')),
  file_size_bytes bigint not null check (file_size_bytes between 1 and 20971520),
  fdi_code text not null default '',
  notes text not null default '',
  uploaded_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  constraint patient_radiographs_patient_same_practice_fk
    foreign key (patient_id, practice_id) references public.patients(id, practice_id) on delete cascade,
  constraint patient_radiographs_fdi_valid check (
    fdi_code = '' or fdi_code ~ '^(1[1-8]|2[1-8]|3[1-8]|4[1-8]|[5-8][1-5])$'
  ),
  constraint patient_radiographs_notes_length check (char_length(notes) <= 1000),
  constraint patient_radiographs_filename_length check (char_length(original_file_name) between 1 and 200)
);
create index if not exists patient_radiographs_patient_time_idx
  on public.patient_radiographs(practice_id, patient_id, created_at desc);

alter table public.patient_radiographs enable row level security;
create policy "clinical team read patient radiographs" on public.patient_radiographs
  for select to authenticated
  using (public.has_practice_role(practice_id, array['owner','admin','dentist','assistant']));
create policy "clinical team add patient radiographs" on public.patient_radiographs
  for insert to authenticated
  with check (uploaded_by = auth.uid() and public.has_practice_role(practice_id, array['owner','admin','dentist','assistant']));
grant select, insert on public.patient_radiographs to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pocketdental-rvg', 'pocketdental-rvg', false, 20971520, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false, file_size_limit=20971520,
  allowed_mime_types=array['image/jpeg','image/png','image/webp'];

-- Storage RLS calls a SECURITY DEFINER helper so storage.objects policies do not
-- depend on end-user SELECT grants for the private clinic membership/patient tables.
create or replace function public.can_access_patient_radiograph_path(object_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $func$
  select exists (
    select 1
    from public.practice_members pm
    join public.patients p
      on p.id::text = split_part(object_path, '/', 2)
     and p.practice_id = pm.practice_id
    where pm.practice_id::text = split_part(object_path, '/', 1)
      and pm.user_id = auth.uid()
      and pm.is_active = true
      and pm.role in ('owner','admin','dentist','assistant')
      and split_part(object_path, '/', 3) <> ''
  );
$func$;
revoke all on function public.can_access_patient_radiograph_path(text) from public;
grant execute on function public.can_access_patient_radiograph_path(text) to authenticated;

-- Permit cleanup only for a failed upload that never received a metadata row.
create or replace function public.can_delete_unregistered_patient_radiograph_path(object_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $func$
  select public.can_access_patient_radiograph_path(object_path)
    and not exists (
      select 1 from public.patient_radiographs r
      where r.storage_path = object_path
    );
$func$;
revoke all on function public.can_delete_unregistered_patient_radiograph_path(text) from public;
grant execute on function public.can_delete_unregistered_patient_radiograph_path(text) to authenticated;

create policy "clinical team read private radiograph objects"
on storage.objects for select to authenticated
using (bucket_id = 'pocketdental-rvg' and public.can_access_patient_radiograph_path(name));

create policy "clinical team upload private radiograph objects"
on storage.objects for insert to authenticated
with check (bucket_id = 'pocketdental-rvg' and public.can_access_patient_radiograph_path(name));

create policy "clinical team remove unregistered radiograph uploads"
on storage.objects for delete to authenticated
using (bucket_id = 'pocketdental-rvg' and public.can_delete_unregistered_patient_radiograph_path(name));


-- ===== 0026_billing_chart_validation.sql =====
-- Allow billing roles to validate an FDI completion link without granting chart read access.
create or replace function public.can_invoice_completed_surface_item(
  target_item_id uuid,
  target_patient_id uuid,
  target_practice_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $func$
  select
    public.has_practice_role(
      target_practice_id,
      array['owner','admin','receptionist','accountant']
    )
    and exists (
      select 1
      from public.tooth_surface_items item
      where item.id = target_item_id
        and item.patient_id = target_patient_id
        and item.practice_id = target_practice_id
        and item.lifecycle_state = 'COMPLETED'
    );
$func$;

revoke all on function public.can_invoice_completed_surface_item(uuid,uuid,uuid) from public;
grant execute on function public.can_invoice_completed_surface_item(uuid,uuid,uuid) to authenticated;


commit;
