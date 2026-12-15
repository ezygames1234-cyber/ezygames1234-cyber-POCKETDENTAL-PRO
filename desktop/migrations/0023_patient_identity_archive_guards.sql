-- Patient identity and archive invariants must also hold for direct local database writes.
CREATE TRIGGER patients_identity_immutable
BEFORE UPDATE OF id, practice_id, patient_code, created_by, created_at ON patients
WHEN NEW.id IS NOT OLD.id
  OR NEW.practice_id IS NOT OLD.practice_id
  OR NEW.patient_code IS NOT OLD.patient_code
  OR NEW.created_by IS NOT OLD.created_by
  OR NEW.created_at IS NOT OLD.created_at
BEGIN
  SELECT RAISE(ABORT, 'patient identity is immutable');
END;

CREATE TRIGGER patients_branch_same_clinic_update
BEFORE UPDATE OF practice_id, branch_id ON patients
WHEN NEW.branch_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM branches b
  WHERE b.id = NEW.branch_id AND b.practice_id = NEW.practice_id AND b.is_active = 1
)
BEGIN
  SELECT RAISE(ABORT, 'patient branch must be an active branch in the same clinic');
END;

CREATE TRIGGER patients_archive_lifecycle_guard
BEFORE UPDATE OF active, archived_at ON patients
WHEN (OLD.archived_at IS NOT NULL AND
      (NEW.archived_at IS NOT OLD.archived_at OR NEW.active <> OLD.active))
  OR (NEW.active = 0 AND NEW.archived_at IS NULL)
  OR (NEW.active = 1 AND NEW.archived_at IS NOT NULL)
  OR (OLD.active = 1 AND NEW.active = 0 AND EXISTS (
    SELECT 1 FROM appointments a
    WHERE a.practice_id = OLD.practice_id AND a.patient_id = OLD.id
      AND a.status IN ('scheduled', 'arrived', 'in_treatment')
  ))
BEGIN
  SELECT RAISE(ABORT, 'patient archive state must be changed together; active appointments must be resolved and archived patient records cannot be reactivated');
END;
