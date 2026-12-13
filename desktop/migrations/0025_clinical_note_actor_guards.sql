-- Clinical notes must be authored by an active member of the same clinic.
CREATE TRIGGER clinical_notes_active_author_insert
BEFORE INSERT ON clinical_notes
WHEN NOT EXISTS (
  SELECT 1 FROM practice_members m
  JOIN local_users u ON u.id = m.local_user_id
  WHERE m.practice_id = NEW.practice_id
    AND m.local_user_id = NEW.author_user_id
    AND m.active = 1 AND u.active = 1
    AND m.role IN ('owner', 'admin', 'dentist', 'assistant')
)
BEGIN
  SELECT RAISE(ABORT, 'clinical note author must be an active clinic member');
END;

CREATE TRIGGER clinical_notes_active_patient_insert
BEFORE INSERT ON clinical_notes
WHEN NOT EXISTS (
  SELECT 1 FROM patients p
  WHERE p.id = NEW.patient_id AND p.practice_id = NEW.practice_id
    AND p.active = 1 AND p.archived_at IS NULL
)
BEGIN
  SELECT RAISE(ABORT, 'clinical note patient must be an active clinic patient');
END;
