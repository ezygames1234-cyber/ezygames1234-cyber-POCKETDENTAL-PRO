-- Prevent hard deletion of a patient while registered radiographs exist.
-- Storage objects are private files and are not removed by PostgreSQL FK cascades.
-- Keep the metadata row so a patient delete is rejected until an explicit,
-- audited radiograph-retention/deletion workflow is implemented and approved.
alter table public.patient_radiographs
  drop constraint if exists patient_radiographs_patient_same_practice_fk;

alter table public.patient_radiographs
  add constraint patient_radiographs_patient_same_practice_fk
  foreign key (patient_id, practice_id)
  references public.patients(id, practice_id)
  on delete restrict;
