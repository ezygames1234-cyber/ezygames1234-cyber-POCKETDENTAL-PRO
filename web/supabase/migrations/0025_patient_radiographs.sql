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
