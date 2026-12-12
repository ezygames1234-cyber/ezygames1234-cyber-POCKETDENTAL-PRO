CREATE INDEX patients_practice_active_recent_idx
  ON patients(practice_id,active,archived_at,created_at DESC);
CREATE TRIGGER patients_no_delete
BEFORE DELETE ON patients
BEGIN
  SELECT RAISE(ABORT,'patient records are retained; archive instead');
END;
