-- Whole-tooth clinical state is intentionally separate from dated surface findings.
-- This mirrors the web tooth_states projection without inventing examination dates.
CREATE TABLE tooth_states (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  dentition_type TEXT NOT NULL CHECK (dentition_type IN ('ADULT','PRIMARY')),
  fdi_code TEXT NOT NULL,
  condition_code TEXT NOT NULL DEFAULT 'HEALTHY'
    CHECK (condition_code IN ('HEALTHY','CARIES','RCT','CROWN','FILLING','EXTRACTED','IMPLANT','WATCH')),
  surface_notes TEXT NOT NULL DEFAULT '' CHECK (length(surface_notes) <= 1500),
  updated_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (
    (dentition_type='ADULT' AND fdi_code GLOB '[1-4][1-8]')
    OR (dentition_type='PRIMARY' AND fdi_code GLOB '[5-8][1-5]')
  ),
  UNIQUE(patient_id,dentition_type,fdi_code),
  FOREIGN KEY(practice_id) REFERENCES practices(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY(patient_id) REFERENCES patients(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY(updated_by) REFERENCES local_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT
);
CREATE INDEX tooth_states_practice_patient_idx ON tooth_states(practice_id,patient_id,dentition_type,fdi_code);

CREATE TRIGGER tooth_states_same_clinic_insert
BEFORE INSERT ON tooth_states
WHEN NOT EXISTS (
  SELECT 1 FROM patients p
  WHERE p.id=NEW.patient_id AND p.practice_id=NEW.practice_id
    AND p.active=1 AND p.archived_at IS NULL
)
BEGIN
  SELECT RAISE(ABORT,'whole-tooth state patient must belong to the active clinic');
END;

CREATE TRIGGER tooth_states_identity_guard_update
BEFORE UPDATE ON tooth_states
WHEN NEW.id<>OLD.id OR NEW.practice_id<>OLD.practice_id OR NEW.patient_id<>OLD.patient_id
  OR NEW.dentition_type<>OLD.dentition_type OR NEW.fdi_code<>OLD.fdi_code
  OR NEW.created_at<>OLD.created_at
  OR NOT EXISTS (
    SELECT 1 FROM patients p
    WHERE p.id=NEW.patient_id AND p.practice_id=NEW.practice_id
      AND p.active=1 AND p.archived_at IS NULL
  )
BEGIN
  SELECT RAISE(ABORT,'whole-tooth state identity is immutable and clinic-scoped');
END;

CREATE TRIGGER tooth_states_no_delete
BEFORE DELETE ON tooth_states
BEGIN
  SELECT RAISE(ABORT,'whole-tooth states cannot be deleted; use an authorized correction workflow');
END;
