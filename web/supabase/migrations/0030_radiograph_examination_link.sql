-- Optional examination association for patient radiographs.
-- Existing images remain unassigned; no historical exam relationship is inferred.
alter table public.patient_radiographs
  add column tooth_chart_session_id uuid;

alter table public.patient_radiographs
  add constraint patient_radiographs_chart_session_same_patient_fk
  foreign key (tooth_chart_session_id,practice_id,patient_id)
  references public.tooth_chart_sessions(id,practice_id,patient_id);

create index patient_radiographs_chart_session_idx
  on public.patient_radiographs(practice_id,patient_id,tooth_chart_session_id,created_at desc)
  where tooth_chart_session_id is not null;
